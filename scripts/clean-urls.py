#!/usr/bin/env python3
"""Clean URLs for the SocialBoost web edition: /map instead of /#/map.

Build-time transform, applied to a built/patched UI directory (the GTA 6 HQ source is never modified).
  * location.hash reads/writes, location.replace('#/..'), history.replaceState(null,'','#/..') and
    'hashchange' listeners are routed through a tiny runtime (SBR) that keeps the real URL clean.
  * Old links such as /#/map and /#players are redirected (replaceState) to /map and /players.
  * The server must answer unknown, non-file paths with index.html (see CLEAN_URLS_HTACCESS below).
Usage: clean-urls.py <ui-dir> [--base /]
"""
import argparse, pathlib, re, sys

RUNTIME = r"""<script id="sb-clean-urls">(function(){
  var BASE=%BASE%;
  var ALIASES={players:1,premium:1,'my-leonida':1,glitches:1,clips:1,content:1,intel:1,media:1,map:1,community:1,trophies:1,tracker:1,manual:1,challenges:1,progress:1,'socialboost-intel':1,'socialboost-news':1,'socialboost-glitches':1,'socialboost-cheats':1,'socialboost-videos':1};
  function fromHash(h){h=String(h==null?'':h);
    if(h.charAt(0)==='/'&&h.charAt(1)!=='/')return h; // already a clean path
    if(h.charAt(0)!=='#')return null;
    var r=h.slice(1),q='';var i=r.indexOf('?');if(i>=0){q=r.slice(i);r=r.slice(0,i);}
    if(r.charAt(0)==='/')r=r.slice(1);else if(!ALIASES[r.split('/')[0]])return null; // '#anchor' stays a real anchor
    return '/'+r.replace(/^\/+/,'')+q;}
  function here(){var p=location.pathname;if(BASE!=='/'&&p.indexOf(BASE)===0)p=p.slice(BASE.length-1);return p;}
  function current(){var p=here();if(p==='/'||p==='/index.html')return '';return '#'+p.replace(/\/+$/,'')+location.search;}
  function fire(){window.dispatchEvent(new Event('sbroute'));}
  var SBR=window.SBR={
    hash:function(){return current();},
    go:function(x,o){o=o||{};var c=fromHash(x);
      if(c===null){location.hash=x;return;}
      if(c==='/'&&current()===''&&!location.hash)return;
      var url=(BASE==='/'?'':BASE.replace(/\/$/,''))+c;
      if(url===location.pathname+location.search&&!location.hash)return;
      history[o.replace?'replaceState':'pushState'](null,'',url);
      if(!o.silent)fire();},
    replace:function(x){if(typeof x==='string'&&fromHash(x)!==null)return SBR.go(x,{replace:true});return location.replace(x);},
    state:function(x){if(typeof x==='string'&&fromHash(x)!==null)return SBR.go(x,{replace:true,silent:true});return history.replaceState(null,'',x);},
    fromHash:fromHash};
  SBR.loc={get hash(){return current();},set hash(v){SBR.go(v);},replace:function(x){return SBR.replace(x);}};
  // Old-style links (/#/map, /#players, shared before clean URLs existed) become clean paths before anything reads them.
  var legacy=location.hash&&fromHash(location.hash);
  if(legacy&&legacy!=='/'){history.replaceState(null,'',(BASE==='/'?'':BASE.replace(/\/$/,''))+legacy);}
  else if(legacy==='/'&&location.hash==='#/'){history.replaceState(null,'',BASE);}
  window.addEventListener('popstate',fire);
  document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target.closest&&e.target.closest('a[href]');if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return;
    var href=a.getAttribute('href');if(!href||href.charAt(0)!=='#')return;
    if(fromHash(href)!==null){e.preventDefault();SBR.go(href);return;}
    // In-page anchor: with a <base> tag the browser would leave the page, so scroll to it ourselves.
    var id=decodeURIComponent(href.slice(1));if(!id)return;e.preventDefault();
    var el=document.getElementById(id);if(el){el.scrollIntoView({block:'start'});try{el.focus({preventScroll:true});}catch(_){}}
  },false);
})();</script>"""

HTACCESS = """# SocialBoost clean URLs: serve real files as-is, send every other non-API path to the app shell.
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteBase /
RewriteCond %{HTTP:Accept-Encoding} gzip
RewriteCond %{REQUEST_URI} ^/(api|data)/[^/]+\\.json$
RewriteCond %{REQUEST_FILENAME}.gz -f
RewriteRule ^(.+)\\.json$ $1.json.gz [L]
RewriteCond %{REQUEST_URI} !^/(api|backend)/
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteCond %{REQUEST_URI} !\\.[A-Za-z0-9]{1,6}$
RewriteRule ^ index.html [L]
</IfModule>
<IfModule mod_headers.c>
<FilesMatch "\\.json\\.gz$">
ForceType application/json
Header set Content-Encoding gzip
Header append Vary Accept-Encoding
</FilesMatch>
</IfModule>
<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE application/json application/javascript text/css text/html image/svg+xml
</IfModule>
"""

RULES = [
    (re.compile(r"\blocation\.replace\("), "SBR.loc.replace(", "replace"),
    (re.compile(r"\bhistory\.replaceState\(\s*null\s*,\s*''\s*,"), "SBR.state(", "replaceState"),
    (re.compile(r"""addEventListener\((['"])hashchange\1"""), r"addEventListener(\1sbroute\1", "hashchange"),
    # reads and writes alike: SBR.loc.hash has a getter and a setter
    (re.compile(r"\blocation\.hash\b"), "SBR.loc.hash", "hash"),
]
SKIP = {"vendor", "lang", "fonts", "images", "data", "api"}

def transform(ui: pathlib.Path, base: str):
    n = 0
    for p in sorted(ui.rglob("*.js")):
        if any(part in SKIP for part in p.relative_to(ui).parts[:-1]) or p.name in {"static-host.js"}:
            continue
        s = p.read_text(encoding="utf-8")
        o = s
        for rx, rep, _ in RULES:
            s = rx.sub(rep, s)
        if s != o:
            p.write_text(s, encoding="utf-8"); n += 1
    idx = ui / "index.html"
    html = idx.read_text(encoding="utf-8")
    if 'id="sb-clean-urls"' not in html:
        rt = RUNTIME.replace("%BASE%", repr(base).replace("'", '"'))
        tag = f'<base href="{base}">' if "<base " not in html else ""
        html = re.sub(r"<head([^>]*)>", lambda m: f"<head{m.group(1)}>\n{tag}\n{rt}", html, count=1)
        idx.write_text(html, encoding="utf-8")
    (ui / ".htaccess").write_text(HTACCESS, encoding="utf-8")
    return n

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("ui"); ap.add_argument("--base", default="/")
    a = ap.parse_args()
    ui = pathlib.Path(a.ui)
    if not (ui / "index.html").exists(): sys.exit("index.html not found in " + a.ui)
    print("files rewritten:", transform(ui, a.base))

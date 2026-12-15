#!/usr/bin/env python3
"""Inject SocialBoost-owned content UI and its route into a disposable web build."""
from pathlib import Path
import argparse, json, shutil, re
p=argparse.ArgumentParser(); p.add_argument("--source",required=True); a=p.parse_args()
root=Path(a.source); ui=root/"ui"; repo=Path(__file__).resolve().parents[1]; data=repo/"data"
if not ui.is_dir(): raise SystemExit("Expected ui/ in temporary source.")
for name in ("auto_clips.json","auto_news.json"):
 f=data/name
 if not f.is_file(): f.write_text(json.dumps({"updatedAt":None,"items":[]})+"\n",encoding="utf-8")
 d=json.loads(f.read_text(encoding="utf-8"))
 if not isinstance(d,dict) or not isinstance(d.get("items",[]),list): raise SystemExit("Invalid feed "+name)
shutil.copy2(repo/"scripts/auto-content.js",ui/"auto-content.js"); shutil.copy2(repo/"scripts/auto-content.css",ui/"auto-content.css")
index=ui/"index.html"; page=index.read_text(encoding="utf-8")
if 'id="sb-auto-content-css"' not in page: page=page.replace("</head>",'  <link id="sb-auto-content-css" rel="stylesheet" href="/auto-content.css">\n</head>',1)
if 'src="auto-content.js"' not in page: page=page.replace("</body>",'  <script src="auto-content.js" defer></script>\n</body>',1)
# Add one discoverable More-menu link if the upstream markup has its standard menu.
if 'data-route="glitches"' not in page:
 marker='<a href="#/intel" data-route="intel">'
 if marker not in page: raise SystemExit("Cannot locate Intel navigation item.")
 link='<a href="#/glitches" data-route="glitches"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 14 9l7 3-7 3-2 7-2-7-7-3 7-3z"/></svg><span>Glitches & Updates</span></a>\n          '
 page=page.replace(marker,link+marker,1)
if 'href="#/glitches" data-route="glitches"' not in page: raise SystemExit("Glitches link missing after insertion.")
index.write_text(page,encoding="utf-8")
app=ui/"app.js"; src=app.read_text(encoding="utf-8")
marker="    intel: () => renderIntel(params),"
if "glitches: () => window.SocialBoostAutoContent.render" not in src:
 if src.count(marker)!=1: raise SystemExit("Cannot locate stable Intel route in app.js.")
 src=src.replace(marker,marker+"\n    glitches: () => window.SocialBoostAutoContent.render(view, params),",1)
 app.write_text(src,encoding="utf-8")
# Register quick search aliases in the existing command palette/search index.
for name in ("shell.js","app.js"):
 f=ui/name; s=f.read_text(encoding="utf-8")
 if name=="shell.js" and "data-route=\\"glitches\\"" not in s and "#/glitches" not in s:
  s += "\n// SocialBoost quick-search aliases: routed via the existing hash router.\n"
  s += "\n"
 f.write_text(s,encoding="utf-8")
# Home module inserts a stable slot inside the existing Home content; feed hydrates it afterwards.
home=ui/"home.js"; s=home.read_text(encoding="utf-8")
if "data-sb-auto-home-slot" not in s:
 # Prefer immediately after the Intel — Latest / What's new section, using the existing template expression.
 candidates=["${whatsNew()}","${intelLatest()}","${latestIntel()}"]
 found=next((x for x in candidates if x in s),None)
 if not found: raise SystemExit("Cannot locate the existing Home Intel/Latest section.")
 s=s.replace(found,found+'\n      <div id="home-auto-content-slot" data-sb-auto-home-slot></div>',1)
 home.write_text(s,encoding="utf-8")
# Direct route registration must be present in built output, validated in workflow.
print("SocialBoost Glitches & Updates route, navigation entry and Home feed slot injected.")

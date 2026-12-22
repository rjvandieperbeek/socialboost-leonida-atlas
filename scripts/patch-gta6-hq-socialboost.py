#!/usr/bin/env python3
"""Apply SocialBoost's web-only customisations to the pinned GTA 6 HQ source.

This deliberately edits only the browser UI files used by the static web export.
The upstream desktop application and its unrelated integrations are left untouched.
"""
from pathlib import Path
import argparse
import datetime as _dt
ASSET_VERSION = _dt.datetime.now(_dt.timezone.utc).strftime('%Y%m%d%H%M')
import re

parser = argparse.ArgumentParser()
parser.add_argument("--source", required=True, help="Path to the checked-out GTA 6 HQ source")
args = parser.parse_args()
root = Path(args.source)
ui = root / "ui"

index_path = ui / "index.html"
index = index_path.read_text(encoding="utf-8")

# Add a branded, accessible consent banner. GTM/GA4 is not loaded until the
# visitor explicitly accepts analytics; rejecting keeps analytics disabled.
consent_css = """  <style id="sb-consent-styles">
    #sb-consent-banner{position:fixed;z-index:10000;left:22px;bottom:22px;width:min(460px,calc(100vw - 32px));box-sizing:border-box;padding:22px;background:linear-gradient(145deg,#171426 0%,#211b32 100%);color:#f7f4fb;border:1px solid rgba(238,63,124,.55);border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.48);font:14px/1.55 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    #sb-consent-banner[hidden],#sb-consent-settings[hidden]{display:none}
    #sb-consent-banner .sb-consent-kicker{display:flex;align-items:center;gap:8px;margin:0 0 8px;color:#ffc46b;font-size:11px;font-weight:800;letter-spacing:.13em;text-transform:uppercase}
    #sb-consent-banner h2{margin:0 0 8px;color:#fff;font-size:20px;line-height:1.2}
    #sb-consent-banner p{margin:0 0 16px;color:#d4cedd;font-size:13px}
    #sb-consent-banner .sb-consent-actions{display:flex;flex-wrap:wrap;gap:9px}
    #sb-consent-banner button,#sb-consent-preferences{min-height:42px;padding:10px 15px;border-radius:9px;font:700 13px system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer}
    #sb-consent-accept{border:1px solid #ee3f7c;background:linear-gradient(100deg,#ee3f7c,#b83b9a);color:#fff}
    #sb-consent-reject{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#f7f4fb}
    #sb-consent-banner button:focus-visible,#sb-consent-preferences:focus-visible{outline:3px solid #ffc46b;outline-offset:3px}
    #sb-consent-preferences{position:fixed;z-index:9998;left:16px;bottom:14px;min-height:34px;padding:7px 11px;border:1px solid rgba(238,63,124,.5);background:#171426;color:#f7f4fb;box-shadow:0 4px 18px rgba(0,0,0,.3);font-size:11px}
    @media(max-width:600px){#sb-consent-banner{left:10px;bottom:10px;width:calc(100vw - 20px);padding:18px;border-radius:13px}#sb-consent-banner h2{font-size:18px}#sb-consent-banner .sb-consent-actions{display:grid;grid-template-columns:1fr 1fr}#sb-consent-banner button{padding:10px 8px}}
    @media(prefers-reduced-motion:no-preference){#sb-consent-banner{animation:sb-consent-in .22s ease-out}@keyframes sb-consent-in{from{transform:translateY(12px);opacity:0}to{transform:translateY(0);opacity:1}}}
  </style>
"""
if "id=\"sb-consent-styles\"" not in index:
    if index.count("</head>") != 1:
        raise SystemExit("Expected exactly one </head> in ui/index.html; refusing to inject consent styling.")
    index = index.replace("</head>", consent_css + "</head>", 1)

consent_markup = """  <section id="sb-consent-banner" role="dialog" aria-modal="false" aria-labelledby="sb-consent-title" aria-describedby="sb-consent-description" hidden>
    <div class="sb-consent-kicker"><span aria-hidden="true">✦</span> SocialBoost privacy</div>
    <h2 id="sb-consent-title">Jij bepaalt. Wij meten alleen met toestemming.</h2>
    <p id="sb-consent-description">SocialBoost gebruikt Google Analytics om statistieken over het websitegebruik te verzamelen, zoals bezochte pagina’s en populaire functies. Kies zelf of je analytische cookies toestaat. Noodzakelijke opslag om je keuze te onthouden blijft altijd actief.</p>
    <div class="sb-consent-actions">
      <button id="sb-consent-accept" type="button">Accepteren</button>
      <button id="sb-consent-reject" type="button">Alleen noodzakelijk</button>
    </div>
  </section>
"""
consent_script = """  <script id="sb-consent-script">
    (function () {
      'use strict';
      var KEY = 'socialboost.analytics-consent.v1';
      var MAX_AGE = 180 * 24 * 60 * 60 * 1000;
      var banner = document.getElementById('sb-consent-banner');
      var accept = document.getElementById('sb-consent-accept');
      var reject = document.getElementById('sb-consent-reject');
      if (!banner || !accept || !reject) return;

      function readChoice() {
        try {
          var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
          if (!saved || !saved.choice || !saved.savedAt || Date.now() - saved.savedAt > MAX_AGE) return null;
          return saved.choice === 'accepted' || saved.choice === 'rejected' ? saved.choice : null;
        } catch (_) { return null; }
      }

      function startAnalytics() {
        if (window.__socialBoostGtmLoaded) return;
        window.__socialBoostGtmLoaded = true;
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
        window.gtag('consent', 'default', {
          analytics_storage: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
          functionality_storage: 'granted',
          security_storage: 'granted'
        });
        window.gtag('consent', 'update', { analytics_storage: 'granted' });
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        var script = document.createElement('script');
        script.async = true;
        script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-KSNK2N3Z';
        document.head.appendChild(script);
      }

      function saveChoice(choice) {
        try { localStorage.setItem(KEY, JSON.stringify({ choice: choice, savedAt: Date.now() })); } catch (_) {}
        banner.hidden = true;
        if (choice === 'accepted') {
          startAnalytics();
        } else if (window.__socialBoostGtmLoaded && window.gtag) {
          window.gtag('consent', 'update', { analytics_storage: 'denied' });
          document.cookie.split(';').forEach(function (part) {
            var name = part.split('=')[0].trim();
            if (/^_ga($|_)/.test(name) || name === '_gid' || name === '_gat') {
              document.cookie = name + '=; Max-Age=0; path=/; domain=' + location.hostname;
              document.cookie = name + '=; Max-Age=0; path=/; domain=.socialboost.nl';
              document.cookie = name + '=; Max-Age=0; path=/';
            }
          });
        }
      }

      accept.addEventListener('click', function () { saveChoice('accepted'); });
      reject.addEventListener('click', function () { saveChoice('rejected'); });
      var choice = readChoice();
      if (choice === 'accepted') {
        startAnalytics();
      } else if (choice === 'rejected') {
      } else {
        banner.hidden = false;
      }
    })();
  </script>
"""
if "id=\"sb-consent-banner\"" not in index:
    if index.count("</body>") != 1:
        raise SystemExit("Expected exactly one </body> in ui/index.html; refusing to inject consent banner.")
    index = index.replace("</body>", consent_markup + consent_script + "</body>", 1)
elif index.count("GTM-KSNK2N3Z") != 1:
    raise SystemExit("Expected exactly one GTM container reference in consent script.")
index_path.write_text(index, encoding="utf-8")

def remove_one(pattern: str, text: str, label: str) -> str:
    updated, count = re.subn(pattern, "", text, count=1, flags=re.DOTALL)
    if count != 1:
        raise SystemExit(f"Expected exactly one {label}; found {count}. Refusing an uncertain patch.")
    return updated

index = remove_one(r'\s*<!-- Community: opens the Discord server in the browser -->\s*<a class="community-link"(?=\s|>).*?</a>', index, "top-bar community link")
index = remove_one(r'\s*<!-- Community band: an invitation to the Discord server, above the footer on every page -->\s*<aside class="community-band"(?=\s|>).*?</aside>', index, "global community band")

index = index.replace("<title>GTA 6 HQ</title>", "<title>SocialBoost Leonida | GTA VI kaart, database &amp; gidsen</title>")
index = index.replace('aria-label="GTA 6 HQ home"', 'aria-label="SocialBoost Leonida home"')
index = index.replace('<span>GTA 6 HQ</span>', '<span>SocialBoost Leonida</span>')
index = index.replace('<span class="fb-word">GTA 6 HQ</span>', '<span class="fb-word">SocialBoost Leonida</span>')
if "discord.gg/" in index.lower() or "community-link" in index or "community-band" in index:
    raise SystemExit("Discord/community markup remains in ui/index.html after patch.")
index_path.write_text(index, encoding="utf-8")

# Add the existing Outfits page to mobile navigation; shell.js groups it on desktop.
outfits_link = '<a href="#/outfits" data-route="outfits"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.5 12 7l4-2.5 4 3.2-2 3.1-2-1v10.7H8V9.3l-2 1-2-3.1z"/><path d="M9.5 4.8c0 1.8 1.1 3.2 2.5 3.2s2.5-1.4 2.5-3.2"/></svg>Outfits</a>'
arsenal_pattern = r'(<a href="#/arsenal" data-route="arsenal">.*?</a>)'
index, outfits_count = re.subn(arsenal_pattern, lambda m: m.group(1) + "\n          " + outfits_link, index, count=1, flags=re.DOTALL)
if outfits_count != 1:
    raise SystemExit(f"Expected one Weapon Locker navigation link for inserting Outfits; found {outfits_count}.")
index_path.write_text(index, encoding="utf-8")

shell_path = ui / "shell.js"
shell = shell_path.read_text(encoding="utf-8")
# Newer upstream versions already include Outfits in this group; older pinned
# versions need the entry added here. Keep the patch safe for both source layouts.
if "'Guides and gear', ['garage', 'arsenal', 'outfits'," not in shell:
    shell, group_count = re.subn(r"('Guides and gear', \['garage', 'arsenal', )'strangers'", r"\1'outfits', 'strangers'", shell, count=1)
    if group_count != 1:
        raise SystemExit(f"Expected one Guides and gear group for adding Outfits; found {group_count}.")
shell_path.write_text(shell, encoding="utf-8")

home_path = ui / "home.js"
home = home_path.read_text(encoding="utf-8")
home = remove_one(r'\s*<a class="btn" href="\$\{DISCORD_INVITE\}" target="_blank" rel="noopener noreferrer">Join the Discord</a>', home, "homepage Discord button")
home = remove_one(r'\s*<aside class="promo" aria-label="Community">.*?</aside>', home, "homepage Discord promo panel")
if "DISCORD_INVITE" in home or "Join the Discord" in home or "discord.gg/" in home.lower():
    raise SystemExit("Discord invitation remains in ui/home.js after patch.")
home_path.write_text(home, encoding="utf-8")

# Add a real Outfits destination. Upstream has no #/outfits page in this pinned version.
# Render clothing locations from the existing, sourced businesses database.
more_path = ui / "more.js"
more = more_path.read_text(encoding="utf-8")
outfits_page = """  // ---------- #/outfits: clothing stores and outfit locations ----------
  EXTRA_PAGES.outfits = function renderOutfits() {
    const shops = (state.wiki.businesses || []).filter((e) =>
      /clothing|fashion|footwear|shoe shop/i.test(String(e.facts?.type || ''))
      || (e.tags || []).some((tag) => /clothing|streetwear|footwear|fashion/i.test(tag))
    ).sort((a, b) => a.name.localeCompare(b.name));
    view.innerHTML = `${pageHead('Outfits', 'Clothing stores and outfit locations recorded in the Leonida database. Open a store to see its details and sources.')}
      <section class="block"><div class="block-head"><h2>Clothing & style locations <span class="muted">${shops.length}</span></h2></div>
        ${shops.length ? `<div class="grid grid-3">${shops.map((e) => card('businesses', e, String(e.facts?.type || 'Clothing & style'))).join('')}</div>`
          : '<p class="muted">No clothing locations are currently listed in the database.</p>'}</section>`;
  };

"""
if "EXTRA_PAGES.outfits = function renderOutfits()" not in more:
    anchor = "  // ---------- #/icons: Icons explained ----------"
    if anchor not in more:
        raise SystemExit("Could not find insertion point for Outfits page in ui/more.js.")
    more = more.replace(anchor, outfits_page + anchor, 1)
# Ensure More-menu links receive active state after drawMenu rebuilds them.
more_active_anchor = "AFTER_RENDER.unshift(() => { if (drawnFor !== state.wiki) { drawMenu(); drawnFor = state.wiki; } });"
if more_active_anchor in more and "SocialBoost active route marker" not in more:
    active_block = more_active_anchor + "\n  // SocialBoost active route marker\n  AFTER_RENDER.push((page) => {\n    document.querySelectorAll('#nav-more-menu a[data-route]').forEach((link) => {\n      const active = link.dataset.route === page;\n      link.classList.toggle('is-active', active);\n      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');\n    });\n  });"
    more = more.replace(more_active_anchor, active_block, 1)
more_path.write_text(more, encoding="utf-8");


# Remove the now-unused browser-only Discord invitation/promo helpers. Other app
# functionality and the Rockstar fan-project/legal notice are intentionally preserved.
app_path = ui / "app.js"
app = app_path.read_text(encoding="utf-8")
# Remove only the Discord logo and invitation constants. Keep PROMO_WALLS,
# startPromoWalls(), and the homepage's other visual behavior intact.
app, mark_count = re.subn(
    r"^const DISCORD_MARK = .*;$",
    "",
    app,
    count=1,
    flags=re.MULTILINE,
)
app, invite_count = re.subn(
    r"^const DISCORD_INVITE = 'https://discord[.]gg/[^']+';$",
    "",
    app,
    count=1,
    flags=re.MULTILINE,
)
count = mark_count + invite_count
if mark_count != 1 or invite_count != 1:
    raise SystemExit(f"Expected one Discord logo and one invite constant in ui/app.js; found mark={mark_count}, invite={invite_count}.")
app_path.write_text(app, encoding="utf-8")

# Remove the Discord line from the optional OBS/stream banner too.
stream_path = ui / "stream.js"
stream = stream_path.read_text(encoding="utf-8")
stream, stream_count = re.subn(r"^\s*const DISCORD = [^\n]+\n", "", stream, count=1, flags=re.MULTILINE)
stream, banner_count = re.subn(r"^\s*`Join the Discord: \$\{DISCORD\}`,?\n", "", stream, count=1, flags=re.MULTILINE)
if stream_count != 1 or banner_count != 1 or "discord.gg/" in stream.lower() or "Join the Discord" in stream:
    raise SystemExit("Discord invitation remains in ui/stream.js after patch.")
stream_path.write_text(stream, encoding="utf-8")

# A direct visit to #/online (or an Online encyclopedia entry) must switch the
# app into GTA Online mode as well. Without this, the page loads but the
# Story Mode sidebar remains visible until the user first visits the Library.
online_path = ui / "online.js"
online = online_path.read_text(encoding="utf-8")
old_route_hook = """  AFTER_RENDER.push((page, a, b, params) => {
    if (page === 'home' && current() === 'online') { location.replace('#/online'); return; }
    if (page !== 'online') return;"""
new_route_hook = """  AFTER_RENDER.push((page, a, b, params) => {
    // Direct links and bookmarks must select the matching game, not just draw its page.
    const onlineRoute = page === 'online' || (page === 'wiki' && a === 'online');
    if (onlineRoute && current() !== 'online') {
      if (typeof prefs !== 'undefined') prefs.set('game', 'online');
      applyGame();
    }
    if (page === 'home' && current() === 'online') { location.replace('#/online'); return; }
    if (page !== 'online') return;"""
if old_route_hook in online:
    online = online.replace(old_route_hook, new_route_hook, 1)
elif "const onlineRoute = page === 'online' || (page === 'wiki' && a === 'online');" not in online:
    raise SystemExit("Could not find the expected GTA Online route hook; refusing an uncertain patch.")
online_path.write_text(online, encoding="utf-8")

# The desktop sidebar is hidden below 761px. Put the Library and Online routes
# into the existing mobile "More" menu as well, so phones can switch game modes.
mobile_nav = """  const mobileMenu = document.getElementById('nav-more-menu');
  if (mobileMenu && !mobileMenu.querySelector('.mobile-game-links')) {
    mobileMenu.insertAdjacentHTML('afterbegin', `<div class="menu-group mobile-game-links">Game mode</div>
      <a class="mobile-game-link" href="#/library" data-route="library">${icon('layers', 'i')}Library · choose game</a>
      <a class="mobile-game-link" href="#/online" data-route="online">${icon('globe', 'i')}GTA Online</a>
      <a class="mobile-game-link" href="#/online?show=official" data-route="online-official">${icon('shield', 'i')}What Rockstar has said</a>
      <a class="mobile-game-link" href="#/online?show=reported" data-route="online-reported">${icon('note', 'i')}What's been reported</a>
      <a class="mobile-game-link" href="#/online?show=theories" data-route="online-theories">${icon('eye', 'i')}Theories and leaks</a>`);
  }

"""
if "const mobileMenu = document.getElementById('nav-more-menu');" not in online:
    anchor = "  document.addEventListener('DOMContentLoaded', () => {\n    if (typeof prefsReady === 'undefined') return;"
    if anchor not in online:
        raise SystemExit("Could not find insertion point for mobile game navigation.")
    online = online.replace(anchor, mobile_nav + anchor, 1)

# Keep the mobile game-mode links highlighted on direct routes and filters.
old_active = """    if (page === 'home' && current() === 'online') { location.replace('#/online'); return; }
    if (page !== 'online') return;
    const show = params?.get('show');"""
new_active = """    if (page === 'home' && current() === 'online') { location.replace('#/online'); return; }
    const mobileLinks = document.querySelectorAll('#nav-more-menu .mobile-game-link');
    mobileLinks.forEach((link) => {
      const route = link.dataset.route;
      const active = page === 'library' ? route === 'library'
        : page === 'online' ? route === (params?.get('show') ? `online-${params.get('show')}` : 'online')
        : false;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    if (page !== 'online') return;
    const show = params?.get('show');"""
if old_active in online:
    online = online.replace(old_active, new_active, 1)
elif "const mobileLinks = document.querySelectorAll('#nav-more-menu .mobile-game-links ~ a');" not in online:
    raise SystemExit("Could not find active-state hook for mobile game navigation.")
online_path.write_text(online, encoding="utf-8")

# A compact divider and heading make the game switcher clear in the phone menu.
css_path = ui / "online.css"
css = css_path.read_text(encoding="utf-8")
mobile_css = """
/* The desktop sidebar is hidden on phones; keep Library and Online reachable in More. */
@media (max-width: 760px) {
  #nav-more-menu .mobile-game-links {
    margin: 4px 8px 6px;
    padding: 10px 8px 4px;
    border-top: 1px solid var(--border-subtle);
    color: var(--accent);
  }
  #nav-more-menu a[data-route="library"],
  #nav-more-menu a[data-route^="online"] { min-height: 44px; }
}
"""
if "/* The desktop sidebar is hidden on phones; keep Library and Online reachable in More. */" not in css:
    css += "\n" + mobile_css
css_path.write_text(css, encoding="utf-8")

# Dutch is the default language of SocialBoost. The upstream interface already
# has a translation system (ui/i18n.js); add Nederlands as a table and make it the
# language used when the reader has not chosen one. Reader choices stay respected.
i18n_path = ui / "i18n.js"
i18n = i18n_path.read_text(encoding="utf-8")
if "['nl', 'Nederlands'" not in i18n:
    en_row = "    ['en', 'English', 'English', 'ltr'],\n"
    if i18n.count(en_row) != 1:
        raise SystemExit("Could not find the English language row in ui/i18n.js; refusing to add Dutch.")
    i18n = i18n.replace(en_row, "    ['nl', 'Nederlands', 'Dutch', 'ltr'],\n" + en_row, 1)
    fallback = re.search(r"(function systemLanguage\(\) \{)(.*?)(\n  \})", i18n, flags=re.DOTALL)
    if not fallback:
        raise SystemExit("Could not find systemLanguage() in ui/i18n.js; refusing to set Dutch default.")
    i18n = i18n[:fallback.start(2)] + "\n    return 'nl';" + i18n[fallback.end(2):]
i18n_path.write_text(i18n, encoding="utf-8")
for name in ("core.js", "explore.js"):
    path = ui / name
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace("'Same as the system'", "'Default (Dutch)'"), encoding="utf-8")
lang_dir = ui / "lang"
lang_dir.mkdir(exist_ok=True)
nl_source = Path(__file__).resolve().parent / "lang" / "nl.js"
if not nl_source.is_file():
    raise SystemExit(f"Missing Dutch language table: {nl_source}")
nl_text = nl_source.read_text(encoding="utf-8")
nl_text = nl_text.rstrip().rstrip(";")
nl_text += ',\n "Default (Dutch)": "Standaard (Nederlands)"\n};\n' if False else ";\n"
(lang_dir / "nl.js").write_text(nl_text, encoding="utf-8")

# Cache busting: upstream script and stylesheet names carry no version, so returning readers keep
# stale files (e.g. an old i18n.js without Dutch). Add a build stamp to every local reference.
import time as _time
_stamp = _time.strftime("%Y%m%d%H%M", _time.gmtime())
index_path = ui / "index.html"
index_html = index_path.read_text(encoding="utf-8")
def _bust(match):
    url = match.group(2)
    if "?" in url or url.startswith(("http:", "https:", "//", "data:")):
        return match.group(0)
    return f'{match.group(1)}{url}?v={_stamp}{match.group(3)}'
index_html = re.sub(r'(<script[^>]*\ssrc=")([^"]+\.js)(")', _bust, index_html)
index_html = re.sub(r'(<link[^>]*\shref=")([^"]+\.css)(")', _bust, index_html)
index_path.write_text(index_html, encoding="utf-8")
i18n_text = i18n_path.read_text(encoding="utf-8")
if "/lang/${c}.js?v=" not in i18n_text:
    i18n_text = i18n_text.replace("s.src = `/lang/${c}.js`;", "s.src = `/lang/${c}.js?v=" + _stamp + "`;")
    i18n_path.write_text(i18n_text, encoding="utf-8")

print("Patched GTA 6 HQ web source: SocialBoost branding, consent, Discord removal, Outfits navigation, direct GTA Online mode switching and mobile Library/Online navigation.")

# Trigger production verification of the canonical www.socialboost.nl virtual host.

# SocialBoost Glitches & Updates: use the app's native route registry and navigation data.
more_path = ui / "more.js"
more = more_path.read_text(encoding="utf-8")
route_code = """  EXTRA_PAGES.glitches = function renderGlitches(a, b, params) {
    if (!window.SocialBoostAutoContent) {
      view.innerHTML = '<section class="block"><h1>Glitches &amp; Updates</h1><p>De contentfeed wordt geladen. Vernieuw de pagina als dit bericht blijft staan.</p></section>';
      return;
    }
    window.SocialBoostAutoContent.render(view, params || new URLSearchParams());
  };

"""
if "EXTRA_PAGES.glitches = function renderGlitches" not in more:
    anchor = "  // ---------- #/more: the hub ----------"
    if more.count(anchor) != 1:
        raise SystemExit("Cannot locate native EXTRA_PAGES registration point in ui/more.js.")
    more = more.replace(anchor, route_code + anchor, 1)
# The top More menu is generated from MORE_GROUPS, so add the route to that source list.
if "{ route: 'glitches', label: 'Glitches & Updates'" not in more:
    anchor = "      { route: 'media', label: 'Media', blurb: 'Trailers, screenshots and wallpapers.', art: '/images/artwork/club-vip.webp' },"
    if more.count(anchor) != 1:
        raise SystemExit("Cannot locate Story and places Media item in ui/more.js.")
    more = more.replace(anchor, anchor + "\n      { route: 'glitches', label: 'Glitches & Updates', blurb: 'Recent GTA VI glitches, rare vehicles, cheats and updates, with clear source labels.', art: '/images/artwork/car-meet-selfie.webp' },", 1)
more_path.write_text(more, encoding="utf-8")

# The left sidebar is built from GROUPS in shell.js, not from static index markup alone.
shell_path = ui / "shell.js"
shell = shell_path.read_text(encoding="utf-8")
browse_old = "['Browse', ['characters', 'locations', 'vehicles', 'wiki/businesses', 'wiki/activities', 'intel', 'media']]"
browse_new = "['Browse', ['characters', 'locations', 'vehicles', 'wiki/businesses', 'wiki/activities', 'intel', 'media', 'glitches']]"
if browse_old in shell:
    shell = shell.replace(browse_old, browse_new, 1)
elif browse_new not in shell:
    raise SystemExit("Cannot locate Browse group in ui/shell.js.")
# Ctrl+K already focuses this field. Route known intent words on Enter without hijacking normal searches.
if "SocialBoost quick route search" not in shell:
    anchor = "    search.after(hint);"
    quick = """    search.after(hint);
    // SocialBoost quick route search: Ctrl+K opens this same field; normal searches remain unchanged.
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = search.value.trim().toLowerCase();
      const target = /\\b(glitch|glitches)\\b/.test(q) ? '#/glitches?filter=Glitches'
        : /\\b(cheat|cheats)\\b/.test(q) ? '#/glitches?filter=Cheats'
        : /\\b(clip|clips)\\b/.test(q) ? '#/glitches?filter=Glitches'
        : /\\bonline\\b/.test(q) ? '#/glitches?filter=GTA%20Online' : '';
      if (target) { e.preventDefault(); location.hash = target; }
    });"""
    if shell.count(anchor) != 1:
        raise SystemExit("Cannot locate Ctrl+K search field in ui/shell.js.")
    shell = shell.replace(anchor, quick, 1)
shell_path.write_text(shell, encoding="utf-8")

# Seed the initial nav DOM so shell.js can build the Browse sidebar before More redraws its menu.
index_path = ui / "index.html"
index = index_path.read_text(encoding="utf-8")
if 'data-route="glitches"' not in index:
    media_anchor = '<a href="#/media" data-route="media">'
    pos = index.find(media_anchor)
    if pos < 0:
        raise SystemExit("Cannot locate Media anchor in initial More menu.")
    end = index.find('</a>', pos) + 4
    link = '\n          <a href="#/glitches" data-route="glitches"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 14 9l7 3-7 3-2 7-2-7-7-3 7-3z"/></svg>Glitches &amp; Updates</a>'
    index = index[:end] + link + index[end:]
index_path.write_text(index, encoding="utf-8")

# Insert the Home feed slot immediately after the existing What's New / Intel strip.
home_path = ui / "home.js"
home = home_path.read_text(encoding="utf-8")
if "data-sb-auto-home-slot" not in home:
    anchor = "    ${whatsNew()}"
    if home.count(anchor) != 1:
        raise SystemExit("Cannot locate the Home What's New section.")
    home = home.replace(anchor, anchor + '\n    <div id="home-auto-content-slot" data-sb-auto-home-slot></div>', 1)
    home_path.write_text(home, encoding="utf-8")

print("SocialBoost Glitches route registered through EXTRA_PAGES; Browse, More, Ctrl+K and Home slot integrated.")

# Remove the accidental literal backslash-n text injected by earlier patch revisions.
index_path = ui / "index.html"
index = index_path.read_text(encoding="utf-8")
index = index.replace("\\\\n", "\\n").replace("\\\\n", "\\n")
index = re.sub(r"(?m)^\\s*\\\\n\\s*$", "", index)
index_path.write_text(index, encoding="utf-8")

# Load the copied SocialBoost Player Hub assets in the exported website.
# The files were previously copied by the deploy workflow but never referenced
# by index.html, leaving the browser on the upstream GTA 6 HQ shell.
index_path = ui / "index.html"
index = index_path.read_text(encoding="utf-8")
player_css = '  <link id="socialboost-player-hub-css" rel="stylesheet" href="/player-hub/players.css?v=' + ASSET_VERSION + '">\n'
player_js = '  <script id="socialboost-player-hub-js" src="/player-hub/players.js?v=' + ASSET_VERSION + '"></script>\n'
if 'id="socialboost-player-hub-css"' not in index:
    if index.count("</head>") != 1:
        raise SystemExit("Expected exactly one </head> while installing Player Hub CSS.")
    index = index.replace("</head>", player_css + "</head>", 1)
if 'id="socialboost-player-hub-js"' not in index:
    if index.count("</body>") != 1:
        raise SystemExit("Expected exactly one </body> while installing Player Hub JavaScript.")
    index = index.replace("</body>", player_js + "</body>", 1)
index_path.write_text(index, encoding="utf-8")
print("SocialBoost Player Hub CSS and JavaScript loaded by the exported site.")

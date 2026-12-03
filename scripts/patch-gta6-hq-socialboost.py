#!/usr/bin/env python3
"""Apply SocialBoost's web-only customisations to the pinned GTA 6 HQ source.

This deliberately edits only the browser UI files used by the static web export.
The upstream desktop application and its unrelated integrations are left untouched.
"""
from pathlib import Path
import argparse
import re

parser = argparse.ArgumentParser()
parser.add_argument("--source", required=True, help="Path to the checked-out GTA 6 HQ source")
args = parser.parse_args()
root = Path(args.source)
ui = root / "ui"

index_path = ui / "index.html"
index = index_path.read_text(encoding="utf-8")

# Load the site's Google Tag Manager container on every route/page. The GA4
# configuration tag itself must be configured and published inside this GTM container.
gtm_snippet = """  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-KSNK2N3Z"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
  </script>
"""
if "GTM-KSNK2N3Z" not in index:
    if index.count("</head>") != 1:
        raise SystemExit("Expected exactly one </head> in ui/index.html; refusing to inject GTM at an uncertain location.")
    index = index.replace("</head>", gtm_snippet + "</head>", 1)
elif index.count("GTM-KSNK2N3Z") != 1:
    raise SystemExit("Expected exactly one GTM container reference in ui/index.html.")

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
    more_path.write_text(more, encoding="utf-8")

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

print("Patched GTA 6 HQ web source: Discord invitations removed, Outfits navigation added, SocialBoost branding retained.")

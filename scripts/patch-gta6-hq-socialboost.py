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

home_path = ui / "home.js"
home = home_path.read_text(encoding="utf-8")
home = remove_one(r'\s*<a class="btn" href="\$\{DISCORD_INVITE\}" target="_blank" rel="noopener noreferrer">Join the Discord</a>', home, "homepage Discord button")
home = remove_one(r'\s*<aside class="promo" aria-label="Community">.*?</aside>', home, "homepage Discord promo panel")
if "DISCORD_INVITE" in home or "Join the Discord" in home or "discord.gg/" in home.lower():
    raise SystemExit("Discord invitation remains in ui/home.js after patch.")
home_path.write_text(home, encoding="utf-8")

# Remove the now-unused browser-only Discord invitation/promo helpers. Other app
# functionality and the Rockstar fan-project/legal notice are intentionally preserved.
app_path = ui / "app.js"
app = app_path.read_text(encoding="utf-8")
app, count = re.subn(
    r'/\*\* Discord\'s logo mark, and the wallpapers that take turns behind the invitation on Home\. \*/.*?const DISCORD_INVITE = \'https://discord\.gg/[^\']+\';\s*',
    '',
    app,
    count=1,
    flags=re.DOTALL,
)
if count != 1:
    raise SystemExit(f"Expected one unused Discord promo helper block in ui/app.js; found {count}.")
app_path.write_text(app, encoding="utf-8")

print("Patched GTA 6 HQ web source: global/mobile Discord links, homepage Discord promo and SocialBoost branding.")

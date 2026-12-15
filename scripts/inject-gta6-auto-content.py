#!/usr/bin/env python3
"""Add the SocialBoost-owned content UI to a disposable, pinned GTA 6 HQ build tree."""
from pathlib import Path
import argparse, json, shutil

parser = argparse.ArgumentParser()
parser.add_argument("--source", required=True)
args = parser.parse_args()
root = Path(args.source)
ui = root / "ui"
repo = Path(__file__).resolve().parents[1]
data = repo / "data"

if not ui.is_dir():
    raise SystemExit("Expected ui/ in the temporary upstream checkout.")

# Validate generated datasets without changing or replacing upstream curated data.
for filename in ("auto_clips.json", "auto_news.json"):
    source = data / filename
    if not source.is_file():
        source.write_text(json.dumps({"updatedAt": None, "items": []}) + "\n", encoding="utf-8")
    parsed = json.loads(source.read_text(encoding="utf-8"))
    if not isinstance(parsed, dict) or not isinstance(parsed.get("items", []), list):
        raise SystemExit(f"Invalid SocialBoost feed format: {filename}")

shutil.copy2(repo / "scripts" / "auto-content.js", ui / "auto-content.js")
shutil.copy2(repo / "scripts" / "auto-content.css", ui / "auto-content.css")

index = ui / "index.html"
page = index.read_text(encoding="utf-8")
if 'id="sb-auto-content-css"' not in page:
    if page.count("</head>") != 1:
        raise SystemExit("Cannot safely identify index.html head insertion point.")
    page = page.replace("</head>", '  <link id="sb-auto-content-css" rel="stylesheet" href="/auto-content.css">\n</head>', 1)
if 'src="auto-content.js"' not in page:
    if page.count("</body>") != 1:
        raise SystemExit("Cannot safely identify index.html body insertion point.")
    page = page.replace("</body>", '  <script src="auto-content.js" defer></script>\n</body>', 1)
if 'data-route="glitches"' not in page:
    marker = '<a href="#/intel" data-route="intel">'
    if marker not in page:
        raise SystemExit("Cannot safely locate the existing Intel navigation item.")
    link = '<a href="#/glitches" data-route="glitches"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 14 9l7 3-7 3-2 7-2-7-7-3 7-3z"/></svg><span>Glitches & Clips</span></a>\n          '
    page = page.replace(marker, link + marker, 1)
index.write_text(page, encoding="utf-8")

app = ui / "app.js"
source = app.read_text(encoding="utf-8")
route_marker = "    intel: () => renderIntel(params),"
if "glitches: () => window.SocialBoostAutoContent" not in source:
    if source.count(route_marker) != 1:
        raise SystemExit("Cannot safely locate the existing Intel route.")
    source = source.replace(route_marker, route_marker + "\n    glitches: () => window.SocialBoostAutoContent.render(view, params),", 1)
    app.write_text(source, encoding="utf-8")

home = ui / "home.js"
source = home.read_text(encoding="utf-8")
if "sb-auto-content-home" not in source:
    function_marker = "function renderHome() {"
    whats_new_marker = "${whatsNew()}"
    if source.count(function_marker) != 1 or whats_new_marker not in source:
        raise SystemExit("Cannot safely locate the Home page content insertion points.")
    source = source.replace(function_marker, function_marker + "\n  const autoContentHome = window.SocialBoostAutoContent.homeStrip();", 1)
    source = source.replace(whats_new_marker, whats_new_marker + "${autoContentHome}", 1)
    home.write_text(source, encoding="utf-8")

print("SocialBoost-only UI extension applied to disposable build workspace.")

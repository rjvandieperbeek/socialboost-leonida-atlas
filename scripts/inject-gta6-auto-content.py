#!/usr/bin/env python3
"""Copy SocialBoost content assets into the disposable, pinned upstream web build."""
from pathlib import Path
import argparse, json, os, re, shutil
parser=argparse.ArgumentParser()
parser.add_argument("--source",required=True)
args=parser.parse_args()
root=Path(args.source)
ui=root/"ui"
repo=Path(__file__).resolve().parents[1]
data=repo/"data"
version=os.environ.get("GITHUB_SHA","restore")
if not ui.is_dir():
    raise SystemExit("Expected ui/ in temporary source.")
for name in ("auto_clips.json","auto_news.json"):
    feed=data/name
    if not feed.is_file():
        raise SystemExit("Missing SocialBoost feed: "+str(feed))
    payload=json.loads(feed.read_text(encoding="utf-8"))
    if not isinstance(payload,dict) or not isinstance(payload.get("items"),list):
        raise SystemExit("Invalid SocialBoost feed: "+name)
shutil.copy2(repo/"scripts/auto-content.js",ui/"auto-content.js")
shutil.copy2(repo/"scripts/auto-content.css",ui/"auto-content.css")
index=ui/"index.html"
page=index.read_text(encoding="utf-8")
css_tag=f'<link id="sb-auto-content-css" rel="stylesheet" href="/auto-content.css?v={version}">'
js_tag=f'<script src="/auto-content.js?v={version}" defer></script>'
if 'id="sb-auto-content-css"' not in page:
    if "</head>" not in page:
        raise SystemExit("Cannot find </head> in upstream ui/index.html")
    page=page.replace("</head>",'  '+css_tag+'\n</head>',1)
else:
    page=re.sub(r'<link id="sb-auto-content-css"[^>]*>',css_tag,page,count=1)
if 'src="/auto-content.js' not in page:
    if "</body>" not in page:
        raise SystemExit("Cannot find </body> in upstream ui/index.html")
    page=page.replace("</body>",'  '+js_tag+'\n</body>',1)
else:
    page=re.sub(r'<script src="/auto-content.js[^"]*" defer></script>',js_tag,page,count=1)
index.write_text(page,encoding="utf-8")

# Add the content block directly after GTA 6 HQ's existing What's New section.
home=ui/"home.js"
home_text=home.read_text(encoding="utf-8")
home_slot='<div id="home-auto-content-slot" data-sb-auto-home-slot></div>'
home_anchor='    ${whatsNew()}'
if home_slot not in home_text:
    if home_text.count(home_anchor) != 1:
        raise SystemExit("Cannot safely locate the unique What's New insertion point in ui/home.js")
    home_text=home_text.replace(home_anchor,home_anchor+"\n\n    "+home_slot,1)
home.write_text(home_text,encoding="utf-8")

# More.js rebuilds the menu from MORE at runtime, so the link belongs in that source list.
more=ui/"more.js"
more_text=more.read_text(encoding="utf-8")
more_marker="  // SocialBoost staging extension: keep the GTA VI content hub in GTA 6 HQ's own More menu.\n"
if more_marker not in more_text:
    more_anchor="  window.MORE_GROUPS = MORE;"
    if more_text.count(more_anchor) != 1:
        raise SystemExit("Cannot safely locate the More menu registry in ui/more.js")
    more_extension=(
        more_marker
        +"  MORE.push({ title: 'GTA VI content', items: [{ route: 'glitches', label: 'Glitches & Updates', "
        +"blurb: 'Recent GTA VI updates, community discoveries, rare vehicles and video guides.', "
        +"art: '/images/artwork/vice-city-skyline-night.webp' }] });\n"
    )
    more_text=more_text.replace(more_anchor,more_extension+more_anchor,1)
more.write_text(more_text,encoding="utf-8")

print("Injected GTA VI content assets, the What's New homepage slot and the runtime More navigation link.")

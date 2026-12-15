#!/usr/bin/env python3
"""Copy SocialBoost content assets into the disposable, pinned upstream web build."""
from pathlib import Path
import argparse, json, shutil
parser=argparse.ArgumentParser()
parser.add_argument("--source",required=True)
args=parser.parse_args()
root=Path(args.source)
ui=root/"ui"
repo=Path(__file__).resolve().parents[1]
data=repo/"data"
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

# Restore the approved Player Hub source into the disposable static build.
player_hub=repo/"player-hub"
if not (player_hub/"players.js").is_file() or not (player_hub/"players.css").is_file():
    raise SystemExit("Missing restored Player Hub source files.")
shutil.copytree(player_hub,ui/"player-hub",dirs_exist_ok=True)
# The approved Mijn Leonida shell loads this UX document from the site root.
shutil.copy2(player_hub/"ux-demo.html",ui/"ux-demo.html")
index=ui/"index.html"
page=index.read_text(encoding="utf-8")
if 'id="sb-auto-content-css"' not in page:
    if "</head>" not in page:
        raise SystemExit("Cannot find </head> in upstream ui/index.html")
    page=page.replace("</head>",'  <link id="sb-auto-content-css" rel="stylesheet" href="/auto-content.css">\n</head>',1)
if 'src="auto-content.js"' not in page:
    if "</body>" not in page:
        raise SystemExit("Cannot find </body> in upstream ui/index.html")
    page=page.replace("</body>",'  <script src="/auto-content.js" defer></script>\n</body>',1)
if 'id="sb-playerhub-css"' not in page:
    page=page.replace("</head>", '  <link id="sb-playerhub-css" rel="stylesheet" href="/player-hub/players.css">\n</head>', 1)
if 'src="/player-hub/players.js"' not in page:
    anchor = '<script src="/more.js"></script>'
    if anchor not in page:
        raise SystemExit("Cannot locate more.js; Player Hub route must load after app registration.")
    page=page.replace(anchor, anchor + '\n  <script src="/player-hub/players.js"></script>', 1)
index.write_text(page,encoding="utf-8")
print("Copied SocialBoost auto-content assets into the temporary build.")

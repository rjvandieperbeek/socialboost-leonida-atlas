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
import re as _re
page=_re.sub(r'((?:src|href)="/?auto-content\.(?:js|css))"',r'\1?v=20261220b"',page)
index.write_text(page,encoding="utf-8")
print("Copied SocialBoost auto-content assets into the temporary build.")

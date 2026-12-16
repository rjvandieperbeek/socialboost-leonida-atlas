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

print("Copied SocialBoost auto-content assets into the temporary build.")

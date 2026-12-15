#!/usr/bin/env python3
"""Inject SocialBoost auto-content into a temporary GTA 6 HQ web build."""
from pathlib import Path
import argparse, json, shutil
p=argparse.ArgumentParser()
p.add_argument("--source",required=True)
args=p.parse_args()
root=Path(args.source); ui=root/"ui"; repo=Path(__file__).resolve().parents[1]
if not ui.is_dir(): raise SystemExit("Expected upstream ui directory.")
data=repo/"data"; data.mkdir(exist_ok=True)
for name in ("auto_clips.json","auto_news.json"):
    f=data/name
    if not f.exists(): f.write_text('{"updatedAt":null,"items":[]}\\n',encoding="utf-8")
    json.loads(f.read_text(encoding="utf-8"))
shutil.copy2(repo/"scripts/auto-content.js",ui/"auto-content.js")
shutil.copy2(repo/"scripts/auto-content.css",ui/"auto-content.css")
index=ui/"index.html"; s=index.read_text(encoding="utf-8")
if 'id="sb-auto-content-css"' not in s:
    if s.count("</head>")!=1: raise SystemExit("Unsafe head anchor")
    s=s.replace("</head>",'  <link id="sb-auto-content-css" rel="stylesheet" href="/auto-content.css">\\n</head>',1)
if 'src="auto-content.js"' not in s:
    if s.count("</body>")!=1: raise SystemExit("Unsafe body anchor")
    s=s.replace("</body>",'  <script src="auto-content.js" defer></script>\\n</body>',1)
if 'data-route="glitches"' not in s:
    marker='<a href="#/intel" data-route="intel"'
    if marker not in s: raise SystemExit("Intel navigation anchor missing")
    s=s.replace(marker,'<a href="#/glitches" data-route="glitches"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 14 9l7 3-7 3-2 7-2-7-7-3 7-3z"/></svg><span>Glitches & Clips</span></a>\\n      '+marker,1)
index.write_text(s,encoding="utf-8")
home=ui/"home.js"; s=home.read_text(encoding="utf-8")
if "sb-auto-content-home" not in s:
    marker="function renderHome() {"
    if marker not in s: raise SystemExit("renderHome anchor missing")
    s=s.replace(marker,marker+"\\n  const autoContentHome = window.SocialBoostAutoContent?.homeStrip?.() || '';")
    anchor="$\u007bwhatsNew()\u007d"
    if anchor not in s: raise SystemExit("Home Intel strip anchor missing")
    s=s.replace(anchor,anchor+"$\u007bautoContentHome\u007d",1)
    home.write_text(s,encoding="utf-8")
app=ui/"app.js"; s=app.read_text(encoding="utf-8")
if "glitches: () => window.SocialBoostAutoContent" not in s:
    marker="    intel: () => renderIntel(params),"
    if marker not in s: raise SystemExit("Intel route anchor missing")
    s=s.replace(marker,marker+"\\n    glitches: () => window.SocialBoostAutoContent?.render(view, params),",1)
    app.write_text(s,encoding="utf-8")
more=ui/"more.js"; s=more.read_text(encoding="utf-8")
if "route: 'glitches'" not in s:
    marker="{ title: 'Story and places', items: ["
    if marker not in s: raise SystemExit("More menu anchor missing")
    s=s.replace(marker,marker+"\\n      { route: 'glitches', label: 'Glitches & Clips', blurb: 'Latest community clips, cheats and Online updates.', art: '/images/artwork/vice-city-skyline-night.webp' },",1)
    more.write_text(s,encoding="utf-8")
out=root/"site"; api=out/"api"; api.mkdir(parents=True,exist_ok=True)
for name in ("auto_clips.json","auto_news.json"): shutil.copy2(data/name,api/name)
shutil.copy2(ui/"auto-content.js",out/"auto-content.js")
shutil.copy2(ui/"auto-content.css",out/"auto-content.css")
print("SocialBoost auto-content injected into temporary build workspace.")

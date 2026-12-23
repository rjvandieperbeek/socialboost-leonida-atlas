#!/usr/bin/env python3
"""Add the installable web app, Downloads and Updates pages to a built site.

usage: add-site-extras.py SITE_DIR   (run after build_site.py and clean-urls.py)
"""
import json, pathlib, shutil, sys, time

src = pathlib.Path(__file__).resolve().parent.parent / 'app-shell'
site = pathlib.Path(sys.argv[1])
json.loads((src / 'releases.json').read_text(encoding='utf-8'))
for name in ('releases.json', 'manifest.webmanifest', 'sw.js', 'offline.html'):
    shutil.copy(src / name, site / name)
shutil.copytree(src / 'app-icons', site / 'app-icons', dirs_exist_ok=True)
(site / 'scripts').mkdir(exist_ok=True)
for name in ('socialboost-app.js', 'socialboost-app.css'):
    shutil.copy(src / name, site / 'scripts' / name)

index = site / 'index.html'
html = index.read_text(encoding='utf-8')
ver = time.strftime('%Y%m%d%H%M', time.gmtime())
if 'manifest.webmanifest' not in html:
    head = ('<link rel="manifest" href="/manifest.webmanifest">\n<meta name="theme-color" content="#0a1226">\n'
            '<link rel="apple-touch-icon" href="/app-icons/icon-192.png">\n'
            f'<link rel="stylesheet" href="/scripts/socialboost-app.css?v={ver}">\n')
    assert '</head>' in html
    html = html.replace('</head>', head + '</head>', 1)
    end = html.rindex('</body>')
    html = html[:end] + f'<script src="/scripts/socialboost-app.js?v={ver}" defer></script>\n' + html[end:]
    index.write_text(html, encoding='utf-8')
print('added app shell extras', ver)

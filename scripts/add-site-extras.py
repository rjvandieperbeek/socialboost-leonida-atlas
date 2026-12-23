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

# Upstream shows a one-time pop-up about its own partner; that is not a SocialBoost partnership, so switch it off
# in the built site (credits and sources stay). Fails loudly if upstream changes the function.
core = site / 'core.js'
js = core.read_text(encoding='utf-8')
mark = 'function showCollaborator() {'
if mark + ' return;' not in js:
    assert js.count(mark) == 1, 'showCollaborator() not found in core.js'
    core.write_text(js.replace(mark, mark + ' return;', 1), encoding='utf-8')

index = site / 'index.html'
html = index.read_text(encoding='utf-8')
ver = time.strftime('%Y%m%d%H%M', time.gmtime())
# The static host script decides which data gets loaded; give it a build stamp so browsers never keep an old one.
assert 'src="static-host.js"' in html or 'static-host.js?v=' in html
html = html.replace('src="static-host.js"', f'src="static-host.js?v={ver}"').replace('src="/static-host.js"', f'src="/static-host.js?v={ver}"')
index.write_text(html, encoding='utf-8')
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

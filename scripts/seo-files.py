#!/usr/bin/env python3
"""Write robots.txt and sitemap.xml into a built site directory.

usage: seo-files.py SITE_DIR --base https://host [--index]
Without --index the robots.txt blocks all crawlers (test/staging hosts).
"""
import argparse, datetime, pathlib

ROUTES = ['', 'map', 'manual', 'players', 'leonida-start', 'glitches', 'socialboost-intel',
          'tracker', 'trophies', 'challenges', 'community', 'premium', 'downloads', 'updates']

ap = argparse.ArgumentParser()
ap.add_argument('site'); ap.add_argument('--base', required=True); ap.add_argument('--index', action='store_true')
a = ap.parse_args()
base = a.base.rstrip('/')
site = pathlib.Path(a.site)
today = datetime.date.today().isoformat()
robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/v1/', f'Sitemap: {base}/sitemap.xml', ''] if a.index else ['User-agent: *', 'Disallow: /', f'Sitemap: {base}/sitemap.xml', '']
(site / 'robots.txt').write_text('\n'.join(robots), encoding='utf-8')
urls = ''.join(f'  <url><loc>{base}/{r}</loc><lastmod>{today}</lastmod></url>\n' for r in ROUTES)
(site / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n', encoding='utf-8')
print('wrote robots.txt and sitemap.xml for', base, '(indexable)' if a.index else '(blocked: staging)')

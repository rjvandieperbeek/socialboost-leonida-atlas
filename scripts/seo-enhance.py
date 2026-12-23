#!/usr/bin/env python3
"""SEO layer for the production build (applied to the built site, upstream source untouched).

usage: seo-enhance.py SITE_DIR --base https://socialboost.nl
 * meta description, canonical, Open Graph, Twitter card, robots, JSON-LD (WebSite + Organization)
 * <noscript> with h1 and links, so crawlers without JavaScript still see content
 * runtime: per-route title, description, canonical and og:url (the app is a single page)
Everything stays indexable: players, premium, community and the rest.
"""
import argparse, json, pathlib, re

ROUTES = {
  '': ('SocialBoost Leonida | GTA VI kaart, database & gidsen', 'De Leonida-kaart, database en gidsen voor GTA VI. Ontdek locaties, verzamel collectibles, verdien XP en groei naar Elite.'),
  'map': ('GTA VI kaart van Leonida | SocialBoost Leonida', 'Interactieve kaart van Leonida met locaties, landmarks en collectibles voor GTA VI.'),
  'manual': ('GTA VI Field Manual en gidsen | SocialBoost Leonida', 'Stap-voor-stap gidsen, checklists en tips voor GTA VI in het Nederlands.'),
  'players': ('Mijn Leonida | SocialBoost', 'Je eigen reis door Leonida: XP, levels, missies en beloningen. Maak een gratis account en groei naar Elite.'),
  'my-leonida': ('Mijn Leonida | SocialBoost Leonida', 'Je eigen reis door Leonida: XP, levels, missies en beloningen.'),
  'leonida-start': ('Leonida Start Guide | SocialBoost Leonida', 'Nieuw in Leonida? Begin hier met de Start Guide en je eerste stappen.'),
  'glitches': ('GTA VI glitches | SocialBoost Leonida', 'Overzicht van glitches en trucs in GTA VI.'),
  'socialboost-intel': ('SocialBoost Intel: nieuws en gidsen | SocialBoost Leonida', 'Het laatste GTA VI-nieuws en gidsen. Vink gidsen af en verdien XP.'),
  'tracker': ('Collectible Tracker GTA VI | SocialBoost Leonida', 'Houd bij welke collectibles je hebt gevonden en bereik 100%.'),
  'trophies': ('GTA VI trophies en prestaties | SocialBoost Leonida', 'Alle trophies en prestaties van GTA VI met tips om ze te halen.'),
  'challenges': ('Uitdagingen | SocialBoost Leonida', 'Uitdagingen in Leonida met XP-beloningen.'),
  'community': ('Community | SocialBoost Leonida', 'Deel ontdekkingen en prestaties met andere spelers in Leonida.'),
  'downloads': ('Downloads | SocialBoost Leonida', 'Installeer SocialBoost Leonida op je telefoon, Windows-pc of Mac. Onofficiële GTA VI-fanapp.'),
  'updates': ('Updates en wat is er nieuw | SocialBoost Leonida', 'Alle vernieuwingen van SocialBoost Leonida op een rij.'),
  'premium': ('Premium / Elite | SocialBoost', 'Ontdek wat Elite betekent in Leonida. Elite verdien je met XP en spelvoortgang.'),
}

ap = argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('--base', required=True)
a = ap.parse_args(); base = a.base.rstrip('/'); site = pathlib.Path(a.site)
p = site / 'index.html'; s = p.read_text(encoding='utf-8')
title, desc = ROUTES['']
esc = lambda t: t.replace('&', '&amp;').replace('"', '&quot;')
s = re.sub(r'<title>.*?</title>', '<title>' + esc(title) + '</title>', s, count=1, flags=re.S)
s = re.sub(r'\s*<meta name="description"[^>]*>', '', s)
s = re.sub(r'\s*<link rel="canonical"[^>]*>', '', s)
img = f'{base}/assets/og-socialboost-leonida.jpg'
ld = {'@context': 'https://schema.org', '@graph': [
  {'@type': 'WebSite', '@id': base + '/#website', 'url': base + '/', 'name': 'SocialBoost Leonida', 'inLanguage': 'nl-NL',
   'description': desc, 'publisher': {'@id': base + '/#org'}},
  {'@type': 'Organization', '@id': base + '/#org', 'name': 'SocialBoost', 'url': base + '/', 'logo': base + '/images/gta6.png'}]}
head = f'''
  <meta name="description" content="{esc(desc)}">
  <link rel="canonical" href="{base}/">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <meta property="og:type" content="website"><meta property="og:site_name" content="SocialBoost Leonida"><meta property="og:locale" content="nl_NL">
  <meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}">
  <meta property="og:url" content="{base}/"><meta property="og:image" content="{img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(title)}"><meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{img}">
  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
  <script id="sb-seo-runtime">(function(){{var R={json.dumps({('/' + k if k else '/'): list(v) for k, v in ROUTES.items()}, ensure_ascii=False)},B={json.dumps(base)};
  function set(sel,attr,val,make){{var e=document.querySelector(sel);if(!e&&make){{e=document.createElement(make.tag);for(var k in make.attrs)e.setAttribute(k,make.attrs[k]);document.head.appendChild(e);}}if(e)e.setAttribute(attr,val);}}
  function apply(){{var p=location.pathname.replace(/\\/+$/,'')||'/';var r=R[p];if(!r)return;document.title=r[0];
    set('meta[name=description]','content',r[1]);set('link[rel=canonical]','href',B+(p==='/'?'/':p));
    set('meta[property="og:title"]','content',r[0]);set('meta[property="og:description"]','content',r[1]);set('meta[property="og:url"]','content',B+(p==='/'?'/':p));}}
  function later(){{setTimeout(apply,60);}}window.addEventListener('sbroute',later);window.addEventListener('popstate',later);window.addEventListener('load',function(){{setTimeout(apply,900);}});}})();</script>'''
s = s.replace('</head>', head + '\n</head>', 1)
nav = ''.join(f'<li><a href="/{k}">{esc(v[0].split(" | ")[0])}</a></li>' for k, v in ROUTES.items() if k and k != 'my-leonida')
fallback = f'<noscript><h1>SocialBoost Leonida: GTA VI kaart, database en gidsen</h1><p>{esc(desc)} Dit is een onofficieel fanproject, niet gelieerd aan Rockstar Games.</p><ul>{nav}</ul></noscript>'
s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + '\n' + fallback, s, count=1)
assert 'rel="canonical"' in s and '<noscript><h1>' in s 
p.write_text(s, encoding='utf-8')
print('SEO layer applied for', base)

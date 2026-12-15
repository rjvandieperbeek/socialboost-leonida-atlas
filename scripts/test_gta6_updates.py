#!/usr/bin/env python3
import importlib.util, json, tempfile
from pathlib import Path
spec=importlib.util.spec_from_file_location("aggregator",Path(__file__).with_name("fetch_gta6_updates.py"))
mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
assert mod.category("GTA VI glitch exploit")=="Glitches"
assert mod.category("GTA Online weekly update")=="GTA Online"
assert mod.category("GTA 6 money glitch after patch")=="Glitches"
assert mod.category("GTA 6 cheat secret")=="Cheats"
assert mod.category("GTA 6 rare car spawn location")=="Rare Vehicles"
assert mod.category("GTA 6 hidden rare weapon")=="Rare Items"
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/"legacy.json"
 p.write_text(json.dumps({"items":[{"id":"legacy","title":"Old glitch","category":"Glitches & Clips"}]}),encoding="utf-8")
 mod.write_merge(p,[],("id","sourceUrl"))
 assert json.loads(p.read_text(encoding="utf-8"))["items"][0]["category"]=="Glitches"
assert mod.game_mode("GTA 6 Story Mode money glitch")=="Story Mode"
assert mod.game_mode("GTA Online solo money glitch")=="Online"
assert mod.game_mode("GTA 6 rare car location")=="Both / unverified"
assert mod.content_topic("GTA 6 repeatable cash glitch")=="Money & payouts"
assert mod.date_iso("2026-12-14T12:00:00Z").endswith("+00:00")
atom=b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><entry><id>https://www.youtube.com/watch?v=abcdefghijk</id><yt:videoId>abcdefghijk</yt:videoId><title>Grand Theft Auto VI Trailer</title><published>2026-12-14T12:00:00Z</published><link rel="alternate" href="https://www.youtube.com/watch?v=abcdefghijk"/></entry></feed>"""
parsed=mod.rss_parse(atom,"Rockstar Games YouTube",True)
assert len(parsed)==1 and parsed[0]["videoId"]=="abcdefghijk" and parsed[0]["sourceType"]=="Official"
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/"auto_news.json"
 p.write_text(json.dumps({"items":[{"id":"manual","title":"Curated"}]}),encoding="utf-8")
 n=mod.write_merge(p,[{"id":"auto","title":"New"},{"id":"manual","title":"Replace"}],("id","sourceUrl"))
 rows=json.loads(p.read_text(encoding="utf-8"))["items"]
 assert n==2 and next(x for x in rows if x["id"]=="manual")["title"]=="Curated"
print("Aggregator tests passed.")

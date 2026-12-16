from pathlib import Path
from datetime import datetime, timezone
import importlib.util,json,tempfile
p=Path(__file__).with_name("fetch_gta6_updates.py")
spec=importlib.util.spec_from_file_location("feed",p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
assert m.relevant("GTA VI rare vehicle location")
assert m.relevant("Grand Theft Auto VI update")
assert not m.relevant("Grand Theft Auto V update")
assert not m.relevant("GTA 5 Online weekly update")
assert m.category("GTA VI rare car spawn")=="Rare Vehicles"
assert m.category("GTA VI exclusive mod shop cars new glitch guide")=="Rare Vehicles"
assert m.category("GTA 6 secret fastest car")=="Rare Vehicles"
assert m.category("GTA VI patch notes")=="Patches"
assert m.category("GTA 6 teddy bear van infinite money glitch after patch")=="Glitches"
assert m.category("GTA 6 secret Thrax car location")=="Rare Vehicles"
assert m.category("GTA 6 secret weapon location")=="Rare Items"
assert m.game_mode("GTA VI Story Mode glitch")=="Story Mode"
assert "niet beschikbaar" in m.game_mode("GTA Online weekly update")
assert m.recent(datetime.now(timezone.utc).isoformat())
assert m.recent("2026-12-14")
assert not m.recent("2020-01-01T00:00:00+00:00")
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/"f.json";f.write_text(json.dumps({"items":[{"id":"a","title":"Curated"}]}))
 assert m.write_merge(f,[{"id":"a","title":"Replace"},{"id":"b","title":"New"}],("id",))==2
 assert next(x for x in json.loads(f.read_text())["items"] if x["id"]=="a")["title"]=="Curated"
# RSS 2.0 fixture: validate parsing and source attribution using a fixed recent UTC date.
rss=b'''<?xml version="1.0"?><rss version="2.0"><channel><item><title>Grand Theft Auto VI update</title><link>https://www.rockstargames.com/news/a</link><pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>'''
parsed=m.rss(rss,"Rockstar",True)
assert len(parsed)==1, parsed
assert parsed[0]["sourceType"]=="Official"
assert parsed[0]["category"]=="GTA VI News"
print("GTA VI content collector tests passed.")

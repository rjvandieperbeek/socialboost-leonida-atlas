from pathlib import Path
from datetime import datetime, timezone
import importlib.util,json,tempfile
p=Path(__file__).with_name("fetch_gta6_updates.py")
spec=importlib.util.spec_from_file_location("feed",p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
assert m.relevant("GTA VI rare vehicle location")
assert not m.relevant("GTA 5 Online weekly update")
assert m.category("GTA VI rare car spawn")=="Rare Vehicles"
assert m.category("GTA VI patch notes")=="Patches"
assert m.game_mode("GTA VI Story Mode glitch")=="Story Mode"
assert "niet beschikbaar" in m.game_mode("GTA Online weekly update")
assert m.recent(datetime.now(timezone.utc).isoformat())
assert not m.recent("2020-01-01T00:00:00+00:00")
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/"f.json";f.write_text(json.dumps({"items":[{"id":"a","title":"Curated"}]}))
 assert m.write_merge(f,[{"id":"a","title":"Replace"},{"id":"b","title":"New"}],("id",))==2
 assert next(x for x in json.loads(f.read_text())["items"] if x["id"]=="a")["title"]=="Curated"
# Atom metadata fixture: feed must preserve an official GTA VI entry and its canonical URL.
atom=f'''<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://www.rockstargames.com/news/a</id><title>Grand Theft Auto VI update</title><published>{datetime.now(timezone.utc).isoformat()}</published><link rel="alternate" href="https://www.rockstargames.com/news/a" /></entry></feed>'''.encode()
parsed=m.rss(atom,"Rockstar",True)
assert len(parsed)==1, parsed
assert parsed[0]["sourceType"]=="Official"
assert parsed[0]["category"]=="GTA VI News"
print("GTA VI content collector tests passed.")

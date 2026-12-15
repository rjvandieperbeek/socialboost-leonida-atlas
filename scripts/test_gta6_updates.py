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
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/"f.json";f.write_text(json.dumps({"items":[{"id":"a","title":"Curated"}]}))
 assert m.write_merge(f,[{"id":"a","title":"Replace"},{"id":"b","title":"New"}],("id",))==2
 assert next(x for x in json.loads(f.read_text())["items"] if x["id"]=="a")["title"]=="Curated"
date=datetime.now(timezone.utc).isoformat()
atom=f'''<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://x.test/a</id><title>Grand Theft Auto VI news</title><published>{date}</published><link rel="alternate" href="https://x.test/a"></link></entry></feed>'''.encode()
assert len(m.rss(atom,"Rockstar",True))==1
print("GTA VI content collector tests passed.")

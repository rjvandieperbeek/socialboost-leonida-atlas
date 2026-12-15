#!/usr/bin/env python3
import importlib.util, json, tempfile
from pathlib import Path
spec=importlib.util.spec_from_file_location("aggregator",Path(__file__).with_name("fetch_gta6_updates.py"))
mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
assert mod.category("GTA VI glitch exploit")=="Glitches"
assert mod.category("GTA Online weekly update")=="Patches"
assert mod.category("GTA 6 cheat secret")=="Cheats"
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/"auto_news.json"
 p.write_text(json.dumps({"items":[{"id":"manual","title":"Curated"}]}),encoding="utf-8")
 n=mod.write_merge(p,[{"id":"auto","title":"New"},{"id":"manual","title":"Replace"}],("id","sourceUrl"))
 rows=json.loads(p.read_text(encoding="utf-8"))["items"]
 assert n==2 and next(x for x in rows if x["id"]=="manual")["title"]=="Curated"
print("Aggregator tests passed.")

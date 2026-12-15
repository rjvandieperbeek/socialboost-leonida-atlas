#!/usr/bin/env python3
"""Metadata-only GTA VI news and YouTube embed catalogue generator."""
from __future__ import annotations
import argparse, html, json, os, re, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"
UA="SocialBoostLeonidaContentBot/1.0 (+https://socialboost.nl)"
MAX_AGE_DAYS=int(os.getenv("CONTENT_MAX_AGE_DAYS","120"))
MAX_ITEMS=int(os.getenv("CONTENT_MAX_ITEMS","80"))
SEARCHES=[
 ("Glitches", "GTA 6 story mode money glitch | GTA VI story mode money exploit"),
 ("Glitches", "GTA 6 online money glitch | GTA Online money exploit"),
 ("Glitches", "GTA 6 solo money method glitch | GTA VI repeatable money method"),
 ("Rare Vehicles", "GTA 6 rare cars locations | GTA VI rare vehicle spawn"),
 ("Rare Items", "GTA 6 rare items weapons collectibles locations | GTA VI hidden items"),
 ("Cheats", "GTA 6 cheats | GTA VI secrets | GTA 6 easter egg"),
 ("GTA Online", "GTA Online weekly update | GTA Online money method"),
]
# Community feeds are untrusted and must be displayed with a Community label.
# Rockstar Newswire HTML is intentionally not scraped. Add only a verified public RSS/Atom URL.
FEEDS=[
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UC6VcWc1rAoWdBCM0JxrRQ3A","source":"Rockstar Games YouTube","official":True},
 {"url":"https://www.reddit.com/r/GTA6/.rss","source":"r/GTA6 community","official":False},
 {"url":"https://www.reddit.com/r/gtaonline/.rss","source":"r/gtaonline community","official":False},
]

def get(url: str, accept: str="*/*") -> bytes:
 req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":accept})
 with urllib.request.urlopen(req,timeout=20) as res: return res.read(3_000_000)

def date_iso(value: str|None) -> str:
 if not value: return datetime.now(timezone.utc).isoformat()
 try:
  dt=datetime.fromisoformat(value.strip().replace("Z","+00:00"))
  if dt.tzinfo is None: dt=dt.replace(tzinfo=timezone.utc)
  return dt.astimezone(timezone.utc).isoformat()
 except ValueError:
  try: return parsedate_to_datetime(value).astimezone(timezone.utc).isoformat()
  except Exception: return datetime.now(timezone.utc).isoformat()

def recent(value: str) -> bool:
 try: return (datetime.now(timezone.utc)-datetime.fromisoformat(value.replace("Z","+00:00"))).total_seconds() <= MAX_AGE_DAYS*86400
 except Exception: return True

def category(text: str, fallback: str|None=None) -> str|None:
 s=text.casefold()
 if any(k in s for k in ("rare car","rare vehicle","unreleased car","hidden car","vehicle spawn")): return "Rare Vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","unique item","collectible location")): return "Rare Items"
 if any(k in s for k in ("glitch","exploit","bug","dupe","money method","money glitch","cash glitch","solo method")): return "Glitches"
 if any(k in s for k in ("cheat","secret","easter egg","unlock code")): return "Cheats"
 if any(k in s for k in ("gta online","gtao","weekly update","online update")): return "GTA Online"
 if any(k in s for k in ("patch notes","title update","hotfix","patch","update notes")): return "Patches"
 if any(k in s for k in ("gta 6","gta vi","grand theft auto vi","grand theft auto 6")): return fallback
 return None

def game_mode(text: str) -> str:
 s=text.casefold()
 if any(k in s for k in ("gta online","gtao","online money","online glitch","online exploit","online mode")): return "Online"
 if any(k in s for k in ("story mode","single player","single-player","offline mode","story money")): return "Story Mode"
 return "Both / unverified"

def content_topic(text: str) -> str:
 s=text.casefold()
 if any(k in s for k in ("money","cash","payout","earn","profit","dupe","sell glitch")): return "Money & payouts"
 if any(k in s for k in ("rare car","rare vehicle","vehicle spawn","hidden car","unreleased car")): return "Rare vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","unique item","collectible")): return "Rare items"
 return "Discovery"

def load(path: Path) -> list[dict[str,Any]]:
 if not path.exists(): return []
 data=json.loads(path.read_text(encoding="utf-8"))
 if isinstance(data,dict): data=data.get("items",[])
 return data if isinstance(data,list) else []

def write_merge(path: Path, incoming: list[dict[str,Any]], keys: tuple[str,...]) -> int:
 # Existing entry wins on collisions, preserving hand-maintained content if later seeded.
 existing=load(path)
 merged={}
 for item in existing+incoming:
  key=next((str(item.get(k,"")).strip() for k in keys if item.get(k)),"")
  if not key: continue
  if key not in merged:
   merged[key]=dict(item)
  else:
   # Preserve editorial content while backfilling metadata from the current collector.
   for field,value in item.items():
    if field not in merged[key] or merged[key][field] in (None,""):
     merged[key][field]=value
 for item in merged.values():
  # Keep legacy labels compatible with the visible category filters.
  if item.get("category") == "Glitches & Clips": item["category"] = "Glitches"
  item.setdefault("gameMode","Both / unverified")
  item.setdefault("topic",content_topic(item.get("title","")+" "+item.get("summary","")))
  item.setdefault("verificationStatus","Official source" if item.get("sourceType")=="Official" else "Unverified community")
 values=sorted(merged.values(),key=lambda x:x.get("publishedAt",""),reverse=True)[:MAX_ITEMS]
 tmp=path.with_suffix(path.suffix+".tmp")
 tmp.write_text(json.dumps({"updatedAt":datetime.now(timezone.utc).isoformat(),"items":values},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
 tmp.replace(path)
 return len(values)

def youtube(api_key: str) -> list[dict[str,Any]]:
 items=[]; seen=set()
 for fallback,query in SEARCHES:
  params=urllib.parse.urlencode({
   "part":"snippet","q":query,"type":"video","order":"date","maxResults":15,
   "videoEmbeddable":"true","safeSearch":"moderate",
   "publishedAfter":(datetime.now(timezone.utc)-timedelta(days=MAX_AGE_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ"),
   "key":api_key,
  })
  try: payload=json.loads(get("https://www.googleapis.com/youtube/v3/search?"+params,"application/json"))
  except Exception as exc:
   print(f"YouTube query {fallback} failed: {exc}",file=sys.stderr); continue
  for row in payload.get("items",[]):
   vid=(row.get("id") or {}).get("videoId"); sn=row.get("snippet") or {}
   if not vid or vid in seen: continue
   seen.add(vid)
   title=html.unescape(sn.get("title","")).strip()
   items.append({
    "videoId":vid,"title":title,"channelName":html.unescape(sn.get("channelTitle","")).strip(),
    "publishedAt":date_iso(sn.get("publishedAt")),"category":category(title,fallback) or fallback,
    "gameMode":game_mode(title),"topic":content_topic(title),
    "source":"Community","sourceType":"Community",
    "sourceUrl":f"https://www.youtube.com/watch?v={vid}",
    "embedUrl":f"https://www.youtube-nocookie.com/embed/{vid}",
   })
 return items

def rss_parse(raw: bytes, source: str, official: bool) -> list[dict[str,Any]]:
 try: root=ET.fromstring(raw)
 except ET.ParseError: return []
 ns={"a":"http://www.w3.org/2005/Atom"}
 entries=root.findall(".//item") or root.findall(".//a:entry",ns)
 out=[]
 for e in entries:
  title=e.findtext("title") or e.findtext("a:title",namespaces=ns) or ""
  link=e.find("link")
  if link is None: link=e.find("a:link",ns)
  url=(link.text or "").strip() if link is not None and link.text else (link.get("href","") if link is not None else "")
  if not url:
   ident=e.findtext("guid") or e.findtext("id") or ""; url=ident if ident.startswith("http") else ""
  description=e.findtext("description") or e.findtext("summary") or e.findtext("a:summary",namespaces=ns) or ""
  pub=e.findtext("pubDate") or e.findtext("published") or e.findtext("updated") or e.findtext("a:published",namespaces=ns) or e.findtext("a:updated",namespaces=ns) or ""
  clean_description=re.sub(r"<[^>]*>"," ",description)
  official_gta=official and any(k in (title+" "+clean_description).casefold() for k in ("gta vi","gta 6","grand theft auto vi","grand theft auto 6"))
  fallback="GTA VI News" if official_gta else None
  cat=category(title+" "+clean_description,fallback)
  if not url or not cat: continue
  published=date_iso(pub)
  if not recent(published): continue
  video_id=e.findtext("{http://www.youtube.com/xml/schemas/2015}videoId")
  out.append({
   "id":url,"title":html.unescape(re.sub(r"<[^>]*>"," ",title)).strip(),
   "summary":html.unescape(re.sub(r"<[^>]*>"," ",description)).strip()[:320],
   "publishedAt":published,"category":cat,
   "gameMode":game_mode(title+" "+clean_description),"topic":content_topic(title+" "+clean_description),
   "source":source,"sourceType":"Official" if official else "Community","sourceUrl":url,
   **({"videoId":video_id,"embedUrl":f"https://www.youtube-nocookie.com/embed/{video_id}"} if video_id else {}),
  })
 return out

def news() -> list[dict[str,Any]]:
 out=[]
 for feed in FEEDS:
  try: out.extend(rss_parse(get(feed["url"],"application/rss+xml, application/atom+xml, application/xml"),feed["source"],feed["official"]))
  except Exception as exc: print(f"Feed {feed['source']} unavailable: {exc}",file=sys.stderr)
 return out

def main() -> int:
 p=argparse.ArgumentParser()
 p.add_argument("--offline",action="store_true")
 args=p.parse_args()
 DATA.mkdir(parents=True,exist_ok=True)
 clips=[]; articles=[]
 if not args.offline:
  key=os.getenv("YOUTUBE_API_KEY","").strip()
  if key: clips=youtube(key)
  else: print("YOUTUBE_API_KEY missing; YouTube sync skipped.",file=sys.stderr)
  articles=news()
 a=write_merge(DATA/"auto_clips.json",clips,("videoId","sourceUrl"))
 b=write_merge(DATA/"auto_news.json",articles,("id","sourceUrl"))
 print(f"Saved {a} unique clips and {b} unique news records.")
 return 0
if __name__=="__main__": raise SystemExit(main())

"""Metadata-only automatic discovery for GTA VI community videos."""
from __future__ import annotations
import argparse, html, json, os, re, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/"data"
UA="SocialBoostLeonidaContentBot/1.0 (+https://socialboost.nl)"
MAX_AGE_DAYS=int(os.getenv("CONTENT_MAX_AGE_DAYS","30")); MAX_ITEMS=int(os.getenv("CONTENT_MAX_ITEMS","60"))
SEARCHES=[
 ("Glitches","GTA VI story mode glitch after patch rare vehicle spawn hidden car secret"),
 ("Glitches","GTA 6 story mode money glitch solo repeatable exploit"),
 ("Rare Vehicles","GTA VI rare car location hidden vehicle spawn new vehicle"),
 ("Rare Items","GTA VI rare weapon collectible hidden item location"),
 ("Cheats","GTA VI cheat codes secrets easter eggs hidden locations"),
 ("Patches","GTA VI title update patch notes hotfix"),
 ("GTA Online","GTA Online weekly update money method"),
]
FEEDS=[
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UC6VcWc1rAoWdBCM0JxrRQ3A","source":"Rockstar Games YouTube","official":True},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UCqheS9rd4_nojHk3H-FR2XQ","source":"DPJ YouTube","official":False},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UClBnxUXbfpnwZjchDz52B7Q","source":"Caspahz YouTube","official":False},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UCVN3n-YXSQtYu1x2mtZFWfg","source":"LaazrGaming YouTube","official":False},

 {"url":"https://feeds.feedburner.com/ign/games-all","source":"IGN","official":False,"news":True},
 {"url":"https://www.gamespot.com/feeds/news/","source":"GameSpot","official":False,"news":True},
 {"url":"https://www.eurogamer.net/feed","source":"Eurogamer","official":False,"news":True},
 {"url":"https://www.videogameschronicle.com/feed/","source":"Video Games Chronicle","official":False,"news":True},
 {"url":"https://www.pcgamer.com/rss/","source":"PC Gamer","official":False,"news":True},
 {"url":"https://www.polygon.com/rss/index.xml","source":"Polygon","official":False,"news":True},
 {"url":"https://kotaku.com/rss","source":"Kotaku","official":False,"news":True},
 {"url":"https://www.gamesradar.com/rss/","source":"GamesRadar","official":False,"news":True},
 {"url":"https://www.gematsu.com/feed","source":"Gematsu","official":False,"news":True},
]
def get(url:str,accept:str="*/*")->bytes:
 req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":accept})
 with urllib.request.urlopen(req,timeout=20) as r:return r.read(2_000_000)
def date_iso(v:str|None)->str:
 if not v:return datetime.now(timezone.utc).isoformat()
 try:
  d=datetime.fromisoformat(v.strip().replace("Z","+00:00"))
  if d.tzinfo is None:d=d.replace(tzinfo=timezone.utc)
  return d.astimezone(timezone.utc).isoformat()
 except ValueError:
  try:return parsedate_to_datetime(v).astimezone(timezone.utc).isoformat()
  except Exception:return ""
def recent(v:str)->bool:
 try:
  d=datetime.fromisoformat(v.replace("Z","+00:00"))
  if d.tzinfo is None:d=d.replace(tzinfo=timezone.utc)
  age=(datetime.now(timezone.utc)-d.astimezone(timezone.utc)).total_seconds()
  return 0<=age<=MAX_AGE_DAYS*86400
 except Exception:return False
def category(text:str,fallback:str|None=None)->str|None:
 s=text.casefold()
 if any(k in s for k in ("gta online","gtao","weekly update","online update")):return "GTA Online"
 if any(k in s for k in ("patch notes","title update","hotfix","patch notes","game update")):return "Patches"
 if any(k in s for k in ("money glitch","infinite money","money bag dupe","cash glitch","money method")):return "Glitches"
 if any(k in s for k in ("rare car","rare vehicle","unreleased car","hidden car","vehicle spawn","new car","mod shop car","exclusive mod shop","exclusive car","fastest car","secret car","hidden vehicle","secret thrax","unmarked police car","bugatti")):return "Rare Vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","unique item","collectible","collectible location","secret weapon")):return "Rare Items"
 if any(k in s for k in ("glitch","exploit","bug","dupe","solo method")) and "no glitches" not in s:return "Glitches"
 if any(k in s for k in ("cheat code","cheat codes","easter egg","unlock code")):return "Cheats"
 if any(k in s for k in ("grand theft auto vi","gta vi","gta 6")):return fallback
 return None
def relevant(text:str)->bool:
 s=text.casefold()
 if re.search(r"\bgta\s*5\b|\bgta\s*v\b|grand theft auto v\b",s):return False
 return any(k in s for k in ("gta vi","gta 6","grand theft auto vi","grand theft auto 6"))
def game_mode(text:str)->str:
 s=text.casefold()
 if any(k in s for k in ("gta online","gtao","online mode","online glitch","online exploit")):return "GTA Online — niet beschikbaar voor GTA VI"
 if any(k in s for k in ("story mode","single player","single-player","offline mode")):return "Story Mode"
 return "Story Mode"
def topic(text:str)->str:
 s=text.casefold()
 if any(k in s for k in ("money","cash","payout","earn","profit","dupe")):return "Money & payouts"
 if any(k in s for k in ("rare car","rare vehicle","vehicle spawn","hidden car","new car","mod shop car","exclusive car","fastest car","secret car","hidden vehicle")):return "Rare vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","unique item","collectible")):return "Rare items"
 return "Discovery"
def load(path:Path)->list[dict[str,Any]]:
 if not path.exists():return []
 d=json.loads(path.read_text(encoding="utf-8")); d=d.get("items",[]) if isinstance(d,dict) else d
 return d if isinstance(d,list) else []
def write_merge(path:Path,incoming:list[dict[str,Any]],keys:tuple[str,...])->int:
 merged={}
 for item in load(path)+incoming:
  k=next((str(item.get(f,"")).strip() for f in keys if item.get(f)),"")
  if not k:continue
  if k not in merged:merged[k]=dict(item)
  else:
   for f,v in item.items():
    if f not in merged[k] or merged[k][f] in (None,""):merged[k][f]=v
 for x in merged.values():
  x.setdefault("verificationStatus","Officiële bron" if x.get("sourceType")=="Official" else ("Nieuwsbron" if x.get("sourceType")=="Publisher" else "Community • niet geverifieerd"))
 values=sorted((x for x in merged.values() if recent(date_iso(x.get("publishedAt")))),key=lambda x:x.get("publishedAt",""),reverse=True)[:MAX_ITEMS]
 tmp=path.with_suffix(".tmp"); tmp.write_text(json.dumps({"updatedAt":datetime.now(timezone.utc).isoformat(),"items":values},ensure_ascii=False,indent=2)+"\n",encoding="utf-8"); tmp.replace(path)
 return len(values)
def youtube(key:str)->list[dict[str,Any]]:
 out=[]; seen=set()
 for cat,q in SEARCHES:
  p=urllib.parse.urlencode({"part":"snippet","q":q,"type":"video","order":"date","maxResults":25,"videoEmbeddable":"true","safeSearch":"strict","publishedAfter":(datetime.now(timezone.utc)-timedelta(days=MAX_AGE_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ"),"key":key})
  try:d=json.loads(get("https://www.googleapis.com/youtube/v3/search?"+p,"application/json"))
  except urllib.error.HTTPError as e:
   print(f"YouTube {cat} search failed: HTTP {e.code}; keeping existing validated items.",file=sys.stderr)
   if e.code==429:break
   continue
  except Exception as e:print(f"YouTube {cat} search failed: {e}; keeping existing validated items.",file=sys.stderr);continue
  for row in d.get("items",[]):
   vid=(row.get("id") or {}).get("videoId"); sn=row.get("snippet") or {}
   title=html.unescape(sn.get("title","")).strip(); desc=html.unescape(sn.get("description","")).strip()
   hay=title+" "+desc
   actual=category(hay)
   if not vid or vid in seen or not relevant(hay) or not actual:continue
   if actual=="GTA Online":continue # never present GTA V/Online as a GTA VI playable method
   if cat=="Rare Vehicles" and actual!="Rare Vehicles":continue
   if cat=="Rare Items" and actual!="Rare Items":continue
   if cat=="Cheats" and actual!="Cheats":continue
   if cat=="Patches" and actual!="Patches":continue
   seen.add(vid)
   pub=date_iso(sn.get("publishedAt"))
   if not recent(pub):continue
   channel_id=sn.get("channelId","")
   official=channel_id=="UC6VcWc1rAoWdBCM0JxrRQ3A"
   channel=html.unescape(sn.get("channelTitle","")).strip()
   source="Rockstar Games YouTube" if official else "YouTube community search"
   verification="Officiële bron" if official else "Community • niet geverifieerd"
   out.append({"videoId":vid,"title":title,"summary":re.sub(r"\s+"," ",desc)[:240],"channelName":channel,"publishedAt":pub,"category":actual,"gameMode":game_mode(hay),"topic":topic(hay),"source":source,"sourceType":"Official" if official else "Community","sourceUrl":f"https://www.youtube.com/watch?v={vid}","embedUrl":f"https://www.youtube-nocookie.com/embed/{vid}","verificationStatus":verification})
 return out
def rss(raw:bytes,source:str,official:bool,news:bool=False)->list[dict[str,Any]]:
 """Parse RSS 2.0 or Atom without relying on default namespace prefixes."""
 try:root=ET.fromstring(raw)
 except ET.ParseError:return []
 def children(node,name):
  return [x for x in list(node) if x.tag.rsplit("}",1)[-1]==name]
 def value(node,*names):
  for name in names:
   found=children(node,name)
   if found:
    text_value="".join(found[0].itertext()).strip()
    if text_value:return text_value
  return ""
 entries=[x for x in root.iter() if x.tag.rsplit("}",1)[-1] in ("item","entry")]
 out=[]
 for e in entries:
  title=value(e,"title")
  link_nodes=children(e,"link")
  url=""
  for link in link_nodes:
   url=(link.attrib.get("href") or "".join(link.itertext())).strip()
   if url:break
  if not url:
   url=value(e,"link","id","guid")
  if not url:continue
  desc=value(e,"description","summary","content")
  pub=value(e,"pubDate","published","updated","date")
  plain=re.sub(r"<[^>]*>"," ",desc); text_value=title+" "+plain
  if not relevant(text_value):continue
  cat=category(text_value,"GTA VI News" if (official or news) else None)
  if not cat or cat=="GTA Online":continue
  date=date_iso(pub)
  if not date or not recent(date):continue
  video=value(e,"videoId")
  out.append({"id":url,"title":html.unescape(re.sub(r"<[^>]*>"," ",title)).strip(),"summary":html.unescape(re.sub(r"\\s+"," ",plain)).strip()[:260],"publishedAt":date,"category":cat,"gameMode":game_mode(text_value),"topic":topic(text_value),"source":source,"channelName":source.replace(" YouTube",""),"sourceType":"Official" if official else ("Publisher" if news else "Community"),"sourceUrl":url,**({"videoId":video,"embedUrl":f"https://www.youtube-nocookie.com/embed/{video}"} if video else {})})
 return out

def main()->int:
 p=argparse.ArgumentParser();p.add_argument("--offline",action="store_true");a=p.parse_args();DATA.mkdir(parents=True,exist_ok=True)
 vids=[];articles=[]
 if not a.offline:
  key=os.getenv("YOUTUBE_API_KEY","").strip()
  if key:vids=youtube(key)
  else:print("YOUTUBE_API_KEY ontbreekt; YouTube-zoekactie overgeslagen.",file=sys.stderr)
  for f in FEEDS:
   try:
    feed_items=rss(get(f["url"],"application/rss+xml, application/atom+xml, application/xml"),f["source"],f["official"],f.get("news",False))
    if f["official"] or f.get("news"):articles.extend(feed_items)
    else:vids.extend(feed_items)
   except Exception as e:print(f"Feed {f['source']} unavailable: {e}",file=sys.stderr)
 a_count=write_merge(DATA/"auto_clips.json",vids,("videoId","sourceUrl"));b_count=write_merge(DATA/"auto_news.json",articles,("id","sourceUrl"))
 print(f"Saved {a_count} clips and {b_count} news entries.")
 return 0
if __name__=="__main__":raise SystemExit(main())

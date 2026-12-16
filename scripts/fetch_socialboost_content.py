#!/usr/bin/env python3
"""Refresh SocialBoost GTA VI news and community video metadata independently."""
from __future__ import annotations
import html,json,os,re,sys,urllib.parse,urllib.request,xml.etree.ElementTree as ET
from datetime import datetime,timezone,timedelta
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; DATA=ROOT/"content"; DATA.mkdir(parents=True,exist_ok=True)
UA="SocialBoostContentBot/1.0 (+https://socialboost.nl)"
MAX_AGE=int(os.getenv("CONTENT_MAX_AGE_DAYS","45")); MAX_ITEMS=int(os.getenv("CONTENT_MAX_ITEMS","80"))
FEEDS=[
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UC6VcWc1rAoWdBCM0JxrRQ3A","source":"Rockstar Games YouTube","official":True},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UCqheS9rd4_nojHk3H-FR2XQ","source":"DPJ YouTube","official":False},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UClBnxUXbfpnwZjchDz52B7Q","source":"Caspahz YouTube","official":False},
 {"url":"https://www.youtube.com/feeds/videos.xml?channel_id=UCVN3n-YXSQtYu1x2mtZFWfg","source":"LaazrGaming YouTube","official":False},
]
def fetch(url,accept="*/*"):
 req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":accept})
 with urllib.request.urlopen(req,timeout=22) as r:return r.read(2_000_000)
def iso(value):
 if not value:return ""
 try:
  d=datetime.fromisoformat(value.strip().replace("Z","+00:00"))
  if d.tzinfo is None:d=d.replace(tzinfo=timezone.utc)
  return d.astimezone(timezone.utc).isoformat()
 except ValueError:
  try:
   from email.utils import parsedate_to_datetime
   return parsedate_to_datetime(value).astimezone(timezone.utc).isoformat()
  except Exception:return ""
def recent(value):
 try:
  d=datetime.fromisoformat(value.replace("Z","+00:00"))
  age=(datetime.now(timezone.utc)-d.astimezone(timezone.utc)).total_seconds()
  return 0<=age<=MAX_AGE*86400
 except Exception:return False
def relevant(text):
 s=text.casefold()
 if re.search(r"\bgta\s*5\b|\bgta\s*v\b|grand theft auto v\b",s):return False
 return any(k in s for k in ("gta vi","gta 6","grand theft auto vi","grand theft auto 6"))
def category(text,fallback=None):
 s=text.casefold()
 if any(k in s for k in ("patch notes","title update","hotfix","game update")):return "Patches"
 if any(k in s for k in ("money glitch","infinite money","cash glitch","money method","dupe glitch")):return "Glitches"
 if any(k in s for k in ("rare car","rare vehicle","hidden car","vehicle spawn","new car","fastest car","secret car")):return "Rare Vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","collectible","secret weapon")):return "Rare Items"
 if any(k in s for k in ("cheat code","cheat codes","easter egg","unlock code")):return "Cheats"
 if any(k in s for k in ("glitch","exploit","bug")) and "no glitches" not in s:return "Glitches"
 if any(k in s for k in ("grand theft auto vi","gta vi","gta 6")):return fallback or "GTA VI News"
 return None
def topic(text):
 s=text.casefold()
 if any(k in s for k in ("money","cash","payout","earn","profit","dupe")):return "Money & payouts"
 if any(k in s for k in ("rare car","rare vehicle","vehicle spawn","hidden car")):return "Rare vehicles"
 if any(k in s for k in ("rare item","rare weapon","hidden item","collectible")):return "Rare items"
 return "Discovery"
def mode(text):
 return "GTA Online — niet beschikbaar voor GTA VI" if any(k in text.casefold() for k in ("gta online","gtao","online mode")) else "Story Mode"
def parse_feed(raw,source,official):
 try:root=ET.fromstring(raw)
 except ET.ParseError:return []
 out=[]
 for entry in root.iter():
  if entry.tag.rsplit("}",1)[-1] not in ("item","entry"):continue
  def val(name):
   for child in list(entry):
    if child.tag.rsplit("}",1)[-1]==name:
     txt="".join(child.itertext()).strip()
     if txt:return txt
   return ""
  title=html.unescape(val("title"));link=""
  for child in list(entry):
   if child.tag.rsplit("}",1)[-1]=="link":
    link=(child.attrib.get("href") or "".join(child.itertext())).strip()
    if link:break
  link=link or val("guid") or val("id")
  description=html.unescape(val("description") or val("summary"))
  published=iso(val("pubDate") or val("published") or val("updated"))
  text=title+" "+re.sub(r"<[^>]*>"," ",description)
  cat=category(text,"GTA VI News" if official else None)
  if not link or not relevant(text) or not recent(published) or not cat:continue
  out.append({"id":link,"title":title,"summary":re.sub(r"\s+"," ",re.sub(r"<[^>]*>"," ",description)).strip()[:320],"publishedAt":published,"category":cat,"topic":topic(text),"source":source,"channelName":source,"sourceType":"Official" if official else "Community","sourceUrl":link,"verificationStatus":"Officiële bron" if official else "Community • niet geverifieerd","gameMode":mode(text)})
 return out
def video_search(key):
 queries=[
  ("Glitches","GTA VI story mode glitch after patch rare vehicle spawn hidden car secret"),
  ("Glitches","GTA 6 story mode money glitch solo repeatable exploit"),
  ("Rare Vehicles","GTA VI rare car location hidden vehicle spawn new vehicle"),
  ("Rare Items","GTA VI rare weapon collectible hidden item location"),
  ("Cheats","GTA VI cheat codes secrets easter eggs hidden locations"),
  ("Patches","GTA VI title update patch notes hotfix"),
 ]
 result=[];seen=set()
 for cat,q in queries:
  params=urllib.parse.urlencode({"part":"snippet","q":q,"type":"video","order":"date","maxResults":25,"videoEmbeddable":"true","safeSearch":"strict","publishedAfter":(datetime.now(timezone.utc)-timedelta(days=MAX_AGE)).strftime("%Y-%m-%dT%H:%M:%SZ"),"key":key})
  try:payload=json.loads(fetch("https://www.googleapis.com/youtube/v3/search?"+params,"application/json"))
  except Exception as exc:
   print("YouTube search unavailable: "+str(exc),file=sys.stderr);continue
  for row in payload.get("items",[]):
   vid=(row.get("id") or {}).get("videoId");snippet=row.get("snippet") or {};title=html.unescape(snippet.get("title","")).strip();desc=html.unescape(snippet.get("description","")).strip();text=title+" "+desc;actual=category(text)
   if not vid or vid in seen or not relevant(text) or not actual or "GTA Online" in actual:continue
   if cat=="Rare Vehicles" and actual!="Rare Vehicles":continue
   if cat=="Rare Items" and actual!="Rare Items":continue
   if cat=="Cheats" and actual!="Cheats":continue
   if cat=="Patches" and actual!="Patches":continue
   published=iso(snippet.get("publishedAt"))
   if not recent(published):continue
   seen.add(vid);channel=html.unescape(snippet.get("channelTitle","")).strip();url="https://www.youtube.com/watch?v="+vid
   result.append({"id":url,"title":title,"summary":re.sub(r"\s+"," ",desc)[:260],"publishedAt":published,"category":actual,"gameMode":mode(text),"topic":topic(text),"source":"YouTube community","channelName":channel,"sourceType":"Community","sourceUrl":url,"videoId":vid,"verificationStatus":"Community • niet geverifieerd","status":"Niet onafhankelijk getest"})
 return result
def load(name):
 try:
  data=json.loads((DATA/name).read_text(encoding="utf-8"));return data.get("items",[]) if isinstance(data,dict) and isinstance(data.get("items"),list) else []
 except Exception:return []
def merge(existing,incoming,limit):
 items={}
 for item in existing+incoming:
  key=str(item.get("videoId") or item.get("id") or item.get("sourceUrl") or "").strip()
  if not key:continue
  if key not in items:items[key]=dict(item)
  else:
   for k,v in item.items():
    if v not in (None,""):items[key][k]=v
 result=[x for x in items.values() if x.get("publishedAt") and recent(x["publishedAt"])]
 result.sort(key=lambda x:x["publishedAt"],reverse=True)
 return result[:limit]
def write(name,items):
 path=DATA/name;payload={"updatedAt":datetime.now(timezone.utc).isoformat(),"items":items}
 tmp=path.with_suffix(".tmp");tmp.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");tmp.replace(path)
def main():
 key=os.getenv("YOUTUBE_API_KEY","").strip();videos=[];news=[]
 for feed in FEEDS:
  try:
   records=parse_feed(fetch(feed["url"],"application/atom+xml,application/xml"),feed["source"],feed["official"])
   (news if feed["official"] else videos).extend(records)
  except Exception as exc:print("YouTube channel feed unavailable: "+str(exc),file=sys.stderr)
 google_news="https://news.google.com/rss/search?"+urllib.parse.urlencode({"q":"GTA VI Rockstar when:30d","hl":"en-US","gl":"US","ceid":"US:en"})
 try:news.extend(parse_feed(fetch(google_news,"application/rss+xml,application/xml"),"Google News search",False))
 except Exception as exc:print("News RSS unavailable: "+str(exc),file=sys.stderr)
 if key:videos.extend(video_search(key))
 else:print("YOUTUBE_API_KEY not configured; channel feeds still refresh clips.",file=sys.stderr)
 new_videos=merge(load("socialboost_videos.json"),videos,MAX_ITEMS)
 new_news=merge(load("socialboost_news.json"),news,MAX_ITEMS)
 for name,items in (("socialboost_videos.json",new_videos),("socialboost_news.json",new_news)):
  path=DATA/name;tmp=path.with_suffix(".tmp");tmp.write_text(json.dumps({"updatedAt":datetime.now(timezone.utc).isoformat(),"items":items},ensure_ascii=False,indent=2)+"\n",encoding="utf-8");tmp.replace(path)
 print(f"SocialBoost content refresh completed: {len(new_news)} news and {len(new_videos)} videos.")
if __name__=="__main__":main()

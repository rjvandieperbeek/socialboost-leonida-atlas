#!/usr/bin/env python3
"""Validate SocialBoost GTA VI content feeds."""
import json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
VIDEO=re.compile(r"^[A-Za-z0-9_-]{11}$")
def ensure(ok,message):
 if not ok:raise SystemExit("FAIL: "+message)
def load(name):
 data=json.loads((ROOT/"content"/name).read_text(encoding="utf-8"))
 ensure(isinstance(data,dict),"feed root must be object")
 ensure(isinstance(data.get("items"),list),"feed items must be array")
 ensure(isinstance(data.get("updatedAt"),str),"updatedAt is required")
 return data["items"]
news=load("socialboost_news.json");videos=load("socialboost_videos.json");seen=set()
for item in news+videos:
 ensure(bool(str(item.get("title","")).strip()),"title missing")
 ensure(str(item.get("sourceUrl","")).startswith("https://"),"sourceUrl must use HTTPS")
 ensure(item.get("sourceType") in ("Official","Community"),"sourceType must be explicit")
 key=str(item.get("videoId") or item.get("id") or item.get("sourceUrl"))
 ensure(key not in seen,"duplicate content item: "+key);seen.add(key)
 if item.get("videoId"):ensure(bool(VIDEO.fullmatch(item["videoId"])),"invalid YouTube video ID")
 if item.get("sourceType")=="Community":ensure("niet geverifieerd" in item.get("verificationStatus","").lower(),"community item must be labelled unverified")
ensure(bool(news),"news feed must not be empty")
ensure(bool(videos),"video feed must not be empty")
print(f"SocialBoost content validation passed: {len(news)} news, {len(videos)} videos.")

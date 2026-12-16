#!/usr/bin/env python3
"""Validate the SocialBoost GTA VI feeds before they reach the site."""
import json, re
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
VIDEO = re.compile(r"^[A-Za-z0-9_-]{11}$")
PUBLISHERS = {
    "ign.com", "gamespot.com", "eurogamer.net", "videogameschronicle.com",
    "pcgamer.com", "polygon.com", "kotaku.com", "gamesradar.com",
}
CATEGORIES = {"GTA VI News", "Patches", "Glitches", "Rare Vehicles", "Rare Items", "Cheats", "Discoveries"}

def ensure(ok, message):
    if not ok:
        raise SystemExit("FAIL: " + message)

def load(name):
    data = json.loads((ROOT / "content" / name).read_text(encoding="utf-8"))
    ensure(isinstance(data, dict), name + ": feed root must be object")
    ensure(isinstance(data.get("items"), list), name + ": items must be array")
    ensure(isinstance(data.get("updatedAt"), str), name + ": updatedAt is required")
    return data["items"]

news = load("socialboost_news.json")
videos = load("socialboost_videos.json")
seen = set()
for label, items in (("news", news), ("videos", videos)):
    for item in items:
        ensure(bool(str(item.get("title", "")).strip()), label + ": title missing")
        ensure(bool(str(item.get("summary", "")).strip()), label + ": summary missing")
        ensure(str(item.get("sourceUrl", "")).startswith("https://"), label + ": sourceUrl must use HTTPS")
        ensure(item.get("sourceType") in ("Official", "Publisher", "Community"), label + ": sourceType must be explicit")
        ensure(item.get("category") in CATEGORIES, label + ": category is not supported")
        key = str(item.get("videoId") or item.get("id") or item.get("sourceUrl"))
        ensure(key not in seen, "duplicate content item: " + key)
        seen.add(key)
        if item.get("sourceType") == "Community":
            ensure("niet geverifieerd" in item.get("verificationStatus", "").lower(), "community item must be labelled unverified")
        if item.get("sourceType") == "Publisher":
            host = (urlparse(item["sourceUrl"]).hostname or "").lower()
            ensure(any(host == domain or host.endswith("." + domain) for domain in PUBLISHERS), "publisher source is outside the allowlist: " + host)
for item in videos:
    ensure(bool(VIDEO.fullmatch(item.get("videoId", ""))), "video feed item must have a valid YouTube video ID")
ensure(bool(news), "news feed must not be empty")
ensure(bool(videos), "video feed must not be empty")
ensure(any(item.get("sourceType") == "Official" for item in news), "news feed must retain official Rockstar source material")
print("SocialBoost content validation passed: " + str(len(news)) + " news, " + str(len(videos)) + " videos.")

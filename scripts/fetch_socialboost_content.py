#!/usr/bin/env python3
"""Refresh the SocialBoost GTA VI newsroom and community video desk."""
from __future__ import annotations
import html, json, os, re, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "content"
DATA.mkdir(parents=True, exist_ok=True)
UA = "SocialBoostContentBot/2.0 (+https://socialboost.nl)"
MAX_AGE = int(os.getenv("CONTENT_MAX_AGE_DAYS", "45"))
MAX_ITEMS = int(os.getenv("CONTENT_MAX_ITEMS", "100"))
PUBLISHER_DOMAINS = {
    "ign.com", "gamespot.com", "eurogamer.net", "videogameschronicle.com",
    "pcgamer.com", "polygon.com", "kotaku.com", "gamesradar.com",
}
YOUTUBE_CHANNELS = [
    {"url": "https://www.youtube.com/feeds/videos.xml?channel_id=UC6VcWc1rAoWdBCM0JxrRQ3A", "source": "Rockstar Games YouTube", "type": "Official"},
    {"url": "https://www.youtube.com/feeds/videos.xml?channel_id=UCqheS9rd4_nojHk3H-FR2XQ", "source": "DPJ YouTube", "type": "Community"},
    {"url": "https://www.youtube.com/feeds/videos.xml?channel_id=UClBnxUXbfpnwZjchDz52B7Q", "source": "Caspahz YouTube", "type": "Community"},
    {"url": "https://www.youtube.com/feeds/videos.xml?channel_id=UCVN3n-YXSQtYu1x2mtZFWfg", "source": "LaazrGaming YouTube", "type": "Community"},
]
PUBLISHER_FEEDS = [
    {"url": "https://feeds.feedburner.com/ign/games-all", "source": "IGN", "domain": "ign.com"},
    {"url": "https://www.gamespot.com/feeds/news/", "source": "GameSpot", "domain": "gamespot.com"},
    {"url": "https://www.eurogamer.net/feed", "source": "Eurogamer", "domain": "eurogamer.net"},
    {"url": "https://www.videogameschronicle.com/feed/", "source": "Video Games Chronicle", "domain": "videogameschronicle.com"},
    {"url": "https://www.pcgamer.com/rss/", "source": "PC Gamer", "domain": "pcgamer.com"},
    {"url": "https://www.polygon.com/rss/index.xml", "source": "Polygon", "domain": "polygon.com"},
    {"url": "https://kotaku.com/rss", "source": "Kotaku", "domain": "kotaku.com"},
    {"url": "https://www.gamesradar.com/rss/", "source": "GamesRadar+", "domain": "gamesradar.com"},
]
VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def fetch(url: str, accept: str = "*/*") -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=22) as response:
        return response.read(3_000_000)


def iso(value: str) -> str:
    if not value:
        return ""
    try:
        date = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        if date.tzinfo is None:
            date = date.replace(tzinfo=timezone.utc)
        return date.astimezone(timezone.utc).isoformat()
    except ValueError:
        try:
            return parsedate_to_datetime(value).astimezone(timezone.utc).isoformat()
        except Exception:
            return ""


def recent(value: str) -> bool:
    try:
        date = datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
        age = (datetime.now(timezone.utc) - date).total_seconds()
        return 0 <= age <= MAX_AGE * 86400
    except Exception:
        return False


def relevant(text: str) -> bool:
    value = text.casefold()
    if re.search(r"\bgta\s*5\b|\bgta\s*v\b|grand theft auto v\b", value):
        return False
    return any(term in value for term in ("gta vi", "gta 6", "grand theft auto vi", "grand theft auto 6"))


def category(text: str, fallback: str | None = None) -> str | None:
    value = text.casefold()
    if any(term in value for term in ("patch notes", "title update", "hotfix", "game update")):
        return "Patches"
    if any(term in value for term in ("money glitch", "infinite money", "cash glitch", "money method", "dupe glitch", "god mode glitch")):
        return "Glitches"
    if any(term in value for term in ("rare car", "rare vehicle", "hidden car", "vehicle spawn", "new car", "fastest car", "secret car")):
        return "Rare Vehicles"
    if any(term in value for term in ("rare item", "rare weapon", "rare gun", "hidden item", "collectible", "secret weapon", "nike gun")):
        return "Rare Items"
    if any(term in value for term in ("cheat", "cheats", "unlock code")):
        return "Cheats"
    if any(term in value for term in ("glitch", "exploit", "bug")) and "no glitches" not in value:
        return "Glitches"
    if any(term in value for term in ("easter egg", "hidden location", "secret location", "hidden loot", "walkthrough")):
        return "Discoveries"
    if any(term in value for term in ("grand theft auto vi", "gta vi", "gta 6")):
        return fallback or "GTA VI News"
    return None


def topic(text: str) -> str:
    value = text.casefold()
    if any(term in value for term in ("money", "cash", "payout", "earn", "profit", "dupe")):
        return "Money & payouts"
    if any(term in value for term in ("rare car", "rare vehicle", "vehicle spawn", "hidden car")):
        return "Rare vehicles"
    if any(term in value for term in ("rare item", "rare weapon", "rare gun", "hidden item", "collectible")):
        return "Rare items"
    if any(term in value for term in ("cheat code", "cheat codes", "easter egg")):
        return "Cheats & secrets"
    return "Discovery"


def game_mode(text: str) -> str:
    value = text.casefold()
    if re.search(r"\bgta\s*online\b|\bgtao\b|online mode", value):
        return "GTA Online"
    if any(term in value for term in ("story mode", "single-player", "single player", "story campaign")):
        return "Story Mode"
    return "Niet bevestigd"


def video_id(value: str) -> str:
    try:
        parsed = urllib.parse.urlparse(value or "")
        if parsed.netloc.lower().endswith("youtu.be"):
            candidate = parsed.path.strip("/").split("/")[0]
        elif parsed.path.startswith("/shorts/") or parsed.path.startswith("/embed/") or parsed.path.startswith("/live/"):
            candidate = parsed.path.strip("/").split("/")[1]
        else:
            candidate = urllib.parse.parse_qs(parsed.query).get("v", [""])[0]
        return candidate if VIDEO_ID.fullmatch(candidate or "") else ""
    except Exception:
        return ""


def clean_summary(value: str, source_type: str) -> str:
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", html.unescape(value or ""))).strip()
    if text:
        return text[:360]
    if source_type == "Community":
        return "Geen beschrijving toegevoegd. Bekijk de oorspronkelijke video; deze tip is nog niet onafhankelijk getest."
    return "Open de oorspronkelijke publicatie voor de volledige berichtgeving."


def parse_feed(raw: bytes, source: str, source_type: str) -> list[dict]:
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return []
    output = []
    for entry in root.iter():
        if entry.tag.rsplit("}", 1)[-1] not in ("item", "entry"):
            continue

        def value(name: str) -> str:
            for child in list(entry):
                if child.tag.rsplit("}", 1)[-1] == name:
                    text = "".join(child.itertext()).strip()
                    if text:
                        return text
            return ""

        title = html.unescape(value("title")).strip()
        link = ""
        for child in list(entry):
            if child.tag.rsplit("}", 1)[-1] == "link":
                link = (child.attrib.get("href") or "".join(child.itertext())).strip()
                if link:
                    break
        link = link or value("guid") or value("id")
        description = value("description") or value("summary") or value("content")
        published = iso(value("pubDate") or value("published") or value("updated"))
        text = title + " " + re.sub(r"<[^>]*>", " ", html.unescape(description))
        fallback = "GTA VI News" if source_type == "Official" else None
        cat = category(text, fallback)
        if not link or not relevant(title) or not recent(published) or not cat:
            continue
        vid = value("videoId") or video_id(link)
        output.append({
            "id": link,
            "title": title,
            "summary": clean_summary(description, source_type),
            "publishedAt": published,
            "category": cat,
            "topic": topic(text),
            "source": source,
            "channelName": source,
            "sourceType": source_type,
            "sourceUrl": link,
            "verificationStatus": {
                "Official": "Officiële bron",
                "Publisher": "Redactionele berichtgeving · externe uitgever",
                "Community": "Community · niet geverifieerd",
            }[source_type],
            "gameMode": game_mode(text),
            **({"videoId": vid} if vid else {}),
        })
    return output


def video_search(key: str) -> list[dict]:
    queries = [
        ("Glitches", "GTA VI story mode glitch after patch rare vehicle spawn hidden car secret"),
        ("Glitches", "GTA 6 story mode money glitch solo repeatable exploit"),
        ("Rare Vehicles", "GTA VI rare car location hidden vehicle spawn new vehicle"),
        ("Rare Items", "GTA VI rare weapon rare gun hidden item location collectible"),
        ("Cheats", "GTA VI cheat codes secrets easter eggs hidden locations"),
        ("Patches", "GTA VI title update patch notes hotfix"),
    ]
    results, seen = [], set()
    for requested_category, query in queries:
        params = urllib.parse.urlencode({
            "part": "snippet", "q": query, "type": "video", "order": "date",
            "maxResults": 25, "videoEmbeddable": "true", "safeSearch": "strict",
            "publishedAfter": (datetime.now(timezone.utc) - timedelta(days=MAX_AGE)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "key": key,
        })
        try:
            payload = json.loads(fetch("https://www.googleapis.com/youtube/v3/search?" + params, "application/json"))
        except Exception as exc:
            print("YouTube search unavailable: " + str(exc), file=sys.stderr)
            continue
        for row in payload.get("items", []):
            vid = (row.get("id") or {}).get("videoId")
            snippet = row.get("snippet") or {}
            title = html.unescape(snippet.get("title", "")).strip()
            description = html.unescape(snippet.get("description", "")).strip()
            text = title + " " + description
            actual = category(text)
            if not vid or vid in seen or not relevant(text) or not actual:
                continue
            if requested_category != "Glitches" and actual != requested_category:
                continue
            published = iso(snippet.get("publishedAt"))
            if not recent(published):
                continue
            seen.add(vid)
            channel = html.unescape(snippet.get("channelTitle", "")).strip()
            url = "https://www.youtube.com/watch?v=" + vid
            results.append({
                "id": url, "title": title, "summary": clean_summary(description, "Community"),
                "publishedAt": published, "category": actual, "gameMode": game_mode(text),
                "topic": topic(text), "source": "YouTube community", "channelName": channel,
                "sourceType": "Community", "sourceUrl": url, "videoId": vid,
                "verificationStatus": "Community · niet geverifieerd",
                "status": "Niet onafhankelijk getest",
            })
    return results


def load(name: str) -> list[dict]:
    try:
        data = json.loads((DATA / name).read_text(encoding="utf-8"))
        return data.get("items", []) if isinstance(data, dict) and isinstance(data.get("items"), list) else []
    except Exception:
        return []


def normalize(item: dict) -> dict:
    item = dict(item)
    item["videoId"] = item.get("videoId") or video_id(item.get("sourceUrl") or item.get("id") or "")
    item["summary"] = clean_summary(item.get("summary", ""), item.get("sourceType", "Community"))
    item["gameMode"] = game_mode(item.get("title", "") + " " + item["summary"])
    detected = category(item.get("title", "") + " " + item["summary"])
    if detected:
        item["category"] = detected
    return item


def merge(existing: list[dict], incoming: list[dict], limit: int) -> list[dict]:
    items = {}
    for raw in existing + incoming:
        item = normalize(raw)
        key = str(item.get("videoId") or item.get("id") or item.get("sourceUrl") or "").strip()
        if not key:
            continue
        if key not in items:
            items[key] = item
        else:
            for field, value in item.items():
                if value not in (None, ""):
                    items[key][field] = value
    result = [item for item in items.values() if item.get("publishedAt") and recent(item["publishedAt"])]
    result.sort(key=lambda item: item["publishedAt"], reverse=True)
    return result[:limit]


def write(name: str, items: list[dict]) -> None:
    payload = {"updatedAt": datetime.now(timezone.utc).isoformat(), "items": items}
    path = DATA / name
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def main() -> None:
    key = os.getenv("YOUTUBE_API_KEY", "").strip()
    videos, news = [], []
    for feed in YOUTUBE_CHANNELS:
        try:
            records = parse_feed(fetch(feed["url"], "application/atom+xml,application/xml"), feed["source"], feed["type"])
            (news if feed["type"] == "Official" else videos).extend(records)
        except Exception as exc:
            print("YouTube channel feed unavailable (" + feed["source"] + "): " + str(exc), file=sys.stderr)

    for feed in PUBLISHER_FEEDS:
        try:
            news.extend(parse_feed(fetch(feed["url"], "application/rss+xml,application/atom+xml,application/xml"), feed["source"], "Publisher"))
        except Exception as exc:
            print("Publisher feed unavailable (" + feed["source"] + "): " + str(exc), file=sys.stderr)

    if key:
        videos.extend(video_search(key))
    else:
        print("YOUTUBE_API_KEY not configured; subscribed YouTube channel feeds still refresh clips.", file=sys.stderr)

    new_videos = merge(load("socialboost_videos.json"), videos, MAX_ITEMS)
    existing_news = [item for item in load("socialboost_news.json") if item.get("source") != "Google News search"]
    new_news = merge(existing_news, news, MAX_ITEMS)
    write("socialboost_videos.json", new_videos)
    write("socialboost_news.json", new_news)
    print("SocialBoost content refresh completed: " + str(len(new_news)) + " news and " + str(len(new_videos)) + " videos.")


if __name__ == "__main__":
    main()

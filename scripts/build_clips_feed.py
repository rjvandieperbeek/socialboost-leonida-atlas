#!/usr/bin/env python3
"""Build the moderated SocialBoost clip feed (/scripts/socialboost-clips.json).

Runs every day inside the staging sync workflow. Inputs are the daily GTA VI feeds; output only holds clips that
pass explicit rules, so the page never shows an unreviewed free-for-all:
  * valid 11-character YouTube id, title present, mapped to one of the page categories
  * not on the owner's block lists (data/clips-moderation.json), no scam/download wording in the title
  * newest first, de-duplicated, limited to maxItems and maxAgeDays
Every clip keeps its maker, its origin label and a link to the original video. Nothing is requested from YouTube
by this script and no media is copied.
usage: build_clips_feed.py --out FILE --moderation FILE INPUT.json [INPUT.json ...]
"""
import argparse, datetime, json, pathlib, re, sys

CATEGORY_MAP = {
    'glitches': 'Glitches', 'glitch': 'Glitches', 'secrets': 'Secrets', 'easter eggs': 'Easter Eggs',
    'hidden locations': 'Hidden Locations', 'funny moments': 'Funny Moments', 'gameplay': 'Gameplay',
    'discoveries': 'Discoveries', 'rare vehicles': 'Discoveries', 'rare items': 'Discoveries',
    'cheats': 'Tips & Tricks', 'patches': 'Tips & Tricks', 'tips & tricks': 'Tips & Tricks', 'online': 'Gameplay',
}
VIDEO_ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
SCAM = re.compile(r'\b(download|apk|generator|crack(ed)?|keygen|torrent|giveaway|mod menu|link in (the )?description|free (v-?bucks|robux|money generator))\b', re.I)


def parse_date(value):
    try:
        return datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    except ValueError:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('inputs', nargs='+')
    ap.add_argument('--out', required=True)
    ap.add_argument('--moderation', required=True)
    a = ap.parse_args()
    mod = json.loads(pathlib.Path(a.moderation).read_text(encoding='utf-8'))
    blocked_ids = set(mod.get('blockedVideoIds', []))
    blocked_channels = {c.lower() for c in mod.get('blockedChannels', [])}
    allowed_channels = {c.lower() for c in mod.get('allowedChannels', [])}
    pinned = list(mod.get('pinned', []))
    now = datetime.datetime.now(datetime.timezone.utc)
    cutoff = now - datetime.timedelta(days=int(mod.get('maxAgeDays', 120)))
    seen, items, stats = set(), [], {'input': 0, 'blocked': 0, 'invalid': 0, 'old': 0, 'scam': 0, 'unmapped': 0}
    for path in a.inputs:
        p = pathlib.Path(path)
        if not p.exists():
            print('skip missing input', path, file=sys.stderr)
            continue
        data = json.loads(p.read_text(encoding='utf-8'))
        for it in (data.get('items') if isinstance(data, dict) else data) or []:
            stats['input'] += 1
            vid = str(it.get('videoId') or '')
            title = str(it.get('title') or '').strip()
            channel = str(it.get('channelName') or it.get('channel') or '').replace(' YouTube', '').strip()
            if not VIDEO_ID.match(vid) or not title or vid in seen:
                stats['invalid'] += 1
                continue
            if vid in blocked_ids or channel.lower() in blocked_channels:
                stats['blocked'] += 1
                continue
            if SCAM.search(title) and channel.lower() not in allowed_channels:
                stats['scam'] += 1
                continue
            category = CATEGORY_MAP.get(str(it.get('category') or '').lower())
            if not category:
                stats['unmapped'] += 1
                continue
            published = parse_date(it.get('publishedAt'))
            if published and published.tzinfo and published < cutoff and vid not in pinned:
                stats['old'] += 1
                continue
            seen.add(vid)
            summary = str(it.get('summary') or '').strip()
            items.append({
                'videoId': vid, 'title': title, 'channel': channel or 'Onbekende maker', 'publishedAt': it.get('publishedAt') or '',
                'category': category, 'status': 'approved', 'origin': str(it.get('sourceType') or 'Community'),
                'verification': str(it.get('verificationStatus') or 'Community, niet geverifieerd'),
                'description': summary if summary and not summary.startswith('Geen beschrijving') else '',
            })
    items.sort(key=lambda x: str(x['publishedAt']), reverse=True)
    items.sort(key=lambda x: 0 if x['videoId'] in pinned else 1)
    items = items[: int(mod.get('maxItems', 80))]
    out = pathlib.Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({'updatedAt': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'count': len(items), 'items': items}, ensure_ascii=False, indent=1), encoding='utf-8')
    print('clips feed:', len(items), 'items', json.dumps(stats))
    if not items:
        print('::warning::clips feed is empty', file=sys.stderr)


if __name__ == '__main__':
    main()

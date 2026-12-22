#!/usr/bin/env python3
"""Faceless video generator for TikTok and YouTube Shorts (1080x1920, 20-25 s).

Reads the SocialBoost feeds, picks one item that has no video yet, and renders our own
cards and text. It never downloads or reuses footage, thumbnails or art from others.
"""
import argparse
import datetime as dt
import json
import math
import os
import random
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ASSETS = HERE / "assets"
W, H, FPS = 1080, 1920, 30
MIN_SECONDS, MAX_SECONDS = 20.0, 25.0
MAX_AGE_DAYS = 14
# Safe area for TikTok and Shorts: right-hand buttons and the bottom caption block stay empty.
LEFT, RIGHT, TOP, BOTTOM = 70, 900, 190, 1420
ORANGE, ORANGE2, TEAL, GOLD, PINK = (255, 138, 31), (255, 90, 31), (30, 227, 211), (255, 196, 61), (255, 79, 163)
WHITE, MUTED = (255, 255, 255), (185, 198, 226)
FORMATS = ("news", "glitch", "hub")


# ---------- feeds and state ----------

def load_items(path):
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        print(f"Feed not found: {path}")
        return []
    return data.get("items", []) if isinstance(data, dict) else data


def item_key(item):
    """Stable id, so the same video is recognised whichever form its id has."""
    if item.get("videoId"):
        return "yt:" + item["videoId"]
    raw = str(item.get("id") or item.get("sourceUrl") or item.get("title") or "")
    match = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{11})", raw)
    if match:
        return "yt:" + match.group(1)
    return raw.split("?")[0].rstrip("/").lower()


def is_gta(item):
    text = " ".join(str(item.get(k, "")) for k in ("title", "summary", "sourceUrl")).lower()
    return bool(re.search(r"\bgta\b|gta[- ]?(6|vi)\b|grand theft auto|leonida", text))


def parse_date(item):
    try:
        value = dt.datetime.fromisoformat(str(item.get("publishedAt", "")).replace("Z", "+00:00"))
    except ValueError:
        return None
    return value if value.tzinfo else value.replace(tzinfo=dt.timezone.utc)


def clean_title(title, limit=90):
    """Plain headline: no emoji, no *NEW* shouting, not longer than `limit`."""
    text = unicodedata.normalize("NFC", str(title))
    text = "".join(c for c in text if ord(c) < 0x2500 and unicodedata.category(c)[0] != "C")
    text = re.sub(r"[*_#|]+", " ", text)
    text = re.sub(r"\((?:working|100% working|after patch)[^)]*\)", " ", text, flags=re.I)
    text = re.sub(r"\s+", " ", text).strip(" -–!")
    words = [w.capitalize() if len(w) > 3 and w.isalpha() and w.isupper() else w for w in text.split()]
    text = " ".join(words)
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0].rstrip(" ,:;-") + "…"
    return text


def classify(item):
    """Badge and pool. Only claim what the item itself says."""
    title = str(item.get("title", "")).lower()
    category = str(item.get("category", "")).lower()
    if "glitch" in category or re.search(r"glitch|exploit", title):
        return "GLITCH", "glitch"
    if "online" in str(item.get("gameMode", "")).lower():
        return "GTA ONLINE", "news"
    if re.search(r"\bpatch|\bupdate|hotfix|title update", title):
        return "PATCH", "news"
    if str(item.get("sourceType", "")).lower() == "community":
        return "TIP", "glitch"
    return "NIEUWS", "news"


def candidates(news, clips, used, now):
    seen, result = set(), []
    for item in list(news) + list(clips):
        key, date = item_key(item), parse_date(item)
        if not key or key in used or key in seen or not is_gta(item) or not date:
            continue
        if now - date > dt.timedelta(days=MAX_AGE_DAYS) or len(clean_title(item.get("title", ""))) < 12:
            continue
        seen.add(key)
        badge, pool = classify(item)
        result.append({"key": key, "item": item, "badge": badge, "pool": pool, "date": date})
    return sorted(result, key=lambda c: c["date"], reverse=True)


def pick(found, count):
    wanted = FORMATS[count % len(FORMATS)]
    if not found:
        return None, None
    if wanted == "hub":
        return "hub", None  # the hub video does not use up a news item
    matching = [c for c in found if c["pool"] == wanted]
    choice = (matching or found)[0]
    return choice["pool"], choice


# ---------- script ----------

LANGS = ("nl", "en")
TEXT = {
    "nl": {
        "badge": {"GLITCH": "GLITCH", "TIP": "TIP", "PATCH": "PATCH", "GTA ONLINE": "GTA ONLINE", "NIEUWS": "NIEUWS", "XP & HUB": "XP & HUB"},
        "hook": {"GLITCH": "GTA 6 glitch gemeld", "TIP": "Tip uit de GTA 6 community", "PATCH": "GTA 6 patchnieuws",
                 "GTA ONLINE": "Nieuws over GTA Online", "NIEUWS": "Nieuw GTA 6 nieuws"},
        "hub_hook": "Hoe ver ben jij in Leonida?",
        "hub_headline": "Houd je eigen GTA 6 voortgang bij",
        "hub_points": ["Ontdekking +10 XP, gidsstap +5 XP, trofee +20 XP",
                       "Level 35 = Elite. SocialBoost-XP, geen Rockstar-beloning"],
        "hub_lines": ["Waar ben jij al geweest?", "Houd je ontdekkingen en gidsstappen bij in Mijn Leonida.",
                      "Je verdient SocialBoost-XP en klimt in level.", "Geen beloning in het spel en niet van Rockstar.",
                      "Maak gratis een account op socialboost.nl/players"],
        "hub_source": "SocialBoost · onofficieel fanproject",
        "unknown": "onbekende bron",
        "community_points": ["Gemeld door {source}, niet door ons getest", "Na een patch kan het resultaat anders zijn"],
        "community_lines": ["{hook}", "Gedeeld door {source}", "Niet door ons getest. Na een patch kan het anders werken.",
                            "Zelf geprobeerd? Zet het in Mijn Leonida.", "Gratis op socialboost.nl/players"],
        "news_points": ["Bron: {source}", "Lees het hele verhaal bij de bron"],
        "news_lines": ["{hook}", "{source} schrijft erover", "Check de details bij de bron zelf.",
                       "Houd je voortgang bij in Mijn Leonida.", "Gratis op socialboost.nl/players"],
        "source": "Bron: {source}", "unverified": " · niet geverifieerd",
        "cta": "Jouw XP-voortgang op",
    },
    "en": {
        "badge": {"GLITCH": "GLITCH", "TIP": "TIP", "PATCH": "PATCH", "GTA ONLINE": "GTA ONLINE", "NIEUWS": "NEWS", "XP & HUB": "XP & HUB"},
        "hook": {"GLITCH": "GTA 6 glitch reported", "TIP": "GTA 6 community tip", "PATCH": "GTA 6 patch news",
                 "GTA ONLINE": "GTA Online news", "NIEUWS": "Fresh GTA 6 news"},
        "hub_hook": "How far are you in Leonida?",
        "hub_headline": "Track your own GTA 6 progress",
        "hub_points": ["Discovery +10 XP, guide step +5 XP, trophy +20 XP",
                       "Level 35 = Elite. SocialBoost XP, not a Rockstar reward"],
        "hub_lines": ["Where have you been so far?", "Log your discoveries and guide steps in My Leonida.",
                      "Earn SocialBoost XP and level up.", "Not an in-game reward and not from Rockstar.",
                      "Create a free account at socialboost.nl/players"],
        "hub_source": "SocialBoost · unofficial fan project",
        "unknown": "unknown source",
        "community_points": ["Reported by {source}, not tested by us", "A patch may change the result"],
        "community_lines": ["{hook}", "Shared by {source}", "We have not tested it. A patch may change it.",
                            "Tried it? Add it to My Leonida.", "Free at socialboost.nl/players"],
        "news_points": ["Source: {source}", "Read the full story at the source"],
        "news_lines": ["{hook}", "{source} reports it", "Check the details at the source.",
                       "Track your progress in My Leonida.", "Free at socialboost.nl/players"],
        "source": "Source: {source}", "unverified": " · unverified",
        "cta": "Track your XP at",
    },
}


def build_story(fmt, choice, lang):
    words = TEXT[lang]
    if fmt == "hub":
        kind, accent = "XP & HUB", TEAL
        hook, headline = words["hub_hook"], words["hub_headline"]
        points, lines, source, item = words["hub_points"], words["hub_lines"], words["hub_source"], None
    else:
        item, kind = choice["item"], choice["badge"]
        name = clean_title(item.get("channelName") or item.get("source") or words["unknown"], 40)
        community = str(item.get("sourceType", "")).lower() == "community"
        hook, headline = words["hook"][kind], clean_title(item.get("title", ""))
        group = "community" if community else "news"
        points = [p.format(source=name) for p in words[group + "_points"]]
        lines = [l.format(source=name, hook=hook) for l in words[group + "_lines"]]
        source = words["source"].format(source=name) + (words["unverified"] if community else "")
        accent = {"GLITCH": PINK, "TIP": PINK, "PATCH": GOLD, "GTA ONLINE": TEAL, "NIEUWS": ORANGE}[kind]
    return {"lang": lang, "kind": kind, "badge": words["badge"][kind], "accent": accent, "hook": hook,
            "headline": headline, "points": points, "lines": lines, "source": source, "cta": words["cta"], "item": item}


# ---------- timing ----------

def make_cues(lines):
    """On-screen text only, no voice: each line stays long enough to read."""
    lengths = [max(2.4, len(line.split()) * 0.45) for line in lines]
    total = min(MAX_SECONDS, max(MIN_SECONDS, sum(lengths) + 0.8))
    factor = (total - 0.8) / sum(lengths)
    cues, start = [], 0.0
    for line, length in zip(lines, lengths):
        cues.append((start, start + length * factor, line))
        start += length * factor
    cues[-1] = (cues[-1][0], total, cues[-1][2])
    return cues, total


# ---------- drawing ----------

def font(size, weight=800, italic=False):
    face = ImageFont.truetype(str(ASSETS / ("Montserrat-Italic.ttf" if italic else "Montserrat.ttf")), size)
    face.set_variation_by_axes([weight])
    return face


def wrap(draw, text, face, width):
    lines, current = [], ""
    for word in text.split():
        trial = (current + " " + word).strip()
        if draw.textlength(trial, font=face) <= width or not current:
            current = trial
        else:
            lines.append(current)
            current = word
    return lines + ([current] if current else [])


def fit(draw, text, width, max_lines, size, minimum, weight=800, italic=False):
    while True:
        face = font(size, weight, italic)
        lines = wrap(draw, text, face, width)
        if (len(lines) <= max_lines and all(draw.textlength(l, font=face) <= width for l in lines)) or size <= minimum:
            return face, lines[:max_lines]
        size -= 3


def background(accent, seed):
    """Our own night scene: gradient, sun, skyline, palms-free neon grid."""
    rnd = random.Random(seed)
    width, height = W + 80, H + 80
    base = Image.new("RGB", (1, height))
    stops = [(0, (7, 11, 26)), (0.45, (24, 16, 56)), (0.68, (72, 24, 78)), (0.74, (20, 14, 40)), (1, (5, 8, 18))]
    for y in range(height):
        t = y / height
        for (a, ca), (b, cb) in zip(stops, stops[1:]):
            if a <= t <= b:
                k = (t - a) / (b - a)
                base.putpixel((0, y), tuple(int(ca[i] + (cb[i] - ca[i]) * k) for i in range(3)))
    image = base.resize((width, height)).convert("RGBA")
    glow = Image.new("RGBA", image.size, (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse((width // 2 - 260, 1100, width // 2 + 260, 1620), fill=(*ORANGE2, 120))
    g.ellipse((-260, 60, 420, 640), fill=(*accent, 55))
    image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(120)))
    d = ImageDraw.Draw(image)
    for _ in range(90):
        x, y, r = rnd.randrange(width), rnd.randrange(700), rnd.choice((1, 1, 2))
        d.ellipse((x, y, x + r, y + r), fill=(255, 255, 255, rnd.randrange(50, 150)))
    horizon, x = 1480, 0
    while x < width:
        bw, bh = rnd.randrange(60, 130), rnd.randrange(70, 250)
        d.rectangle((x, horizon - bh, x + bw, horizon), fill=(9, 10, 28, 255))
        for wy in range(horizon - bh + 16, horizon - 12, 26):
            for wx in range(x + 12, x + bw - 12, 24):
                if rnd.random() < 0.28:
                    d.rectangle((wx, wy, wx + 8, wy + 10), fill=(*rnd.choice((ORANGE, TEAL, PINK)), 170))
        x += bw + 6
    d.rectangle((0, horizon, width, height), fill=(6, 8, 20, 255))
    for i in range(1, 12):
        y = horizon + int((i / 11) ** 2 * (height - horizon))
        d.line((0, y, width, y), fill=(*PINK, 70), width=2)
    for i in range(-12, 13):
        d.line((width // 2 + i * 30, horizon, width // 2 + i * 190, height), fill=(*PINK, 60), width=2)
    return image


def card(draw, box, outline, fill=(10, 18, 40, 222), radius=30):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=(*outline, 190), width=3)


def layers(story):
    """Each block on its own transparent layer, with the second it fades in."""
    result = []

    def new_layer(delay):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        result.append((delay, layer))
        return layer, ImageDraw.Draw(layer)

    accent, width = story["accent"], RIGHT - LEFT
    layer, d = new_layer(0.0)
    logo = Image.open(ASSETS / "logo-palm.png").convert("RGBA")
    logo.thumbnail((96, 96))
    layer.alpha_composite(logo, (LEFT, TOP + 20))
    d.text((LEFT + 112, TOP + 28), "SOCIALBOOST", font=font(30, 800), fill=WHITE)
    d.text((LEFT + 112, TOP + 62), "LEONIDA", font=font(46, 900, True), fill=ORANGE)

    layer, d = new_layer(0.15)
    badge_font = font(34, 800)
    bw = int(d.textlength(story["badge"], font=badge_font)) + 56
    d.rounded_rectangle((LEFT, 340, LEFT + bw, 406), radius=33, fill=(*accent, 255))
    d.text((LEFT + 28, 373), story["badge"], font=badge_font, fill=(12, 8, 20), anchor="lm")
    face, lines = fit(d, story["hook"], width, 3, 92, 60, 900, True)
    y = 436
    for line in lines:
        d.text((LEFT, y), line, font=face, fill=WHITE, stroke_width=2, stroke_fill=(5, 8, 20))
        y += int(face.size * 1.08)

    layer, d = new_layer(1.2)
    face, lines = fit(d, story["headline"], width - 68, 4, 48, 34, 700)
    top = max(y + 16, 700)
    bottom = top + 40 + len(lines) * int(face.size * 1.28)
    card(d, (LEFT, top, RIGHT, bottom), accent)
    for i, line in enumerate(lines):
        d.text((LEFT + 34, top + 22 + i * int(face.size * 1.28)), line, font=face, fill=WHITE)

    y = bottom + 22
    for index, point in enumerate(story["points"]):
        layer, d = new_layer(3.0 + index * 2.2)
        face, lines = fit(d, point, width - 130, 2, 34, 28, 600)
        height = max(92, 34 + len(lines) * int(face.size * 1.3))
        card(d, (LEFT, y, RIGHT, y + height), TEAL, radius=24)
        d.ellipse((LEFT + 26, y + height // 2 - 24, LEFT + 74, y + height // 2 + 24), fill=(*ORANGE, 255))
        d.text((LEFT + 50, y + height // 2), str(index + 1), font=font(28, 900), fill=(18, 10, 4), anchor="mm")
        line_h = int(face.size * 1.3)
        start = y + (height - line_h * len(lines)) // 2
        for i, line in enumerate(lines):
            d.text((LEFT + 100, start + i * line_h), line, font=face, fill=WHITE)
        y += height + 16

    layer, d = new_layer(6.5)
    card(d, (LEFT, 1394, RIGHT, 1496), ORANGE, fill=(32, 16, 8, 232), radius=26)
    d.text(((LEFT + RIGHT) // 2, 1424), story["cta"], font=font(28, 600), fill=MUTED, anchor="mm")
    d.text(((LEFT + RIGHT) // 2, 1466), "socialboost.nl/players", font=font(44, 900), fill=ORANGE, anchor="mm")

    layer, d = new_layer(0.0)
    d.text((LEFT, 310), clean_title(story["source"], 70), font=font(24, 600), fill=MUTED)
    return result


def subtitle_layer(text):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    face, lines = fit(d, text, RIGHT - LEFT - 40, 2, 38, 26, 800)
    line_h = int(face.size * 1.28)
    height = line_h * len(lines) + 30
    top = 1380 - height
    widest = max(d.textlength(line, font=face) for line in lines)
    centre = (LEFT + RIGHT) // 2
    d.rounded_rectangle((centre - widest / 2 - 24, top, centre + widest / 2 + 24, top + height), radius=20, fill=(0, 0, 0, 215))
    for i, line in enumerate(lines):
        d.text((centre, top + 15 + i * line_h + line_h // 2), line, font=face, fill=GOLD, anchor="mm")
    return layer, top


def with_alpha(layer, alpha):
    if alpha >= 0.999:
        return layer
    faded = layer.copy()
    faded.putalpha(layer.getchannel("A").point(lambda v: int(v * alpha)))
    return faded


def render(story, cues, total, output):
    scene = background(story["accent"], story["headline"])
    blocks = [(delay, layer, layer.getbbox()) for delay, layer in layers(story)]
    subtitles = [(start, end, *subtitle_layer(text)) for start, end, text in cues]
    lowest_block = max(box[3] for delay, _, box in blocks if box and 0 < delay < 6.5)
    for _, _, _, top in subtitles:
        if top < lowest_block + 4:
            print(f"Layout note: subtitle top {top} is close to the cards ({lowest_block})")
    command = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
               "-r", str(FPS), "-i", "-"]
    # a silent track keeps both platforms happy; add music in the app if you like
    command += ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-c:a", "aac"]
    command += ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
                "-t", f"{total:.2f}", "-movflags", "+faststart", str(output)]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    frames = int(total * FPS)
    for n in range(frames):
        t = n / FPS
        dx = int(40 + 36 * math.sin(t / total * math.pi * 1.4))
        dy = int(70 * t / total)
        frame = scene.crop((dx, dy, dx + W, dy + H))
        for delay, layer, box in blocks:
            if box is None or t < delay:
                continue
            alpha = min(1.0, (t - delay) / 0.45) if delay else 1.0
            rise = int((1 - alpha) * 30)
            frame.alpha_composite(with_alpha(layer.crop(box), alpha), (box[0], box[1] + rise))
        for start, end, layer, _ in subtitles:
            if start <= t < end:
                box = layer.getbbox()
                frame.alpha_composite(layer.crop(box), (box[0], box[1]))
        d = ImageDraw.Draw(frame)
        d.rounded_rectangle((LEFT, 150, RIGHT, 162), radius=6, fill=(255, 255, 255, 255))
        d.rounded_rectangle((LEFT, 150, LEFT + max(12, int((RIGHT - LEFT) * (n + 1) / frames)), 162), radius=6, fill=ORANGE)
        process.stdin.write(frame.convert("RGB").tobytes())
    process.stdin.close()
    if process.wait() != 0:
        raise RuntimeError("ffmpeg failed")


# ---------- post texts ----------

POST = {
    "nl": {"follow": "Houd je GTA 6 voortgang bij op socialboost.nl/players", "desc": "BESCHRIJVING:",
           "title": "TITEL:", "link": "Bronartikel/video: ", "own": "Volg je eigen voortgang en XP: https://socialboost.nl/players",
           "more": "Meer over Leonida: https://socialboost.nl",
           "disclaimer": "Onofficieel fanproject, niet verbonden aan Rockstar Games. SocialBoost-XP is geen ingame beloning."},
    "en": {"follow": "Track your GTA 6 progress at socialboost.nl/players", "desc": "DESCRIPTION:",
           "title": "TITLE:", "link": "Source article/video: ", "own": "Track your own progress and XP: https://socialboost.nl/players",
           "more": "More about Leonida: https://socialboost.nl",
           "disclaimer": "Unofficial fan project, not affiliated with Rockstar Games. SocialBoost XP is not an in-game reward."},
}


def post_texts(story, folder):
    lang, words = story["lang"], POST[story["lang"]]
    source_url = (story["item"] or {}).get("sourceUrl", "")
    mode = {"GLITCH": "#gta6glitch", "TIP": "#gta6tips", "PATCH": "#gta6update", "GTA ONLINE": "#gtaonline",
            "NIEUWS": "#gta6news", "XP & HUB": "#gaming"}[story["kind"]]
    checklist = [
        "[ ] Video helemaal bekeken (tekst leesbaar)",
        "[ ] Bron geopend: klopt de kop nog en is het niet achterhaald?" if source_url else "[ ] XP-waarden op /players kloppen nog",
        "[ ] Geen claim over officiële Rockstar-XP of ingame beloningen",
    ]
    tiktok = "\n".join([
        f"{story['hook']}: {story['headline']}", words["follow"], "", f"#gta6 #leonida {mode} #socialboost", "",
        "--- Check vóór publicatie (niet meekopiëren) ---", *checklist,
        *([f"Bron: {source_url}"] if source_url else []),
    ])
    title = f"{story['hook']} | SocialBoost Leonida"
    if len(title) > 60:
        title = story["hook"][:60]
    shorts = "\n".join([
        words["title"], title, "", words["desc"], story["headline"], story["source"],
        *([words["link"] + source_url] if source_url else []), "",
        words["own"], words["more"], words["disclaimer"], "", f"#Shorts #GTA6 #Leonida {mode}",
    ])
    (folder / f"tiktok_post_{lang}.txt").write_text(tiktok + "\n", encoding="utf-8")
    (folder / f"youtube_shorts_post_{lang}.txt").write_text(shorts + "\n", encoding="utf-8")


# ---------- main ----------

def set_output(**values):
    target = os.environ.get("GITHUB_OUTPUT")
    if target:
        with open(target, "a", encoding="utf-8") as handle:
            for key, value in values.items():
                handle.write(f"{key}={value}\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--news", default="data/auto_news.json")
    parser.add_argument("--clips", default="data/auto_clips.json")
    parser.add_argument("--state", default="state.json")
    parser.add_argument("--out", default="out")
    parser.add_argument("--format", choices=FORMATS, help="force a format (test button)")
    args = parser.parse_args()

    state_path = Path(args.state)
    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {"used": {}, "count": 0}
    now = dt.datetime.now(dt.timezone.utc)
    news, clips = load_items(args.news), load_items(args.clips)
    if not news and not clips:
        print("Both feeds are empty or missing; this is an error, not 'nothing new'.")
        return 1
    found = candidates(news, clips, state["used"], now)
    fmt, choice = pick(found, state["count"])
    if args.format and found:
        matching = [c for c in found if c["pool"] == args.format]
        fmt, choice = (args.format, None) if args.format == "hub" else (
            (args.format, matching[0]) if matching else (fmt, choice))
    if not fmt:
        print("Nothing new to make a video about. Done.")
        set_output(made="false")
        return 0

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for lang in LANGS:  # one item, one video per language
        story = build_story(fmt, choice, lang)
        cues, total = make_cues(story["lines"])
        print(f"{lang}: {fmt} | {story['badge']} | {story['headline']}")
        render(story, cues, total, out / f"output_{lang}.mp4")
        post_texts(story, out)

    if choice:
        state["used"][choice["key"]] = now.date().isoformat()
    state["count"] += 1
    limit = (now - dt.timedelta(days=90)).date().isoformat()
    state["used"] = {k: v for k, v in state["used"].items() if v >= limit}
    state_path.parent.mkdir(parents=True, exist_ok=True)
    state_path.write_text(json.dumps(state, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    name = f"{now:%Y%m%d-%H%M}-{fmt}"
    set_output(made="true", name=name)
    print(f"Made NL and EN videos in {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

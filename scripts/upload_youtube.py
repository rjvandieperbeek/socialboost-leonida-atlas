#!/usr/bin/env python3
"""Upload one .mp4 to the SocialBoost YouTube channel (YouTube Data API v3).

Standard library only, so no third-party code runs next to the secrets.
Credentials come from environment variables and are never printed:
  YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
The default visibility is private. See docs/YOUTUBE-UPLOAD.md.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

SECRETS = ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN")
TOKEN_URL = "https://oauth2.googleapis.com/token"
CHANNEL_URL = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true"
UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status"
CHANNEL = "@Flanger69"
GAMING = "20"
ATTEMPTS = 5


class UploadError(Exception):
    """A problem with a message that is safe to show in a public log."""


class ApiError(UploadError):
    def __init__(self, status, reason, message):
        super().__init__(f"Google gaf HTTP {status} ({reason}): {message}")
        self.status, self.reason = status, reason


def api_error(error):
    """Keep only Google's short reason and message, never the raw response."""
    reason, message = "unknown", "geen details"
    try:
        body = json.loads(error.read().decode("utf-8"))
        detail = body.get("error")
        if isinstance(detail, dict):
            message = detail.get("message", message)
            reason = (detail.get("errors") or [{}])[0].get("reason", detail.get("status", reason))
        elif detail:
            reason, message = detail, body.get("error_description", message)
    except (ValueError, AttributeError):
        pass
    return ApiError(error.code, reason, re.sub(r"<[^>]+>", "", str(message))[:300])


def call(request, timeout=60):
    """Return (status, headers, body). 308 is a normal answer during a resumable upload."""
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.headers, response.read()
    except urllib.error.HTTPError as error:
        if error.code == 308:
            return 308, error.headers, b""
        raise api_error(error) from None


def token_hint(value):
    """Say which kind of value was pasted, never the value itself."""
    if value.startswith("4/"):
        return "Er staat een authorization code in YOUTUBE_REFRESH_TOKEN, niet de refresh token."
    if value.startswith("ya29."):
        return "Er staat een access token in YOUTUBE_REFRESH_TOKEN, niet de refresh token."
    if re.search(r"[\s\"'{}:,]", value):
        return "YOUTUBE_REFRESH_TOKEN bevat spaties, aanhalingstekens of andere tekens die er niet in horen."
    if not value.startswith("1//"):
        return "YOUTUBE_REFRESH_TOKEN begint niet met 1//, dus waarschijnlijk is de verkeerde waarde geplakt."
    if len(value) < 60:
        return "YOUTUBE_REFRESH_TOKEN lijkt niet volledig gekopieerd."
    return "YOUTUBE_REFRESH_TOKEN is verlopen, ingetrokken of niet goed gekopieerd. Maak een nieuwe."


def access_token():
    missing = [name for name in SECRETS if not os.environ.get(name, "").strip()]
    if missing:
        raise UploadError("Deze GitHub Secrets ontbreken of zijn leeg: " + ", ".join(missing))
    client_id, client_secret, refresh = (os.environ[name].strip() for name in SECRETS)
    data = urllib.parse.urlencode({
        "client_id": client_id, "client_secret": client_secret,
        "refresh_token": refresh, "grant_type": "refresh_token",
    }).encode()
    try:
        _, _, body = call(urllib.request.Request(TOKEN_URL, data=data))
    except ApiError as error:
        print("Let op: Google-code", error.reason, "|", str(error).split("): ", 1)[-1])
        print("Let op: client-ID gelijk aan Playground:", client_id.startswith("590724305432-3ki2u"), "| zelfde project:", client_id.startswith("590724305432-"), "| volledig:", client_id.endswith(".apps.googleusercontent.com"))
        print("Let op: secret begint met GOCSPX-:", client_secret.startswith("GOCSPX-"), "| tokenlengte tussen 90 en 120:", 90 <= len(refresh) <= 120)
        hints = {
            "invalid_grant": token_hint(refresh),
            "invalid_client": "YOUTUBE_CLIENT_ID en YOUTUBE_CLIENT_SECRET kloppen niet of horen niet bij elkaar.",
            "unauthorized_client": "De refresh token hoort bij een andere client-ID.",
        }
        raise UploadError(hints.get(error.reason, str(error))) from None
    token = json.loads(body)["access_token"]
    if os.environ.get("GITHUB_ACTIONS") == "true":
        print(f"::add-mask::{token}")  # GitHub hides this value in every later log line
    return token


def check_channel(token, expected):
    """True: right channel. False: the token may not read the channel. Wrong channel: error."""
    request = urllib.request.Request(CHANNEL_URL, headers={"Authorization": f"Bearer {token}"})
    try:
        _, _, body = call(request)
    except ApiError as error:
        if error.status == 403 and error.reason in ("insufficientPermissions", "PERMISSION_DENIED", "forbidden"):
            return False
        raise
    handles = [item["snippet"].get("customUrl", "").lower() for item in json.loads(body).get("items", [])]
    if expected.lower() not in handles:
        raise UploadError(f"De refresh token hoort niet bij {expected}, maar bij: {', '.join(handles) or 'geen kanaal'}.")
    return True


def read_post(path):
    """Read youtube_shorts_post_*.txt from video-generator: (title, description, tags)."""
    lines = Path(path).read_text(encoding="utf-8").strip().splitlines()
    if len(lines) < 5 or lines[3].strip() not in ("BESCHRIJVING:", "DESCRIPTION:"):
        raise UploadError(f"{Path(path).name} heeft niet de opbouw van de video-generator.")
    description = "\n".join(lines[4:]).strip()
    return lines[1].strip(), description, re.findall(r"#(\w+)", lines[-1])


def build_metadata(title, description, tags, privacy):
    title = " ".join(title.split())
    if not title or len(title) > 100:
        raise UploadError(f"De titel moet 1 tot 100 tekens zijn (nu {len(title)}).")
    if len(description.encode("utf-8")) > 5000:
        raise UploadError("De beschrijving is langer dan 5000 bytes.")
    if re.search(r"[<>]", title + description):
        raise UploadError("YouTube staat < en > niet toe in de titel of beschrijving.")
    tags = list(dict.fromkeys(tag.strip().lstrip("#") for tag in tags if tag.strip().lstrip("#")))
    if sum(len(tag) + 3 for tag in tags) > 500:
        raise UploadError("De tags zijn samen langer dan 500 tekens.")
    return {
        "snippet": {"title": title, "description": description, "tags": tags, "categoryId": GAMING},
        "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False},
    }


def upload(token, video, metadata):
    size = video.stat().st_size
    notify = "true" if metadata["status"]["privacyStatus"] == "public" else "false"
    _, headers, _ = call(urllib.request.Request(
        f"{UPLOAD_URL}&notifySubscribers={notify}", data=json.dumps(metadata).encode("utf-8"), headers={
            "Authorization": f"Bearer {token}", "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size),
        }))
    session = headers["Location"]
    data = video.read_bytes()
    offset, ask = 0, False
    for attempt in range(ATTEMPTS):
        try:
            if ask:  # after a failure, ask what arrived first, so a video is never uploaded twice
                status, headers, body = call(urllib.request.Request(
                    session, data=b"", method="PUT", headers={"Content-Range": f"bytes */{size}"}))
                if status != 308:
                    return json.loads(body)
                received = headers.get("Range")
                offset = int(received.rsplit("-", 1)[1]) + 1 if received else 0
            status, _, body = call(urllib.request.Request(session, data=data[offset:], method="PUT", headers={
                "Content-Type": "video/mp4", "Content-Range": f"bytes {offset}-{size - 1}/{size}"}), timeout=600)
            if status != 308:
                return json.loads(body)
        except ApiError as error:
            if error.status < 500:
                raise
            print(f"Poging {attempt + 1}: HTTP {error.status}, opnieuw.")
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            print(f"Poging {attempt + 1}: verbinding verbroken, opnieuw.")
        ask = True
        time.sleep(2 ** attempt)
    raise UploadError("Upload niet bevestigd. Kijk eerst in YouTube Studio voordat je opnieuw start.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="test the credentials and channel, upload nothing")
    parser.add_argument("--video", type=Path)
    parser.add_argument("--post-file", type=Path, help="youtube_shorts_post_*.txt from video-generator")
    parser.add_argument("--title", default="", help="overrides the title in --post-file")
    parser.add_argument("--description", default="", help="overrides the description in --post-file")
    parser.add_argument("--tags", default="", help="comma separated, overrides the tags in --post-file")
    parser.add_argument("--privacy", choices=("private", "unlisted", "public"), default="private")
    parser.add_argument("--channel", default=CHANNEL)
    args = parser.parse_args()
    try:
        metadata = None
        if not args.check:
            if not args.video or args.video.suffix.lower() != ".mp4" or not args.video.is_file() \
                    or not args.video.stat().st_size:
                raise UploadError("--video moet een bestaand, niet-leeg .mp4-bestand zijn.")
            title, description, tags = read_post(args.post_file) if args.post_file else ("", "", [])
            metadata = build_metadata(args.title or title, args.description or description,
                                      args.tags.split(",") if args.tags else tags, args.privacy)
        token = access_token()
        print("Inloggen bij Google: gelukt.")
        verified = check_channel(token, args.channel)
        if verified:
            print(f"Kanaal: {args.channel} klopt.")
        else:
            print("Let op: de token mist youtube.readonly, dus het kanaal is niet te controleren.")
        if args.check:
            print("Controle klaar. Er is niets geüpload.")
            return 0 if verified else 1
        if not verified and args.privacy != "private":
            raise UploadError("Zonder kanaalcontrole kan alleen een private upload.")
        result = upload(token, args.video, metadata)
        actual = result.get("status", {}).get("privacyStatus", "onbekend")
        print(f"Geüpload: \"{metadata['snippet']['title']}\", zichtbaarheid: {actual}.")
        if actual == "public":
            print(f"https://youtube.com/shorts/{result['id']}")
        else:  # the log of a public repository is public, an unlisted link is not
            print("Bekijk de video in YouTube Studio > Content.")
        if actual != args.privacy:
            print(f"Let op: gevraagd was {args.privacy}. Zie 'Problemen' in docs/YOUTUBE-UPLOAD.md.")
        return 0
    except UploadError as error:
        print(f"Fout: {error}", file=sys.stderr)
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        print("Fout: Google is niet bereikbaar.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())

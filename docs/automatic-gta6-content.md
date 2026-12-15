# Automatic GTA VI content layer

SocialBoost-owned extension. The upstream xpbeats00-sudo/gta6-hq repository is not modified.

- YouTube Data API v3 retrieves metadata only and requests videoEmbeddable=true.
- No video files or full article bodies are copied.
- Community sources remain labelled Community; they are not Rockstar announcements.
- Rockstar Newswire HTML is deliberately not scraped. Add a verified public RSS/Atom feed URL to FEEDS if one becomes available.
- Generated content is isolated in data/auto_clips.json and data/auto_news.json; existing curated GTA 6 HQ content is untouched.
- YOUTUBE_API_KEY belongs in this repository's Actions secrets, never in the browser or source.
- YouTube embeds should require a separate explicit Video laden action. Analytics consent is not third-party-media consent.
- User-generated glitch/exploit claims need review before public launch.

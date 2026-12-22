# Video-generator (TikTok en YouTube Shorts)

Maakt automatisch één verticale video (1080x1920, 20-25 s) uit `auto_news.json` en `auto_clips.json`
(branch `feature/auto-gta6-content`). Draait als GitHub Action, niet op de hosting. Plaatst zelf niets.

- **Schema:** `23 7,16 * * *` (UTC), dus 08:23 en 17:23 in de winter.
- **Geen dubbele video's:** gebruikte ID's staan in `state.json` op branch `video-generator-state`.
  Alleen GTA-items van maximaal 14 dagen oud. Niets nieuws: de run stopt zonder fout.
- **Afwisseling:** nieuws/patch, glitch/tip, XP/Hub. De Hub-video verbruikt geen nieuwsitem.
- **Resultaat:** GitHub > Releases > `video-...` (30 nieuwste), of het artifact bij de run (30 dagen).
  Bestanden: `output.mp4`, `tiktok_post.txt`, `youtube_shorts_post.txt`.
- **Stem:** Piper (gratis, draait in de Action), stem `nl_NL-ronnie-medium` (dataset CC0). Lukt dat niet, dan alleen ondertiteling.
- **Beeld:** alleen eigen getekende achtergrond, tekst en logo. Geen clips of art van anderen.
  Lettertype Montserrat (OFL, zie `assets/`).
- **Lokaal testen:** `python generate.py --news n.json --clips c.json --no-voice`

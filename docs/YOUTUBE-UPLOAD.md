# YouTube-upload (@Flanger69)

`.github/workflows/youtube-upload.yml` pakt een video uit een `video-...`-release (gemaakt door de video-generator)
en zet die met `scripts/upload_youtube.py` op YouTube. Standaard handmatig en `private`.

## Secrets (Settings > Secrets and variables > Actions)

| Naam | Wat |
|---|---|
| `YOUTUBE_CLIENT_ID` | OAuth client-ID uit Google Cloud |
| `YOUTUBE_CLIENT_SECRET` | Het bijbehorende client secret |
| `YOUTUBE_REFRESH_TOKEN` | Refresh token van het account van @Flanger69 |

`YOUTUBE_API_KEY` bestaat al voor de contentfeed. Die kan alleen openbare data lezen, niet uploaden.
De refresh token heeft deze scopes nodig:

- `https://www.googleapis.com/auth/youtube.upload`
- `https://www.googleapis.com/auth/youtube.readonly` (controle dat het echt @Flanger69 is)

## Eerste test

1. Actions > **YouTube upload (Shorts)** > Run workflow, `mode` = `controle`. Er wordt niets geüpload.
2. Groen? Nog een keer met `mode` = `upload` en `privacy` = `private`.
3. Bekijk de video in YouTube Studio > Content.

## Automatisch

Zet de repository-variabele `YOUTUBE_AUTO_UPLOAD` op `true`. Na elke run van de video-generator gaat de
Nederlandse video dan als `private` naar YouTube. Openbaar zetten blijft handwerk. De Hub-video wordt
overgeslagen, want die is elke keer hetzelfde bestand. Een release met `youtube_uploaded_nl.txt` is al geweest.

## Problemen

- **invalid_grant na een week:** de OAuth-app staat op "Testing". Zet hem op "In production" en maak een nieuwe token.
- **Andere zichtbaarheid dan gevraagd:** controleer in YouTube Studio de standaardinstellingen voor uploads en
  eventuele beperkingen op de video. Een API-audit is sinds 2 november 2026 niet meer nodig voor openbare uploads.
- **Upload niet bevestigd:** kijk eerst in YouTube Studio voordat je opnieuw start.

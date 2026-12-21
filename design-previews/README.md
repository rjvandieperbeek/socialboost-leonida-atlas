# Design-previews v1 (alleen voorbeeld, niets live)

Isolated static pages. They do not touch the live site, the API, the database or any navigation.

- `home-v1/` homepage after reference image 1
- `playershub-v1/` Mijn Leonida (Vandaag, Mijn reis, Profiel) after reference image 2
- `assets/` shared design system (`leonida-ds.css`), icons, fonts (Montserrat, OFL), images cut from the two reference images, real level curve and rewards (`sample-data.js`, copied from `player-hub/progression-v1.json`)
- `screenshots/` desktop 1440, laptop 1280, tablet 820, mobile 390

Preview values (level, XP, streak, achievements) are ILLUSTRATIVE and marked "Voorbeelddata". Open locally: `python3 -m http.server` in this folder, then `/home-v1/` and `/playershub-v1/`. Use `?state=guest` or the preview bar to see the guest state.

Open points before production use: image rights (GTA VI art and logos are Rockstar IP), higher resolution hero and card images.

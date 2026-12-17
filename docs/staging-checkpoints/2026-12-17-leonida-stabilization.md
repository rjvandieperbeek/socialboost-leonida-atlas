# Player Hub staging checkpoint — 17 December 2026 (run #594)

## Scope and safety
- Repository: `rjvandieperbeek/socialboost-leonida-atlas`
- Branch: `feature/leonida-plus-conversion-refresh`
- Deployed staging target: `https://player-test.socialboost.nl/`
- Verified source commit: `644d1b65ae3e1bf9e71bb5a4a1683c0ba25aee70`
- Production `socialboost.nl`, `main`, and upstream `xpbeats00-sudo/gta6-hq` were not changed.
- Workflow backs up the staging document root before targeted deployment. No `rsync --delete` is used.
- Real GTA 6 HQ source is pinned to `e5a5b74b8bbc15e7b5412a3f18a7385231c4f7d8` for the staging build.

## Deployment and source validation
- GitHub Actions [run #594](https://github.com/rjvandieperbeek/socialboost-leonida-atlas/actions/runs/50023731567) completed successfully.
- Actual GTA 6 HQ Rust release build completed; generated static site reported 6,629 pins, 3,577 entries, 23 chapters and 365 tiles.
- `scripts/test_gta6_updates.py`: passed.
- `scripts/test_socialboost_content.py`: passed; 60 news items and 97 video items validated.
- JavaScript syntax checks, route/asset presence checks, PHP lint and backend regression suites passed.
- Backend results: Leonida+ 23 checks; Stripe 14 assertions; progression 28 assertions; map identity adapter 32 assertions.
- Stripe adapter enforces test mode by accepting only a secret key beginning `sk_test_`; live keys are not accepted by this config guard.

## Live staging browser checks
- Staging SSH connection and protected deployment completed. Pre-deployment backups completed before the targeted Player Hub and GTA HQ shell deployments.
- Player Hub assets `/player-hub/players.js` and `players.css` returned HTTP 200; no browser page errors were reported.
- Mijn Leonida route: HTTP 200; visible iframe, 12 main navigation links, dashboard, Story Mode/Online switching, tour and account UI checks passed. Mobile viewport 390px showed no horizontal overflow.
- Premium page browser report: headline, €7,99/month incl. VAT, free progression statement, fair-payment copy and FAQ checks passed; desktop 1440px and mobile 390px had no horizontal overflow and no page errors.
- GTA VI homepage/Glitches browser E2E passed: homepage block visible after What's New, Glitches route, navigation, filters and mobile navigation worked; privacy-first YouTube video loaded only after click from `youtube-nocookie.com`; HTTP 200, no browser errors.
- SocialBoost Intel Content Hub browser E2E passed: HTTP 200, featured content, cheats filter, saved reading list and click-to-load `youtube-nocookie.com` embed passed; no browser errors. Intel remains a separate content area; its content does not award XP.

## Known non-blocking checkout notice
- The isolated mocked Stripe checkout E2E test reported `Leonida+ checkout remained unavailable. API calls: []`.
- The workflow explicitly marks this one mocked checkout E2E as `continue-on-error`, as requested. It is not proof of a real payment failure or success.
- Stripe implementation was not changed. No subscription/payment status is claimed without server-side confirmation.

## Current outcome
- Staging deployment and the non-payment source, backend, homepage feed, Glitches and Intel checks passed in run #594.
- The one open test notice is the mocked checkout E2E only. Stripe remains test-mode-only.
- No application files were changed in this run; this checkpoint records the verified run #594 state.

# Player Hub staging checkpoint — 17 December 2026

## Scope and safety
- Repository: `rjvandieperbeek/socialboost-leonida-atlas`
- Branch: `feature/leonida-plus-conversion-refresh`
- Staging target: `https://player-test.socialboost.nl/`
- Production `socialboost.nl`, `main`, and upstream `xpbeats00-sudo/gta6-hq` were not changed.
- Deployment workflow takes a full staging document-root snapshot before targeted file deployment. The GTA HQ shell deployment explicitly excludes `api/v1/`, `player-hub/`, `ux-demo.html`, and the separately deployed atlas assets; no `rsync --delete` is used.

## Verified in GitHub Actions
- Workflow run [#591](https://github.com/rjvandieperbeek/socialboost-leonida-atlas/actions/runs/50013161685) completed successfully on 17 December 2026 (08:50 UTC).
- Actual GTA 6 HQ source built successfully; static web export verified.
- GTA VI collector tests passed.
- SocialBoost Intel content validation passed: 60 news items and 97 video items.
- GTA 6 HQ homepage feed browser test: homepage content block visible, native Glitches & Updates route and filters visible, privacy-first YouTube playback only after click, mobile navigation works, no browser errors.
- SocialBoost Intel Content Hub browser test: HTTP 200, featured news and video visible, cheats filter, saved reading list, separation banner, privacy-first YouTube embed, no browser errors.
- Premium live browser check: HTTP 200; desktop 1440px and mobile 390px; no horizontal overflow; no page errors; headline, €7,99 incl. VAT, free progression and fair-payment copy checks passed.
- The Player Hub iframe and its desktop/mobile layout checks completed in the workflow before the premium and feed checks.

## Known non-blocking test notice
- The isolated mocked Stripe checkout E2E test still reports `Leonida+ checkout remained unavailable. API calls: []`. This is the mocked browser/API test, not a confirmed live payment failure. The deployment workflow run itself completed successfully. No change was made to the working Stripe integration.
- `backend/lib/LeonidaPlusStripe.php` explicitly accepts only an `sk_test_` secret and documents that test mode remains enforced until a reviewed live-mode release. No payment or subscription state is claimed without server confirmation.
- Live subscription/account status was not independently confirmed by the public browser check.

## Product behaviour preserved
- Free XP, levels, missions, streaks and all 15 level rewards remain free.
- Leonida+ is presented as optional SocialBoost tools, not paid game advantages or Rockstar integration.
- SocialBoost Intel reading/saving is separate from GTA 6 HQ progression and grants no XP.

## Commit at time of verification
- `b393477f47ec8a3abaaecb1ede315e16f53eafcf` — test assertion aligned with the actual Story Mode example copy.
- Run URL: https://github.com/rjvandieperbeek/socialboost-leonida-atlas/actions/runs/50013161685

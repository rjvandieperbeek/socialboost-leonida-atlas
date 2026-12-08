# SocialBoost Player Hub backend — isolated staging

This API is deployed only to `player-test.socialboost.nl`. It uses the dedicated test database `sb_playerhub_test` and is not connected to the public production site.

## API routes

- `GET /api/v1/session` — anonymous/authenticated session state and CSRF token
- `POST /api/v1/register` — create a pending account and send a verification link
- `POST /api/v1/verify-email` — consume a one-time email verification token
- `POST /api/v1/login` / `POST /api/v1/logout` — create/revoke the current session
- `POST /api/v1/forgot-password` / `POST /api/v1/reset-password` — one-time password recovery
- `GET /api/v1/profile` / `PUT /api/v1/profile` — read/update the authenticated player's private profile
- `GET /api/v1/progress` — read cloud progress
- `POST /api/v1/progress/preview` — preview a local-to-account merge without writing
- `PUT /api/v1/progress` — commit a confirmed merge using revision compare-and-swap
- `GET /api/v1/export` — export the authenticated account/profile/progress data
- `POST /api/v1/delete-account` — permanently delete the authenticated account after password and explicit confirmation
- `GET /api/v1/progression` — read server-authoritative XP, level, rank, streak and recent XP events
- `POST /api/v1/progression/daily-login` — claim the once-per-UTC-day login award
- `GET /api/v1/progression/missions` — read the active daily and weekly mission rotation
- `POST /api/v1/progression/mission-claim` — claim a completed mission reward exactly once
- `POST /api/v1/progression/onboarding-complete` — claim the one-time 25 XP welcome reward after the three verified onboarding steps

## Security and data-integrity controls

- PHP 8.2+ with PDO MySQL and HTTPS are required.
- Configuration lives outside the document root at `$HOME/private/playerhub/config.php`; keep it private (mode 0600).
- The API checks that its document root is the dedicated staging host and the configured database is exactly `sb_playerhub_test`.
- Passwords are hashed with PHP `password_hash()` and checked with `password_verify()`.
- Session cookies are Secure, HttpOnly, SameSite=Strict; only SHA-256 hashes of random session tokens are stored.
- State-changing requests require the exact staging Origin and a double-submit CSRF token.
- Login attempts are rate-limited by account identifier and network hash.
- Verification and reset tokens are random, single-use, time-limited, and stored only as SHA-256 hashes.
- Progress imports validate allowed data categories and size limits, preview conflicts, preserve existing account values, and require the expected revision at commit time.
- Export and deletion require an authenticated account; deletion additionally requires the password and exact confirmation phrase.
- Application logs intentionally avoid writing passwords, bearer tokens, or reset/verification tokens.

## Phase 3 progression

Migration `backend/database/migrations/003_progression_ledger.sql` creates the immutable XP event ledger, per-player streak state and mission-claim records. Apply it manually to the isolated `sb_playerhub_test` database before deploying the Phase 3 API. Do not apply it to production.

- XP totals are derived from ledger rows; no client-supplied XP total is accepted.
- Progress-sync awards are based on newly merged activity records, with per-action UTC daily caps and unique event keys.
- Mission progress is calculated from ledger events. Daily missions rotate three of four templates; weekly missions rotate three of four templates.
- Mission rewards are claimed server-side, idempotently, with daily and weekly reward caps.
- Account exports include the progression state, complete XP event history and mission claim records.
- The daily streak advances only after all three active daily missions have been claimed; merely opening the site does not preserve a streak.
- Free accounts can reach level 50. Premium does not multiply XP or unlock gameplay advantages.

## Phase 4 community API

- GET /api/v1/public-profiles/{slug} — read an explicitly public profile and only its opted-in, allowlisted statistics
- PUT /api/v1/profile/privacy — save private/public visibility and visible-stat selection
- POST /api/v1/profile/share-link — create/retrieve the opaque public profile link
- GET /api/v1/community/shares/mine / POST /api/v1/community/shares — list or submit a sanitized collection/discovery share
- GET /api/v1/community/shares/{token} / DELETE /api/v1/community/shares/{id} — read approved share or revoke own share
- GET /api/v1/community/blocks / POST /api/v1/community/blocks / DELETE /api/v1/community/blocks/{slug} — manage blocked players
- POST /api/v1/community/reports — report a public profile or share
- GET /api/v1/community/moderation/queue — authorized moderation queue
- POST /api/v1/community/moderation/shares/{id} — approve, reject or remove a share
- POST /api/v1/community/moderation/reports/{id} — update report review status

Moderator authorization is fail-closed. Add either a moderation.user_ids array or moderation.emails array to the private staging config at $HOME/private/playerhub/config.php, containing exact account IDs or verified account email addresses for authorized staff. Example: ['moderation' => ['emails' => ['moderator@example.com']]]. Do not put moderator identities or secrets in the repository. Without this explicit allowlist, moderator endpoints return 403.

Apply migration 004_community_foundation.sql manually to the isolated sb_playerhub_test database before deploying the Phase 4 API. It adds public-stat preferences, share/block/report/moderation tables and community rate limits. Never apply it to production.

Public profiles require explicit public visibility. Statistics are hidden unless individually selected. Share submissions are sanitized to item ID, label and category and remain pending until moderator approval. Public profile/share reads respect blocks between the viewing and owning accounts. Reports and share submissions are rate limited. Moderator decisions are written to the moderation audit log.

## Email transport

The current staging implementation hands email to PHP `mail()`. A successful handoff does not guarantee inbox delivery or acceptable delivery time. Registration should remain a staging-only feature until repeatable delivery tests are satisfactory. Authenticated SMTP is the preferred next improvement if supported by the hosting provider.

## Regression tests

Run locally or in CI:

```sh
php -l backend/public/api/v1/index.php
php backend/tests/progress-merge.test.php
```

The merge regression suite tests additive object merging, stable journal IDs, duplicate list entries, account-wins conflict handling, and top-level record counting.

## Deployment boundary

The backend workflow deploys only `backend/public/api/v1/index.php` and `.htaccess` to `~/player-test.socialboost.nl/api/v1/`. Never deploy this branch to production. Never put credentials in the repository or copy production user data into staging.


## Phase 4 community foundation — staging only

Migration `004_community_foundation.sql` prepares:
- private-by-default profile visibility (existing explicit public/private choices are preserved);
- opaque hashed share tokens and a moderation state machine for collection/discovery shares;
- user blocking;
- user reports with a pending review queue;
- an auditable moderation-action log.

The profile API no longer turns an omitted visibility field into public visibility. It preserves the current preference and falls back to private if no profile preference is available.

**Important:** API routes and the first Player Hub UI are now implemented in Phase 4 pull requests. They remain staging-only until both pull requests pass the full repository checks, the migration is applied to the staging database, and the staging API is deployed. No production user data is used.

# Mijn Leonida — complete player platform: technical audit

Date: 2026-12-17  
Branch: `feature/leonida-complete-player-platform`  
Base commit: `0024fe8f79ac2d36dcad2cf56b0374da1296ae74`  
Environment: isolated Player Hub staging only  
Status: Phase 1 discovery in progress; no production or upstream changes.

## Non-negotiable boundaries

- Never modify `xpbeats00-sudo/gta6-hq`.
- All product changes belong in `rjvandieperbeek/socialboost-leonida-atlas`.
- Keep `main` and `socialboost.nl` out of scope.
- Work on this dedicated feature branch and validate on `player-test.socialboost.nl` only.
- Preserve the existing GTA 6 HQ shell, map, tracker, V1 navigation, account flows, XP/levels, streaks, all 15 level rewards, Story Mode and GTA Online.
- No production release without a separate explicit owner approval.
- Do not apply database migrations until the isolated staging schema has been inspected read-only and a backup/rollback has been verified.

## Confirmed baseline

- The source branch `feature/leonida-plus-conversion-refresh` was at commit `0024fe8f79ac2d36dcad2cf56b0374da1296ae74`.
- GitHub Actions staging run #595 for that commit completed with conclusion `success`.
- This work branch was created from that exact commit.
- The staging workflow currently has an explicit push allowlist that does not yet include this new branch. Before a deployable feature commit, the workflow trigger and its paid-Leonida+ assertions must be updated deliberately; otherwise pushes to this branch will not run the expected staging workflow.

## XP and progress findings

### Existing implementation

- `backend/database/migrations/003_progression_ledger.sql` defines the server-side XP event ledger, unique idempotency keys, mission records and progression state.
- `backend/database/migrations/004_progression_claims.sql` is a candidate schema migration adding `game_mode` and durable XP claims. Its own comments require explicit review and a staging go/no-go.
- `backend/lib/ProgressionClaims.php` awards claims from account progress synchronization.
- The API has an explicit local progress preview and a revision-checked `PUT /api/v1/progress` merge. The account version wins conflicts; the sync is not an automatic live bridge from every GTA 6 HQ event.
- `discovered-scoped` supports Story Mode and GTA Online plus Jason/Lucia/shared scopes. The existing claim code deduplicates the same canonical Story Mode item across protagonists and separates Story Mode from GTA Online.
- Legacy `discovered`, `collectible-ticks`, `guide-checks`, `trophies-earned` and `challenges-done` currently enter the generic claim path as `story_mode`. Collectible ticks do not yet have a mode-scoped payload shape.
- Daily caps and pending claims are already implemented. Existing XP event identities and historic rows must remain compatible.

### Integration gap

- `backend/lib/MapIdentityAdapter.php` contains safe, explicit identity resolution helpers, including ambiguity quarantine for four known legacy map-key collisions.
- `backend/docs/map-identity-audit.md` records the distinction between Atlas catalogue IDs and legacy GTA 6 HQ map-pin identities. The two ID families must not be fuzzy-matched or silently rewritten.
- The current `scripts/patch-gta6-hq-socialboost.py` applies web-shell branding/navigation customisations. It does not currently implement a progress event bridge, mode-aware collectible export, or an account sync protocol.
- The source workflow pins an upstream GTA 6 HQ commit for building the web shell. The upstream checkout is read-only build input; no commit or push to the upstream repository is permitted.
- A tracker checkbox or browser-local record is evidence of saved tracker state, not proof that Rockstar's game server verified a gameplay event. UI and copy must describe it accurately as synchronized tracker progress.

### Required next design

1. Define one explicit, versioned progress event envelope with source, source version, stable source ID, event type, game mode, optional protagonist scope and occurrence timestamp.
2. Resolve legacy and Atlas identities only through exact known IDs or a reviewed alias manifest. Quarantine ambiguous and unknown identities.
3. Extend progress validation and merging without destructive changes to old payloads.
4. Add a scoped collectible claim model; never silently infer a game mode from an unscoped legacy checkbox. Existing unscoped records remain backward-compatible and must not be retroactively double-awarded.
5. Keep server-side idempotency, daily caps, account-level duplicate protection, and Story Mode/GTA Online separation.
6. Make sync status visible to players: connected, last sync, items queued, items accepted, items needing attention.
7. Test local-first use, account import, second-device sync, repeated sync, offline changes, duplicate IDs and ambiguous legacy keys.

## Community findings

### Existing implementation

- The backend already supports explicit opt-in public profiles, player discovery, follow/favorite relationships, blocking, reports, moderated resource shares and moderator queue endpoints.
- The current share model is limited to curated discoveries, collections and achievements. Share submission checks that the source item exists in the account's synchronized progress and places the submission in moderation.
- The current community feed is a privacy-filtered feed of approved shares from followed players.
- `backend/database/migrations/005_phase4_social_graph.sql` adds follows and favorites. It does not create a general post, comment, reaction or discussion model.
- `player-hub/players.js` already contains a community modal for profile privacy, sharing progress, player discovery, follow/favorite lists and the current feed.
- `player-hub/community-e2e.test.cjs` covers parts of that existing modal and API contract.

### Required community expansion

- Introduce a distinct, moderated community post model; do not overload the current curated-share table.
- Support post types: text discussion, question, tip, discovery, screenshot/clip reference and achievement.
- Add comments/replies and lightweight reactions with per-user uniqueness and rate limits.
- Add feed filters and clear source labels. SocialBoost Intel remains a separate editorial/content destination and does not award XP.
- Preserve private-by-default profiles, opt-in public visibility, block/report behavior and moderator authorization.
- Add safe media handling only after storage, MIME validation, size limits, access controls, retention and moderation are specified. The first release may support links/references before direct uploads.
- Add crews/groups as a later slice after the public feed and moderation are stable.

## Leonida Elite findings

- Current frontend and backend contain paid Leonida+ / Stripe research and checkout paths.
- The new agreed product direction is a free, permanent, earned Elite status. The subscription experience must be removed from the player journey, but payment code/data must not be deleted blindly.
- Existing level progression and the 15 level rewards are independent and must remain unchanged.
- Elite eligibility thresholds must be calibrated against the real XP ledger and activity distribution before final values are set. Proposed example thresholds are not yet product constants.
- Elite must be computed server-side from durable XP and eligible mission/category completions, with an auditable unlock event.

## Phase gates

### Phase 1 — technical foundation
- [x] Create isolated feature branch from the latest known green staging commit.
- [x] Confirm latest baseline staging workflow #595 is green.
- [x] Inspect current XP ledger, claims, scoped mode support, progress sync and identity adapter.
- [x] Inspect existing community API, share model, social graph and frontend entry point.
- [ ] Verify actual staging database schema using the existing read-only preflight; do not expose credentials or player payloads.
- [ ] Document final event contract and migration/rollback sequence.

### Phase 2 — GTA 6 HQ / XP integration
- [ ] Implement versioned, mode-aware sync contract in the SocialBoost fork.
- [ ] Add exact identity mapping and quarantine behavior.
- [ ] Add collectible mode scoping and regression tests.
- [ ] Add player-visible sync state and recovery.

### Phase 3 — free Leonida Elite and dashboard
- [ ] Remove payment/checkout from the player journey behind safe feature controls.
- [ ] Preserve existing progression and rewards.
- [ ] Add server-authoritative permanent Elite eligibility and progress display.
- [ ] Deliver the redesigned Today / My Journey / Profile experience.

### Phase 4 — community
- [ ] General posts, questions, tips and discussion topics.
- [ ] Comments, reactions, feed filters and player discovery.
- [ ] Privacy, reports, blocks and moderator tools.
- [ ] Responsive desktop/mobile experience.
- [ ] Crews/groups only after core community tests pass.

### Phase 5 — release readiness
- [ ] CI, API, migration, security, duplicate-award and browser tests pass.
- [ ] Existing route, map, tracker, account and Intel regression tests pass.
- [ ] Desktop and mobile smoke tests pass on staging.
- [ ] Backup and rollback verified.
- [ ] Separate owner approval before any production deployment.

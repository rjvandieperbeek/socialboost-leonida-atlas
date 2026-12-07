# SocialBoost Player Hub — phased delivery roadmap

The public product belongs on `socialboost.nl`. Development is isolated until the owner approves a release. The legacy `social-boost.nl` domains are out of scope.

## Product decisions already agreed

- Accounts are optional; anonymous/local use remains functional.
- Hybrid model: free accounts with restrained advertising plus optional Premium.
- The Player Hub is part of the existing SocialBoost experience, not a replacement website.
- The existing map, routes, library, online, intel, outfits, and all current links must keep working.
- Active isolated staging host: `https://player-test.socialboost.nl/` (verified by successful GitHub Actions SSH deployment).
- Existing Atlas test host remains dedicated to Atlas and is not repurposed.

## Phase 0 — safety and technical discovery

**Status: complete — isolated staging foundation and deployment safeguards are in place.**

Deliverables:
- Dedicated Git branch `player-hub/staging-foundation`.
- Hosting and repository boundary documented in `PHASE-0-TECHNICAL-AUDIT.md`.
- Identify the actual source repository/build artifact for the current root site.
- Read-only review of existing database schemas and browser storage.
- Confirm isolated staging host, document root, DNS, TLS, and separate test database.
- Write backup, rollback, and deployment safeguards.

Exit criteria: the correct codebase and isolated test infrastructure are positively identified. No production files or data are changed. **Met.**

## Phase 1 — visual foundation and account experience

**Status: implementation complete on staging; final owner smoke-test/approval pending.**

Deliverables:
- Player Hub landing/dashboard foundation aligned with SocialBoost's dark plum, pink, purple and gold visual system.
- Responsive player overview with verified saved-activity statistics, XP progression, achievements, profile editor and quick links.
- Five-step onboarding checklist driven by actual local profile and activity data.
- Contextual “Your next move” panel that directs players to a real existing destination based on their saved activity.
- Sticky section navigation with scroll-aware active state; mobile layout prioritises a clear next action and compact navigation.
- Editorial SocialBoost hero with responsive typography, player identity, avatar, XP and clear product value proposition.
- Final layout pass establishes one deliberate reading order, consistent full-width alignment, and moves account/security controls below the player experience.
- Profile setup (gamertag, avatar, short bio); profile is currently browser-local.
- Anonymous/local mode remains the default; no account or payment activation.
- Dedicated GitHub Actions workflow deploys only `players.js` and `players.css` to the isolated Player Hub staging root.
- Player Hub statistics now use the same stored-key counting rules as the existing Progress page for guide steps, trophies, challenges and garage records.
- Defensive reads prevent a missing optional tracker or unavailable browser storage from breaking the dashboard.
- Keyboard-visible focus styling and reduced-motion support are included.
- Staging workflow now runs JavaScript syntax and route-reference checks before deployment; latest run passed.

Exit criteria: owner verifies desktop and mobile layout, confirms onboarding/navigation/profile/account actions and existing site routes, then explicitly approves Phase 1 closure. No production deployment.

## Phase 2 — identity, security, and data sync

**In progress — account API and sync are deployed on isolated staging; regression coverage is now being added.**

Implemented on the isolated Player Hub staging host:
- Registration, email verification, login/logout and password reset endpoints.
- Secure server-side sessions, CSRF/origin validation, rate limiting, password hashing and prepared SQL.
- Private player profile storage and account progress endpoints.
- Explicit local progress preview, user-confirmed merge, conflict handling and restore.
- Account data export and permanent account deletion flows.
- Dedicated staging database and isolated deployment workflow; no production credentials or data are used.

Remaining before Phase 2 closure:
- Complete repeatable clean-browser / second-device restore tests.
- Review email delivery reliability and move from PHP `mail()` to authenticated SMTP if hosting supports it.
- Add automated API/security and merge-integrity regression tests.

## Phase 2 implementation exit criteria


Deliverables:
- Secure registration, email verification, login/logout, password reset.
- Secure session handling, CSRF, rate limiting, authorization, audit-safe logging.
- User-owned progress, favorites, markers, collections, and notes.
- Explicit import from local browser data with validation, deduplication, conflict preview, and rollback.
- Export and account deletion workflows.

Exit criteria: automated security and data-integrity tests pass on isolated staging.

## Phase 3 — progression and rewards (next after Phase 2 sign-off; current XP is client-calculated; server-authoritative ledger not started)

Deliverables:
- XP rules and event ledger (server-authoritative, idempotent).
- Levels, achievements, badges, milestones, and personal statistics.
- Anti-abuse rules and transparent reward criteria.

Exit criteria: progression cannot be trivially duplicated by replaying client requests.

## Phase 4 — community

Deliverables:
- Public/private profile controls.
- Shareable collections and discoveries.
- Reporting, moderation, blocking, and privacy controls before public user-generated content.
- Community discovery features that do not expose private notes or exact personal data by default.

Exit criteria: moderation and privacy workflows are ready before public sharing is enabled.

## Phase 5 — monetization

Deliverables:
- Free tier with core map and personal progress features intact.
- Non-intrusive ad placements with consent/privacy review.
- Premium entitlements and account billing status.
- Payment provider hosted checkout and verified webhooks; no card data stored by SocialBoost.
- Clear cancellation, renewal, refund, and subscription status UX.

Exit criteria: test-mode payment lifecycle and webhook verification pass. Pricing and provider remain subject to owner approval.

## Phase 6 — release and growth

Deliverables:
- Full desktop/mobile, browser, performance, accessibility, SEO, and security checks.
- Production backup and tested rollback.
- Monitoring, error reporting, privacy policy/cookie review, support process.
- Gradual release behind a feature flag or controlled route.

Exit criteria: owner explicitly approves the production release after reviewing staging.

## Non-negotiable safeguards

- Never deploy to production root or the existing `/map/` path as part of Player Hub staging.
- Never alter the legacy `social-boost.nl` domains or applications.
- Never reuse legacy login/signup code without a separate security review and explicit approval.
- Never use production database credentials or copy production user data into staging.
- Never silently replace local user data with server data.
- Every release must have a known artifact, a backup, a smoke-test checklist, and a rollback path.

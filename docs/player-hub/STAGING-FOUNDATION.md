# SocialBoost Player Hub — staging foundation

Status: preparation only. No production files, DNS records, hosting files, or databases have been changed.

## Safety boundaries

- Production remains `https://socialboost.nl/` (with the existing www redirect behavior unchanged).
- Existing public routes must remain intact, including `/#/map`, `/#/library`, `/#/online`, `/#/intel`, and `/#/outfits`.
- The existing `atlas-test.social-boost.nl/map/` environment is reserved for Atlas/GTA 6 HQ website testing. It is not the Player Hub staging target.
- Never deploy Player Hub work to the production root or the existing `/map/` directory.
- Player Hub must use an isolated staging document root, isolated backend configuration, and a separate test database.
- No production database migration or live data copy is permitted during development.

## Initial repository findings

The repository README describes a Vite + React + TypeScript local-first application. Personal data (favorites, notes, collections, personal markers, settings) is stored in IndexedDB through Dexie. The README explicitly notes that no account or private backend is required by the base atlas.

The repository also contains a test deployment workflow targeting `~/atlas-test.social-boost.nl/map/`. That workflow builds a pinned GTA 6 HQ source and deploys to the existing map test path. It must not be repurposed for Player Hub staging.

The deployment repository contains a separate production-map workflow. Player Hub work must not trigger or modify that production workflow.

## Required audit before implementation

1. Confirm which codebase and deployment artifact currently serve the production root application.
2. Inspect the live router and record every existing route and navigation entry before adding account routes.
3. Inspect the actual Cloud86 document roots and DNS configuration; do not assume that `player-test.social-boost.nl` exists.
4. Inspect the existing PHP backend and MySQL schema read-only. Reuse existing structures only after confirming their current definitions.
5. Inspect the IndexedDB schema, migrations, export/import behavior, and local data format.
6. Define a versioned API contract and an explicit, conflict-safe local-to-account migration.
7. Create a separate staging host and test database only after the hosting/DNS details are verified.

## Proposed staging boundary

Proposed hostname: `player-test.social-boost.nl` (not yet verified or configured).

It must have:
- its own document root;
- its own backend configuration and secrets;
- its own database and database user;
- no production credentials;
- noindex protection and test-only accounts;
- a deployment workflow that cannot target production paths.

## Route compatibility

New account routes must be added without renaming or replacing current routes. Proposed routes (subject to confirmation against the actual router) are:

- `/#/register`
- `/#/login`
- `/#/player`
- `/#/player/profile`
- `/#/player/progress`
- `/#/player/favorites`
- `/#/premium`

## Release gates

No production release until:
- existing route smoke tests pass;
- account, session, authorization, CSRF, rate-limit and recovery tests pass;
- local IndexedDB data can be imported without loss or duplication;
- desktop/mobile sync tests pass;
- staging is verified against its own database;
- a production backup and rollback procedure are documented;
- the owner explicitly approves the release.

## Current blockers

- The connected GitHub repository does not establish that the proposed staging hostname or Cloud86 document root exists.
- GitHub repository inspection alone cannot verify the current hosting database or server files.
- No DNS, Cloud86, production, or database changes have been made.

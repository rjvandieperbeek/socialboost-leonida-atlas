# Player Hub — Phase 0 technical audit

Date: 2026-12-05
Status: read-only discovery; no hosting, DNS, production files, or databases changed.

## Confirmed product boundaries

- The product and public integration target is `socialboost.nl` (without a hyphen).
- Existing `social-boost.nl` domains and their subdomains are out of scope and must remain untouched.
- The current Atlas test deployment at `atlas-test.social-boost.nl/map/` is reserved for Atlas testing. It is not the Player Hub staging host.
- Proposed Player Hub staging hostname: `player-test.socialboost.nl`. This is a proposal only; DNS, Plesk subscription, document root, and certificate have not been verified or created.
- No production release or migration is permitted without explicit owner approval.

## Cloud86 read-only findings supplied by the owner

- Hosting account root shown by SSH: `/var/www/vhosts/social-boost.nl`.
- The production website document directory inspected: `socialboost.nl/`.
- That directory contains a static JavaScript/CSS application (for example `app.js`, `core.js`, `routes.js`, `map.js`, `index.html`) and an `api/` directory containing JSON resources (`health.json`, `manual.json`, `media.json`, `storage.json`, `wiki.json`).
- A read-only search for PHP files under the inspected production site (max depth 4) returned no results.
- The inspected `socialboost.nl/api/` directory contained only those five JSON files.
- The wider hosting account includes unrelated legacy `social-boost.nl` directories and databases. They are explicitly out of scope and must not be changed.
- Legacy `login.social-boost.nl` and `signup.social-boost.nl` contain older PHP applications. They have not been reviewed for security or compatibility and must not be reused, modified, or connected as part of this project without a separate explicit review and approval.

## Repository finding — important integration distinction

This GitHub repository is the Leonida Atlas source (Vite + React + TypeScript), not yet proven to be the source repository for the current root website at `socialboost.nl/`.

The repository README describes a local-first app: personal favorites, notes, collections, markers, and preferences are stored in browser IndexedDB via Dexie. The README says the base Atlas does not require an account or private backend.

The checked-in `src/app/routes.ts` resolves pathname-based routes, and `src/app/App.tsx` renders the Atlas map/explorer/project views. This is not the same routing implementation as the live root site's hash routes reported by the owner (such as `/#/map`, `/#/library`, `/#/online`, `/#/intel`, and `/#/outfits`).

**Decision:** do not add Player Hub routes to this Atlas router and do not deploy this repository to the root website. First identify the actual source/build/deployment path for the root `socialboost.nl` app. The Atlas may remain an integrated map destination, but its source repository is not assumed to own the root navigation.

## Player Hub implementation principles

1. Optional accounts: anonymous/local use remains available.
2. Free tier includes core map use, personal progress sync, favorites, and basic player profile.
3. Premium is an additive layer; no core map functionality is paywalled.
4. Hybrid monetization: unobtrusive ads for free users and optional Premium. Payment provider decision remains provisional until requirements and fees are checked.
5. The local-to-account import must be explicit, validated, deduplicated, and conflict-safe. Never overwrite local data silently.
6. Backend must use isolated staging credentials and a separate staging database; production credentials and data must not be copied to staging.
7. Authentication design must include password hashing, secure HttpOnly/SameSite cookies, CSRF protection, rate limiting, email verification, password reset, authorization checks, and account deletion/export.
8. No payment-card data is stored by SocialBoost; use a payment provider's hosted/secure payment flow.

## Phase 0 remaining gates

- Identify the actual GitHub repository or deployment artifact that produces the current root website files.
- Inspect its router and existing navigation without changing it.
- Identify the Plesk subscription/document-root conventions for a subdomain under `socialboost.nl`; do not create DNS or a vhost yet.
- Verify the current MySQL databases and table definitions using read-only queries; do not print or expose credentials.
- Determine whether an isolated staging database can be created without touching existing databases.
- Inspect the live app's browser storage/export format and design the migration adapter.
- Document backup and rollback before any hosting write.

## Release gates

No production change until all existing route smoke tests pass, account/session/authorization/CSRF/recovery tests pass, local data import is verified, staging uses isolated data and credentials, mobile/desktop tests pass, a backup and rollback procedure exist, and the owner explicitly approves release.

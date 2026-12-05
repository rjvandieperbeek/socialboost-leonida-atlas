# Player Hub — account backend design

Status: design proposal only. No PHP, database, hosting, DNS, production files, or user data have been changed.

## 1. Verified starting point

- The Player Hub is currently a browser-local feature. Its profile uses the `socialboost-player-profile-v1` localStorage key.
- Existing progress and collection data are read through the current `UserStore`; the Player Hub does not yet write account data to a server.
- The current Atlas repository contains the Player Hub presentation assets and a staging-only asset deployment workflow. A recursive repository-tree inspection found no checked-in backend, authentication API, SQL schema, or database migrations.
- The current Atlas project describes itself as local-first and uses browser IndexedDB for personal Atlas data. It is not proof of the PHP/API source for the live SocialBoost root application.
- The owner previously reported creating a database and tables named `users`, `login_attempts`, `user_favorites`, and `user_progress`. Those names are historical context only: their current existence, schema, privileges, and database isolation have not been independently verified.
- No credentials or production data may be copied into this repository.

## 2. Recommended architecture

Keep the existing static application and its hash routes. Add a small same-origin PHP API on the dedicated Player Hub staging hostname only after the actual root-site source and hosting layout are identified.

The browser remains usable without an account. Local data stays the source of truth until a user explicitly chooses to create/sign in and import. The server becomes the source of truth for the authenticated account after a validated import and successful sync.

Do not connect to legacy `login.social-boost.nl` or `signup.social-boost.nl` applications. Do not reuse their code or databases.

## 3. Account and session requirements

- Use PHP's `password_hash()` / `password_verify()` with the current recommended password-hash algorithm and rehash when needed.
- Use random, opaque server-side sessions; store only a hash of the session token server-side.
- Set session cookies `Secure`, `HttpOnly`, and `SameSite=Lax` (or stricter where compatible); never store session tokens in localStorage.
- Regenerate the session ID after authentication and privilege changes.
- Enforce CSRF tokens on state-changing requests; validate the Origin/Host against the exact staging origin.
- Rate-limit login, registration, verification, and password-reset requests. Use generic login/reset responses to reduce account enumeration.
- Require email verification before enabling cross-device sync.
- Use one-time, expiring, hashed tokens for verification and password reset.
- Never log passwords, raw tokens, session cookies, or full request bodies containing personal notes.
- Use prepared SQL statements, strict input validation, authorization on every account-owned record, and safe error responses.
- Provide account export and deletion before public launch.

## 4. Proposed API contract

All endpoints are HTTPS, same-origin, JSON, and versioned under `/api/v1`. Responses use a stable envelope: `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code": "...", "message": "..." } }`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/session` | Return anonymous/authenticated session state and CSRF token |
| POST | `/register` | Create an account and send verification email |
| POST | `/login` | Authenticate and rotate session |
| POST | `/logout` | Revoke current session |
| POST | `/verify-email` | Consume a one-time verification token |
| POST | `/password/forgot` | Start a generic password-reset flow |
| POST | `/password/reset` | Consume reset token and set a new password |
| GET | `/profile` | Read the authenticated player's profile |
| PUT | `/profile` | Update validated profile fields |
| GET | `/sync` | Read account-owned progress and sync revision |
| PUT | `/sync` | Save a validated, versioned progress snapshot |
| GET | `/export` | Export account-owned data |
| DELETE | `/account` | Confirm and delete the account and its personal data |

Do not expose a generic database or arbitrary key/value endpoint. Each endpoint must validate an explicit allowlist of fields and enforce ownership.

## 5. Data model proposal

The final schema must be reconciled with a read-only inspection of the actual staging database before migrations are written.

Minimum logical entities:

- `users`: immutable ID, normalized unique email, password hash, verification timestamp, created/updated timestamps, account status.
- `sessions`: user ID, hashed session token, expiry, creation/last-seen timestamps, revocation timestamp.
- `email_tokens`: user ID, purpose, hashed one-time token, expiry, consumed timestamp.
- `player_profiles`: user ID, gamertag, avatar key, short bio, visibility settings.
- `player_progress`: user ID, schema version, revision, validated JSON payload or normalized child records, updated timestamp.
- `login_attempts` or an equivalent rate-limit store: keyed by normalized identifier and network bucket, with bounded retention and no plaintext secrets.

Use foreign keys and indexes appropriate to the final database engine/version. Store timestamps in UTC. Never store raw passwords, raw reset tokens, or raw session tokens.

Existing tables with similar names must be inspected before any CREATE/ALTER statement. Do not create duplicate tables blindly.

## 6. Local-to-account import and sync

1. User signs in and explicitly selects “Import this device's data”.
2. Client exports only supported Player Hub fields from local storage and the existing UserStore.
3. API validates payload schema/version, field sizes, allowed keys, references, and maximum payload size.
4. Server returns an import preview with counts and conflicts; it does not overwrite automatically.
5. User confirms the import.
6. Server stores an atomic snapshot with a new revision and idempotency key.
7. Client retains a local backup and records the confirmed server revision.
8. Later syncs use revisions and explicit conflict handling; no silent last-write-wins for notes or personal markers.

XP and achievements remain provisional client-derived display values until a server-authoritative, idempotent event ledger is separately implemented. Never accept client-supplied XP totals as authoritative.

## 7. Staging and release safeguards

- Identify the actual source repository/build path for `socialboost.nl` before integrating the API.
- Verify the Player Hub staging vhost/document root and TLS without changing DNS or production.
- Create or confirm a dedicated staging database with a dedicated least-privilege DB user. Do not reuse production credentials or the previously mentioned database until its purpose and isolation are verified.
- Inspect table definitions and grants using read-only SQL first; redact connection strings and secrets.
- Back up the staging database before every migration and test rollback.
- Test registration, verification, login/logout, session rotation, CSRF, rate limits, password reset, authorization, import conflicts, export, deletion, and mobile/desktop flows.
- Keep production root, `/map/`, legacy hyphenated domains, and legacy login/signup apps untouched.
- Production release requires separate explicit approval.

## 8. Immediate blocker / next evidence required

The GitHub repository available for Player Hub is not the source of the live root site's PHP/API layer, and no backend code or schema is present in it. The next step is a read-only inventory on the Player Hub staging host: confirm whether a `backend` or `api` directory exists under the staging document root, list filenames only, and inspect SQL table definitions without printing credentials. Only after that can implementation be safely targeted.

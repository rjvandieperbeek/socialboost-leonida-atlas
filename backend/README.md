# SocialBoost Player Hub backend (staging)

This is a staging-only PHP API foundation. It is not connected to the public site.

## Current endpoints
- `GET /api/v1/session` — anonymous/authenticated session state and CSRF token
- `POST /api/v1/login` — login for active, email-verified accounts
- `POST /api/v1/logout` — revoke current session

## Hosting requirements
- PHP 8.2+ with PDO MySQL
- HTTPS
- Private config at `$HOME/private/playerhub/config.php`, mode 0600
- Database name must be exactly `sb_playerhub_test`; the API fails closed otherwise
- Deploy `backend/public/api/v1/` to `~/player-test.socialboost.nl/api/v1/`
- Existing `/api/*.json` files are not changed

## Security notes
- Session bearer tokens are random, HttpOnly, Secure, SameSite=Strict cookies; only SHA-256 token hashes are stored.
- State-changing calls require exact staging Origin and a double-submit CSRF token.
- Login requires active and verified users, uses password_verify/password_hash rehash, generic failure messages, and database-backed rate limits.
- Registration, email delivery, password reset, profile writes, and sync are intentionally not exposed yet. They require a verified mail-delivery configuration and additional endpoint-specific validation.
- Never deploy this branch to production. Never put credentials in the repository.

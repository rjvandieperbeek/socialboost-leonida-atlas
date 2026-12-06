# SocialBoost Player Hub backend (staging)

This is a staging-only PHP API foundation. It is not connected to the public site.

## Current endpoints
- `GET /api/v1/session` — anonymous/authenticated session state and CSRF token
- `POST /api/v1/register` — create a pending account and send a 24-hour verification link (only when mail is explicitly configured)
- `POST /api/v1/verify-email` — consume a one-time verification token and activate the account
- `POST /api/v1/login` — login for active, email-verified accounts
- `POST /api/v1/logout` — revoke current session
- `POST /api/v1/forgot-password` and `POST /api/v1/reset-password` — one-time password recovery flow
- `GET /api/v1/profile` and `PUT /api/v1/profile` — authenticated player profile read/update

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
- Registration, email verification, password recovery, and authenticated profile endpoints are implemented. Registration fails closed with `MAIL_NOT_CONFIGURED` until `mail.enabled` is true and a valid `mail.from` is configured in the private config. The current transport uses PHP `mail()`; it must be confirmed on staging before enabling registration. The verification token is random, expires after 24 hours, and only its SHA-256 hash is stored. Progress sync and account-to-local migration are not exposed yet; profile updates are currently account-only and require an authenticated request.
- Never deploy this branch to production. Never put credentials in the repository.


## Private mail configuration (do not commit)

Add only after the hosting mail transport has been configured and tested:

```php
'mail' => [
    'enabled' => true,
    'from' => 'info@socialboost.nl',
],
```

Until then, leave mail disabled or absent. Registration will not create accounts if delivery is unavailable.

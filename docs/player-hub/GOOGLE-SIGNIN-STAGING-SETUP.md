# Google sign-in — Player Hub staging setup

This feature is isolated to `player-test.socialboost.nl` and the `sb_playerhub_test` database.

## What is implemented

- Google Identity Services button in the Player Hub account panel.
- The browser sends Google's signed ID credential to `POST /api/v1/google-login`.
- The PHP backend verifies the JWT signature against Google's published signing certificates and validates issuer, audience, expiry, issue time, subject and verified email.
- A Google identity is linked to an existing account with the same verified email, or a new account is created.
- The existing Player Hub session cookie, profile, progress and sync APIs remain the same.
- The Google button is responsive and uses Google's supported sign-in UI.

The feature remains inactive until the database migration and Google client ID are configured.

## 1. Create a Google OAuth client

In Google Cloud Console:

1. Select or create a project for SocialBoost.
2. Configure Google Auth Platform branding and the consent screen. Use the SocialBoost name and a monitored support email.
3. For initial testing, choose External and keep the app in Testing; add the Google account(s) used for testing as test users.
4. Create an OAuth client ID with application type **Web application**.
5. Under Authorized JavaScript origins, add exactly:
   `https://player-test.socialboost.nl`
6. No redirect URI or client secret is needed for this Google Identity Services ID-token sign-in flow.
7. Copy the OAuth **Client ID** (it ends in `.apps.googleusercontent.com`).

Do not create a client for the production domain yet. Do not put credentials in JavaScript or GitHub.

## 2. Add the identity table to the staging database

In phpMyAdmin, select the database `sb_playerhub_test` (verify the database name in the header), open the SQL tab, and execute the contents of:

`backend/database/migrations/002_google_identities.sql`

This adds only `user_identities` with a foreign key to the existing staging `users` table. It does not modify existing users, passwords, profiles or progress.

## 3. Add the public Client ID to the private server config

Edit the existing file:

`$HOME/private/playerhub/config.php`

Add this key inside the array returned by that file, keeping all existing `db` and `mail` settings intact:

```php
'oauth' => [
    'google' => [
        'client_id' => 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com',
    ],
],
```

The Client ID is public by design. There is no client secret in this implementation. Keep the config file outside the web root and retain its existing `0600` permissions.

## 4. Deploy and verify

After the migration and config are ready:

- Run the backend staging workflow and frontend staging workflow.
- Open `https://player-test.socialboost.nl/#/players` and hard-refresh.
- Confirm the Google button appears, sign in with a test Google account, and verify the session, profile and progress endpoints.
- Repeat on a mobile browser.
- Test an existing verified email account and a brand-new Google account.
- Do not deploy to `socialboost.nl` production until explicitly approved.

## Security notes

The API does not trust a client-supplied email. It verifies Google's signature and token claims on the server and requires Google's verified-email claim. Only the minimum identity scopes are used. Existing password login remains available. Google sign-in does not receive access to Gmail, Drive or other Google services.

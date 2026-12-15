# Leonida+ — staging setup and privacy checklist

## Scope and safety

- This feature is deployed only by the `feature/leonida-plus` branch to `player-test.socialboost.nl`.
- The production branch and production database are not deployment targets.
- No checkout, payment provider, subscription entitlement, account-table field, XP, level, mission, streak, reward or game-mode logic is added.
- The API feature flag is deliberately **off by default**. It is read from the private file `~/private/playerhub/config.php`, never from browser input.

## Enable the research feature on staging

After reviewing the staging deployment and the database backup/migration result, add this boolean to the returned PHP config array in `~/private/playerhub/config.php`:

```php
'features' => [
    'leonida_plus' => true,
],
```

If a `features` array already exists, add only the `leonida_plus` key to it; do not replace other feature flags. To disable the research endpoints immediately, set it to `false` or remove the key. The frontend shows the research forms but disables submission while the API flag is off.

## Mail settings required for double opt-in

The existing Player Hub SMTP configuration must be valid and enabled:
- `mail.enabled = true`
- a verified `mail.from` address
- SMTP host, port (465 or 587), encryption (SSL or TLS), username and password

The existing SMTP sender is reused. Do not enable the flag for public participation until a real confirmation email and one-click unsubscribe have been tested end to end.

## Database migration and rollback

- Migration: `backend/database/migrations/006_leonida_plus.sql`
- Rollback: `backend/database/rollbacks/006_leonida_plus.sql`
- The staging workflow invokes `apply_leonida_plus.php`. It refuses any database other than `sb_playerhub_test`, creates a private full SQL backup first, then applies and verifies the migration.
- The migration leaves the existing `users` account table unchanged. It removes an unused `users.tier` column left by an earlier draft only after creating a full private database backup.
- The rollback is destructive to Leonida+ research records. Export the owner dashboard/CSV and retain the SQL backup before running it. Do not run rollback as a routine deploy step.

## Privacy notice checklist — publish before inviting participants

1. Controller identity and contact details, including a privacy-request contact.
2. Waitlist purpose, legal basis, required data (email), explicit consent wording/version, double opt-in, and proof/timestamp of consent.
3. Confirmation, update-email frequency, one-click unsubscribe and retention/deletion schedule.
4. Voting purpose, the three-vote rule, account or confirmed-email identity key, duplicate-prevention method and retention.
5. Poll purpose, price-band and Founders-interest answers, identity linkage and retention.
6. Analytics events (page view, waitlist started/confirmed, vote and poll), separate optional consent, withdrawal and deletion.
7. Owner-only access, CSV export, access logging/controls and deletion on request.
8. Email/SMPP provider and any other processors, data location, transfer safeguards and processor agreements.
9. Data-subject rights, complaint route, security contact and incident process.
10. State clearly that no payment, purchase, reservation or subscription is being taken during this research.

## Owner actions before public research

- Confirm the SMTP sender and deliverability (SPF, DKIM and DMARC).
- Add the owner email to the existing private `owner.emails` allowlist.
- Add the `features.leonida_plus` flag only after backup and end-to-end testing.
- Publish the reviewed privacy notice and set retention periods.
- Test confirmation, one-click unsubscribe, erasure, duplicate vote prevention, rate limits, owner-only dashboard and CSV export with test addresses.
- Keep analytics unchecked by default and verify that no events are stored before consent.
- Keep the flag off if any prerequisite is missing.

## Current implementation boundaries to verify

- A logged-in player may join with their verified account email in one step; guests must confirm by email.
- Guests must have a confirmed waitlist proof before voting or answering the poll.
- The current poll and votes are single-submission per identity.
- The owner dashboard is protected by the existing authenticated owner-email allowlist.
- The waitlist erase link removes linked votes and poll answers and anonymizes the waitlist row.
- The page describes preliminary limits only; those limits do not enforce product entitlements.

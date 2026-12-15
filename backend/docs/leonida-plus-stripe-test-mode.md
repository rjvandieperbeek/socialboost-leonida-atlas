# Leonida+ — Stripe Test Mode setup

This integration is deliberately test-only. It uses Stripe-hosted Checkout for a recurring subscription and Stripe Billing Portal for cancellation/payment-method management. It does not collect card data on SocialBoost.

## Current safety gates

- The integration accepts only a Stripe secret key beginning with `sk_test_`; Live keys are rejected.
- The private config flag `stripe.enabled` defaults to false.
- Billing has its own private `features.leonida_plus_billing` flag. It is independent of the research flag, so enabling Stripe tests does not open the waitlist, votes, poll or analytics.
- No Stripe key or webhook secret belongs in GitHub, browser JavaScript, or a public file.
- No XP, levels, streaks, missions, rewards, accounts table, Story Mode or GTA Online progression is changed.
- Subscription state is stored in two separate Leonida+ tables and updated only from verified, idempotent Stripe webhooks.
- Checkout is server-created and tied to the currently authenticated, verified Player Hub account. The browser never supplies a price ID or amount.

## Create the test product and price in Stripe

1. Open the Stripe Dashboard and switch to **Test mode**.
2. Create a product named **Leonida+** and one recurring monthly Price. Choose the amount and currency you intend to test; do not assume the old research poll is a final price.
3. Copy the Price ID (starts with `price_`).
4. Copy the Test secret key (starts with `sk_test_`) from Developers → API keys.
5. Add a webhook endpoint:
   `https://player-test.socialboost.nl/api/v1/leonida-plus/stripe/webhook`
6. Subscribe it to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
7. Reveal and copy the webhook signing secret (starts with `whsec_`).

## Private staging config

Only after a staging backup and review, merge these keys into the existing PHP array at `~/private/playerhub/config.php`. Do not replace other config keys:

```php
'features' => [
    // Keep research closed while testing billing.
    'leonida_plus' => false,
    'leonida_plus_billing' => true,
],
'stripe' => [
    'enabled' => true,
    'secret_key' => 'sk_test_...',
    'price_id' => 'price_...',
    'webhook_secret' => 'whsec_...',
    'success_url' => 'https://player-test.socialboost.nl/#/premium?checkout=success',
    'cancel_url' => 'https://player-test.socialboost.nl/#/premium?checkout=cancelled',
    'return_url' => 'https://player-test.socialboost.nl/#/premium',
],
```

All keys must be merged into the existing returned array. The webhook endpoint requires the same enabled Test Mode config. Keep `features.leonida_plus` false unless the separate privacy checklist has been completed and public research is intended. Never add Live keys to this staging setup.

## Test checklist

Use Stripe test card `4242 4242 4242 4242`, any future expiry and any CVC, or other official Stripe test cards. Do not use a real card.

- Logged-out visitors cannot create Checkout Sessions.
- A logged-in verified test account can create a Checkout Session.
- Successful test checkout creates/updates a subscription only after signed webhook delivery.
- Replayed webhook event IDs do not duplicate or reapply state.
- Invalid and stale webhook signatures are rejected.
- Subscription updates and deletion update the local status.
- Billing Portal opens for the linked customer and can cancel the test subscription.
- A failed payment is represented as `past_due`.
- A second active/incomplete subscription cannot be created for the same account.
- The browser cannot choose an amount, price ID, customer ID, or account ID.
- Mobile and desktop Premium layout remains usable.
- Production is never used for this test.

## What is not yet a live launch

The current branch is a staging implementation. It does not enable public billing automatically, and it intentionally rejects Live secret keys. Before any Live launch, confirm the final price, VAT/tax setup, business and invoice details, subscription terms, cancellation/refund policy, privacy notice, Stripe account readiness, and webhook delivery in production separately.

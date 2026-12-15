# Leonida+ — privacy and owner setup checklist (concept)

This is an implementation checklist, not legal advice or a finished privacy notice.

## Data and purposes
- Waitlist: email address, optional linked account ID, pseudonymous identity hash, consent timestamp/version, confirmation and unsubscribe token hashes, status and timestamps. Purpose: send the requested Leonida+ availability update. An account deletion unlinks the account ID; the email address remains until unsubscribe or an erasure request.
- Roadmap votes: one-way pseudonymous identity hash and selected feature keys. Purpose: count feature preferences and prevent duplicate votes.
- Price poll: one-way pseudonymous identity hash, selected price band and Founder-interest answer. Purpose: aggregate product research.
- Optional measurement: page view, waitlist started/confirmed, votes and poll answered. Record only after separate analytics consent; no event should be recorded before consent.
- Owner overview: weekly aggregate counts, vote totals and price-band distribution. CSV export should contain only fields needed for administration and should be access-controlled.

## Items to decide before enabling
- Identify the controller and provide a privacy contact address.
- Define retention periods for pending, confirmed and unsubscribed waitlist records, votes, polls and security logs.
- Identify the SMTP/email provider and document its processor terms and hosting location.
- Explain the double opt-in, withdrawal and one-click unsubscribe process.
- Explain the pseudonymous identity key, duplicate prevention and how erasure requests delete the linked vote and poll records and anonymize the waitlist row.
- Decide whether account deletion should also remove the linked waitlist email automatically; current behavior only unlinks the account ID, while the separate email erasure link removes the email and linked vote/poll records.
- Explain optional analytics consent and how a visitor can change their choice.
- Confirm lawful basis, cookie/consent implementation, processor agreements and applicable international-transfer safeguards with a privacy professional.

## Owner setup
- Configure the owner email allowlist in the private staging config (owner.emails).
- Configure SMTP (mail.enabled, mail.from, and mail.smtp.*) and verify delivery, SPF, DKIM and DMARC.
- Configure an explicit Leonida+ feature flag in the private staging config; default must remain disabled.
- Back up the isolated sb_playerhub_test database before applying migration 006.
- Apply migration and verify tables; keep rollback 006 available.
- Do not enable public signup until privacy text, retention rules, mail delivery and owner access are tested.

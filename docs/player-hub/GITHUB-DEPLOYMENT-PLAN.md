# Player Hub — GitHub source-of-truth and safe deployment plan

## Decision

GitHub is the source of truth for Player Hub code. Cloud86/SSH is used only for deployment and read-only verification, not as the place where the canonical code is edited.

## Confirmed repository architecture

- Repository: `rjvandieperbeek/socialboost-leonida-atlas`
- Working branch: `player-hub/staging-foundation`
- The deployment repository builds the website from the pinned upstream source `xpbeats00-sudo/gta6-hq` and applies SocialBoost changes through `scripts/patch-gta6-hq-socialboost.py`.
- The current Player Hub files were added directly to the isolated Cloud86 staging copy and are not yet tracked in this Git branch.
- The current staging document root is `~/player-test.socialboost.nl/`.

## Existing workflows that must not be triggered for Player Hub work

- `.github/workflows/gta6-hq-root-deploy.yml` deploys a complete site to `~/socialboost.nl/` (production root).
- `.github/workflows/gta6-hq-test-deploy.yml` deploys the Atlas build to an old Atlas test host's `/map/` directory.
- `.github/workflows/cloud86-build.yml` targets an older Atlas test-subdomain root and is triggered from `main`.

Do not push Player Hub work to `main`, and do not manually run these workflows as part of Player Hub staging.

## Required Player Hub pipeline

1. Track Player Hub source and integration changes on `player-hub/staging-foundation`.
2. Add a dedicated build/test workflow that runs only for this branch or manual dispatch from this branch.
3. Build from the same pinned upstream source and apply the existing SocialBoost patch layer.
4. Integrate the Player Hub overlay (`players.js`, `players.css`, and the two explicit asset references in the generated `index.html`) after the upstream build. Keep the route as `#/players`.
5. Deploy only the required changed files to `~/player-test.socialboost.nl/`. Do not use a destructive mirror or `--delete`.
6. Smoke-test the staging homepage, `#/players`, and `/map/`; verify the existing map and other routes remain intact.
7. Production deployment is a separate, manually approved release step and is out of scope until the owner explicitly approves it.

## Credentials and safety

- Store a dedicated deployment SSH key and host details only in GitHub Actions secrets.
- Never commit passwords, private keys, database credentials, or live user data.
- Prefer a key/account restricted to the staging document root.
- Back up staging before the first automated deployment.
- Keep production root and `/map/` outside the Player Hub deployment target.
- Keep the legacy `social-boost.nl` domains and their applications out of scope.

## Current status

- Staging Player Hub route is installed and the user confirms it is visible.
- Phase 1 source files are still only on the staging host; they must be captured into Git before future upstream updates can safely reproduce the Player Hub.
- No production files or production database have been changed by this plan.

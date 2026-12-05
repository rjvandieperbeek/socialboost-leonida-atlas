# Player Hub — GitHub source-of-truth and safe deployment plan

## Decision

GitHub is the source of truth for Player Hub code. Cloud86/SSH is used only for deployment and read-only verification, not as the place where the canonical code is edited.

## Confirmed repository architecture

- Repository: `rjvandieperbeek/socialboost-leonida-atlas`
- Working branch: `player-hub/staging-foundation`
- The deployment repository builds the website from the pinned upstream source `xpbeats00-sudo/gta6-hq` and applies SocialBoost changes through `scripts/patch-gta6-hq-socialboost.py`.
- Player Hub staging document root: `~/player-test.socialboost.nl/`.

## Existing workflows that must not be triggered for Player Hub work

- `.github/workflows/gta6-hq-root-deploy.yml` deploys a complete site to `~/socialboost.nl/` (production root).
- `.github/workflows/gta6-hq-test-deploy.yml` deploys the Atlas build to an old Atlas test host's `/map/` directory.
- `.github/workflows/cloud86-build.yml` targets an older Atlas test-subdomain root and is triggered from `main`.

Do not push Player Hub work to `main`, and do not manually run these workflows as part of Player Hub staging.

## Player Hub staging pipeline

1. Player Hub source is tracked on `player-hub/staging-foundation` in `player-hub/players.js` and `player-hub/players.css`.
2. Dedicated workflow: `.github/workflows/player-hub-staging.yml`. It triggers only on changes to Player Hub files or a manual dispatch from this branch.
3. The workflow validates the two files, creates an artifact containing only `players.js`, `players.css`, and checksums, and uploads that artifact.
4. It verifies the staging document root and copies only those two assets to `~/player-test.socialboost.nl/` using non-destructive rsync (no `--delete`).
5. The staging `index.html` already contains the explicit stylesheet and script references, and the route remains `#/players`. The workflow intentionally does not rebuild or replace the site shell.
6. After a deployment, smoke-test the homepage, `#/players`, and `/map/`; verify the existing map and other routes remain intact.
7. Production deployment is a separate, manually approved release step and is out of scope until the owner explicitly approves it.

## Credentials and safety

- Cloud86 SSH credentials are stored in GitHub Actions secrets, not in the repository.
- No passwords, private keys, database credentials, or live user data are committed.
- Deployment is restricted by workflow commands to the two Player Hub asset files and the staging document root.
- No destructive mirror or `--delete` option is used.
- Keep production root and `/map/` outside the Player Hub deployment target.
- Keep the legacy `social-boost.nl` domains and their applications out of scope.

## Current status

- Phase 2 source files are committed on `player-hub/staging-foundation`.
- The first GitHub Actions run succeeded: source validation passed, the isolated artifact was created, the staging root was verified, and rsync copied only `players.js` and `players.css` to `~/player-test.socialboost.nl/`.
- Workflow run: https://github.com/rjvandieperbeek/socialboost-leonida-atlas/actions/runs/47525995887
- The productiewebsite and its `/map/` directory were not deployment targets and were not changed by this workflow.

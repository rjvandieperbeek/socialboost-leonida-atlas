# Clean URLs (no `#`) for socialboost.nl

Status: built and tested locally. **Not deployed anywhere yet.** Staging and production still use `/#/route`.

GTA 6 HQ routes with `location.hash`. `scripts/clean-urls.py <ui-dir> [--base /]` turns that into real paths
(`/map`, `/players`, `/wiki?e=vehicles`) at build time. The GTA 6 HQ repository is never touched.

What it does
- Rewrites `location.hash`, `location.replace`, `history.replaceState` and `hashchange` in the built JS to a small runtime (`SBR`, inlined in `index.html`).
- Adds `<base href>` and an `.htaccess` that sends non-file, non-API paths to `index.html`.
- Links handled by the app itself (preventDefault) keep working because the click listener runs in the bubble phase. Old links (`/#/map`, `/#players`, reset-password mails) are redirected in the browser to the clean path.
- `players.js` works with both modes (it uses `window.SBR` when present).

Before using it on a real host
1. Apply it to the built UI, e.g. `python3 scripts/clean-urls.py dist/ui --base /` (use `--base /map/` for atlas-test).
2. Host must honour the generated `.htaccess` (mod_rewrite) or an equivalent fallback to `index.html`.
3. Update backend links that contain `#players` (password reset mails) and the sitemap/canonical tags.
4. Test: deep link, click, back/forward, reload on `/players`, legacy `/#/map`. Then explicit owner approval for production.

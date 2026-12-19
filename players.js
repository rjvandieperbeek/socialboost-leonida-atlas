/* global window */
/* SocialBoost Leonida — legacy route guard.
 *
 * The approved Player Hub is implemented and loaded from
 * /player-hub/players.js. This root-level file is retained only for old
 * dynamic script loaders that still request /players.js.
 *
 * Never mount the retired ux-demo.html iframe or replace the native
 * Player Hub route. All current route registration belongs to the
 * versioned /player-hub/players.js bundle.
 */
(() => {
  'use strict';
  if (window.__sbLegacyPlayersShimLoaded) return;
  window.__sbLegacyPlayersShimLoaded = true;
})();

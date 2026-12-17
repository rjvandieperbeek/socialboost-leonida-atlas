'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const ux = fs.readFileSync('player-hub/ux-demo.html', 'utf8');
const api = fs.readFileSync('backend/public/api/v1/index.php', 'utf8');

function routeBlock(source, marker, length = 900) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'missing route: ' + marker);
  return source.slice(start, start + length);
}

// Guest access remains open, but the UX must say plainly that XP requires a free account.
assert.match(ux, /Een gratis account is vereist om XP, levels en streaks te verdienen/);
assert.match(ux, /Als gast kun je rondkijken en ontdekken, maar verdien je geen XP/);
assert.match(ux, /Zonder account verdien je geen XP/);
assert.match(ux, /Maak je gratis account/);
assert.match(ux, /Een gratis account is vereist om XP, levels, streaks en missiebeloningen te verdienen/);
assert.match(ux, /href="\/#\/map"/, 'guests must retain access to the public game map');

// The live UX must not request or render account progression after an unauthenticated session.
const sessionGate = ux.indexOf('const d=response.data||{},authenticated=d.authenticated===true;');
const guestReturn = ux.indexOf('if(!authenticated)return;', sessionGate);
const progressionFetch = ux.indexOf("fetch('/api/v1/progression'", sessionGate);
assert.ok(sessionGate >= 0 && guestReturn > sessionGate && progressionFetch > guestReturn,
  'guest session must exit before account progression is fetched');

// Enforce account ownership on the server, not just in the browser.
for (const marker of [
  "if ($method === 'GET' && $path === '/api/v1/progression')",
  "if ($method === 'GET' && $path === '/api/v1/progression/missions')",
  "if ($method === 'GET' && $path === '/api/v1/progress')",
  "if ($method === 'PUT' && $path === '/api/v1/progress')"
]) {
  assert.match(routeBlock(api, marker), /requireUser\(\$pdo\)/,
    'XP/progress route must require an authenticated account: ' + marker);
}

// Moderator access is fail-closed and checked server-side for queue and decision endpoints.
assert.match(api, /function requireModerator\(array \$user, array \$config\): void/);
assert.match(api, /\$moderation = \$config\['moderation'\] \?\? \[\]/);
assert.match(api, /if \(!\$allowedById && !\$allowedByEmail\) fail\(403, 'MODERATOR_REQUIRED'/);
assert.match(routeBlock(api, "if ($method === 'GET' && $path === '/api/v1/community/moderation/queue')"), /requireModerator\(\$user,\$config\)/);
assert.match(routeBlock(api, "if ($method === 'POST' && preg_match\('#\^\/api\/v1\/community\/moderation\/shares"), /requireModerator\(\$user,\$config\)/);
assert.match(ux, /id="communityModeration"/);
assert.match(ux, /await request\('community\/moderation\/queue',\{\},'GET'\);if\(moderation\)moderation\.hidden=false/);

console.log('Account XP gate and moderator authorization checks passed.');

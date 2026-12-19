'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const progression = JSON.parse(read('player-hub/progression-v1.json'));
const api = read('backend/public/api/v1/index.php');
const players = read('player-hub/players.js');
const ux = read('player-hub/ux-demo.html');

const levels = progression.levelCurve.levels;
const elite = levels.find(item => item.level === 30);
assert.equal(elite?.title, 'Elite', 'level 30 must be the earned Elite rank');
assert.equal(elite?.totalXpRequired, 13970, 'level 30 threshold must be the canonical XP threshold');
assert.equal(progression.rewardCatalog.length, 15, 'the canonical free reward catalog must contain exactly 15 rewards');
assert.ok(progression.rewardCatalog.every(item => item.tier === 'free'), 'all level rewards must remain free');
assert.equal(progression.xp.actions.find(item => item.id === 'daily_login')?.xp, 5, 'daily login XP must be explained accurately');
assert.equal(progression.xp.dailyMissionCompletionBonus, 25, 'daily mission completion bonus must match the canonical rules');
assert.equal(progression.xp.weeklyCompletionBonus, 50, 'weekly mission completion bonus must match the canonical rules');

const expectedRanks = levels.map(item => item.title);
const rankArray = source => {
  const match = source.match(/(?:\$ranks|LEVEL_RANKS)\s*=\s*(\[[^;]+\])/);
  assert.ok(match, 'rank array must be present');
  return JSON.parse(match[1].replace(/'/g, '"'));
};
assert.deepEqual(rankArray(api), expectedRanks, 'API rank names must match the canonical progression file');
assert.deepEqual(rankArray(players), expectedRanks, 'Player Hub rank names must match the canonical progression file');

const expectedTotals = levels.map(item => item.totalXpRequired);
const apiTotals = api.match(/\$totals\s*=\s*(\[[^;]+\])/);
const playerTotals = players.match(/const LEVEL_XP_TOTALS\s*=\s*(\[[^;]+\])/);
assert.ok(apiTotals && playerTotals, 'API and Player Hub XP threshold arrays must exist');
assert.deepEqual(JSON.parse(apiTotals[1]), expectedTotals, 'API XP thresholds must match canonical progression');
assert.deepEqual(JSON.parse(playerTotals[1]), expectedTotals, 'Player Hub XP thresholds must match canonical progression');

assert.match(ux, /target=13970/, 'Elite explainer must use the level 30 XP threshold');
assert.match(ux, /Dagelijks inloggen/, 'Elite explainer must include daily login XP');
assert.match(ux, /\\+25\\s+XP\\s+bonus/, 'Elite explainer must include the daily mission completion bonus');
assert.match(ux, /\\+50\\s+XP/, 'Elite explainer must include the weekly mission completion bonus');
assert.doesNotMatch(ux, /target=14860|14\.860\s+XP\\s+tot\\s+level\\s+30/, 'Elite explainer must not use the former level 31 threshold');

const rewardBlock = players.match(/const progressionRewards = \[([\s\S]*?)\n    \];/);
assert.ok(rewardBlock, 'Player Hub reward list must exist');
const playerRewardLevels = [...rewardBlock[1].matchAll(/\{level:(\d+)/g)].map(match => Number(match[1]));
assert.deepEqual(playerRewardLevels, progression.rewardCatalog.map(item => item.level), 'Player Hub rewards must match all 15 canonical reward levels');

console.log('Progression consistency passed: level 30 Elite, 13,970 XP, 15 free rewards, API and UI aligned.');

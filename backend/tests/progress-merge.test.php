<?php
declare(strict_types=1);

define('SB_PLAYERHUB_TESTING', true);
require __DIR__ . '/../public/api/v1/index.php';

$tests = 0;
function check(bool $condition, string $message): void {
    global $tests;
    $tests++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

$added = 0;
$conflicts = 0;
$account = ['a' => 1, 'shared' => ['account' => true]];
$device = ['b' => 2, 'shared' => ['device' => true]];
$merged = mergeProgressValue($account, $device, $added, $conflicts, 'guide-checks');
check($merged === ['a' => 1, 'shared' => ['account' => true, 'device' => true], 'b' => 2], 'object maps merge additively and retain account values');
check($added === 2, 'object merge counts only newly added keys');
check($conflicts === 0, 'non-conflicting object merge reports no conflicts');

$added = 0;
$conflicts = 0;
$accountJournal = [
    ['id' => 'entry-1', 'name' => 'Account version'],
    ['id' => 'entry-2', 'name' => 'Second entry']
];
$deviceJournal = [
    ['id' => 'entry-1', 'name' => 'Older device version'],
    ['id' => 'entry-3', 'name' => 'New device entry']
];
$mergedJournal = mergeProgressValue($accountJournal, $deviceJournal, $added, $conflicts, 'journal');
check(count($mergedJournal) === 3, 'journal merge appends a new stable ID only once');
check($mergedJournal[0]['name'] === 'Account version', 'account version wins for duplicate journal ID');
check($mergedJournal[2]['id'] === 'entry-3', 'new journal entry is retained');
check($added === 1 && $conflicts === 1, 'journal merge reports one addition and one conflict');

$added = 0;
$conflicts = 0;
$list = mergeProgressValue(['alpha', 'beta'], ['beta', 'gamma', 'gamma'], $added, $conflicts, 'discovered');
check($list === ['alpha', 'beta', 'gamma'], 'ordinary lists deduplicate repeated values');
check($added === 1, 'ordinary list counts one new record');

$added = 0;
$conflicts = 0;
$kept = mergeProgressValue(['same' => 'account'], ['same' => 'device'], $added, $conflicts, 'profile');
check($kept === ['same' => 'account'] && $conflicts === 1, 'conflicting scalar values preserve account data');

check(progressItemCount(['one' => ['nested' => true], 'two' => ['nested' => false]]) === 2, 'record count counts top-level records, not nested fields');
check(progressItemCount([]) === 0, 'empty progress contains zero records');

$levelOne = progressionLevelData(0);
check($levelOne['level'] === 1 && $levelOne['rank'] === 'Nieuwkomer', 'zero XP starts at level one');
$levelTwo = progressionLevelData(100);
check($levelTwo['level'] === 2 && $levelTwo['rank'] === 'Rookie', 'first level threshold unlocks Rookie');
$levelFifty = progressionLevelData(36970);
check($levelFifty['level'] === 50 && $levelFifty['rank'] === 'Leonida Legend', 'final XP threshold unlocks Leonida Legend');
$levelCap = progressionLevelData(50000);
check($levelCap['totalXp'] === 36970 && $levelCap['level'] === 50, 'progression XP is capped at the level fifty ceiling');

$newDiscoveries = progressionNewKeys(['discovered' => ['a', 'b']], ['discovered' => ['a', 'b', 'c', 'c']], 'discovered');
check($newDiscoveries === ['c'], 'only unique new discovery IDs become XP candidates');
$newCollectibles = progressionNewKeys(['collectible-ticks' => ['one' => true]], ['collectible-ticks' => ['one' => true, 'two' => true, 'three' => false]], 'collectible-ticks');
check($newCollectibles === ['two'], 'only newly checked collectible keys become XP candidates');

$dailyMissions = progressionMissionTemplates('daily', '2026-12-08');
$dailyMissionsAgain = progressionMissionTemplates('daily', '2026-12-08');
check(count($dailyMissions) === 3, 'daily rotation always selects three missions');
check(array_column($dailyMissions, 'id') === array_column($dailyMissionsAgain, 'id'), 'daily rotation is deterministic within a UTC date');
$weeklyMissions = progressionMissionTemplates('weekly', '2026-W50');
check(count($weeklyMissions) === 3, 'weekly rotation always selects three missions');
check(count(array_unique(array_column($weeklyMissions, 'id'))) === 3, 'weekly rotation does not repeat a mission');

echo "Player Hub progress and progression tests passed: {$tests} assertions.\n";

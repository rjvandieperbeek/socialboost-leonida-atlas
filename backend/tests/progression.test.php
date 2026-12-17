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


$scopedAfter = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/vice-city'],
            'lucia' => ['locations/vice-city'],
            'shared' => []
        ],
        'gta_online' => [
            'shared' => ['locations/vice-city']
        ]
    ]
];
$scopedKeys = progressionScopedDiscoveryKeys([], $scopedAfter);
check($scopedKeys === ['story_mode:locations/vice-city', 'gta_online:locations/vice-city'], 'same item across Jason/Lucia/Shared awards once per account in each separate game scope');

$scopedBefore = [
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city']]
    ]
];
$scopedAfterAnotherCharacter = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/vice-city'],
            'lucia' => ['locations/vice-city']
        ]
    ]
];
check(progressionScopedDiscoveryKeys($scopedBefore, $scopedAfterAnotherCharacter) === [], 'a second character keeps independent discovery state without earning duplicate account XP');

$legacyOverlap = [
    'discovered' => ['locations/vice-city'],
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city']]
    ]
];
check(progressionScopedDiscoveryKeys([], $legacyOverlap) === [], 'existing legacy discovery IDs suppress duplicate scoped XP during rollout');

$scopedPayload = validateProgressPayload([
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city'], 'lucia' => [], 'shared' => []],
        'gta_online' => ['shared' => ['L104']]
    ]
]);
check(isset($scopedPayload['discovered-scoped']['story_mode']['jason']), 'valid character-scoped progress passes API validation');

$added = 0;
$conflicts = 0;
$characterMerge = mergeProgressValue(
    ['story_mode' => ['jason' => ['locations/vice-city']]],
    ['story_mode' => ['lucia' => ['locations/vice-city']]],
    $added,
    $conflicts,
    'discovered-scoped'
);
check(
    $characterMerge['story_mode']['jason'] === ['locations/vice-city']
        && $characterMerge['story_mode']['lucia'] === ['locations/vice-city'],
    'cloud sync preserves separate Jason and Lucia discovery lists'
);


$scopedAfter = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/vice-city'],
            'lucia' => ['locations/vice-city'],
            'shared' => []
        ],
        'gta_online' => [
            'shared' => ['locations/vice-city']
        ]
    ]
];
$scopedKeys = progressionScopedDiscoveryKeys([], $scopedAfter);
check($scopedKeys === ['story_mode:locations/vice-city', 'gta_online:locations/vice-city'], 'same item across Jason/Lucia/Shared awards once per account in each separate game scope');

$scopedBefore = [
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city']]
    ]
];
$scopedAfterAnotherCharacter = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/vice-city'],
            'lucia' => ['locations/vice-city']
        ]
    ]
];
check(progressionScopedDiscoveryKeys($scopedBefore, $scopedAfterAnotherCharacter) === [], 'a second character keeps independent discovery state without earning duplicate account XP');

$legacyOverlap = [
    'discovered' => ['locations/vice-city'],
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city']]
    ]
];
check(progressionScopedDiscoveryKeys([], $legacyOverlap) === [], 'existing legacy discovery IDs suppress duplicate scoped XP during rollout');

$scopedPayload = validateProgressPayload([
    'discovered-scoped' => [
        'story_mode' => ['jason' => ['locations/vice-city'], 'lucia' => [], 'shared' => []],
        'gta_online' => ['shared' => ['L104']]
    ]
]);
check(isset($scopedPayload['discovered-scoped']['story_mode']['jason']), 'valid character-scoped progress passes API validation');

$added = 0;
$conflicts = 0;
$characterMerge = mergeProgressValue(
    ['story_mode' => ['jason' => ['locations/vice-city']]],
    ['story_mode' => ['lucia' => ['locations/vice-city']]],
    $added,
    $conflicts,
    'discovered-scoped'
);
check(
    $characterMerge['story_mode']['jason'] === ['locations/vice-city']
        && $characterMerge['story_mode']['lucia'] === ['locations/vice-city'],
    'cloud sync preserves separate Jason and Lucia discovery lists'
);

check(progressionEliteMissionCategory('daily-discover-two') === 'Ontdekken', 'Elite discovery missions map to the discovery category');
check(progressionEliteMissionCategory('weekly-guides-five') === 'Gidsen', 'Elite guide missions map to the guide category');
check(progressionEliteMissionCategory('weekly-collect-ten') === 'Verzamelen', 'Elite collectible missions map to the collection category');
check(progressionEliteMissionCategory('weekly-challenges-three') === 'Challenges', 'Elite challenge missions map to the challenge category');
check(progressionEliteMissionCategory('unknown-mission') === null, 'unknown mission IDs cannot create an Elite category');
check(!progressionEliteEligible(2499, 15, 3), 'Elite requires at least 2500 XP');
check(!progressionEliteEligible(2500, 14, 3), 'Elite requires at least 15 claimed missions');
check(!progressionEliteEligible(2500, 15, 2), 'Elite requires at least 3 mission categories');
check(progressionEliteEligible(2500, 15, 3), 'exact Elite requirements unlock the claim');
check(progressionEliteEligible(9000, 30, 4), 'players beyond every Elite threshold remain eligible');

echo "Player Hub progress and progression tests passed: {$tests} assertions.\\n";

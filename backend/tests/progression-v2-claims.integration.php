<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/ProgressionClaims.php';

use function SocialBoost\PlayerHub\Progression\awardNewProgressClaims;

function expect(bool $condition, string $message): void
{
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

$dbName = getenv('DB_NAME') ?: '';
if ($dbName !== 'sb_playerhub_test') {
    fwrite(STDERR, "Refusing integration test outside disposable sb_playerhub_test.\n");
    exit(2);
}
$pdo = new PDO(
    'mysql:host=' . getenv('DB_HOST') . ';port=' . getenv('DB_PORT') . ';dbname=' . $dbName . ';charset=utf8mb4',
    getenv('DB_USER') ?: '',
    getenv('DB_PASSWORD') ?: '',
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);
$userId = 2; // Isolated from the schema smoke-test fixtures on user 1.

$first = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/vice-city'],
            'lucia' => ['locations/vice-city'],
            'shared' => [],
        ],
        'gta_online' => [
            'shared' => ['locations/vice-city'],
        ],
    ],
];
$pdo->beginTransaction();
$awarded = awardNewProgressClaims($pdo, $userId, [], $first);
$pdo->commit();
expect($awarded === 20, 'same canonical item awards once in Story Mode and once in GTA Online; actual XP=' . $awarded . '; claims=' . json_encode($pdo->query("SELECT game_mode,canonical_id,character_scope,status FROM player_xp_claims ORDER BY id")->fetchAll()));

$counts = $pdo->query("SELECT game_mode,COUNT(*) AS total FROM player_xp_events WHERE user_id=2 AND entity_type='scoped_map_discovery' GROUP BY game_mode")->fetchAll();
$byMode = [];
foreach ($counts as $row) $byMode[$row['game_mode']] = (int)$row['total'];
expect(($byMode['story_mode'] ?? 0) === 1, 'Jason and Lucia share one Story Mode XP event');
expect(($byMode['gta_online'] ?? 0) === 1, 'GTA Online is stored with its real game_mode');

$second = $first;
$pdo->beginTransaction();
$awardedAgain = awardNewProgressClaims($pdo, $userId, [], $second);
$pdo->commit();
expect($awardedAgain === 0, 'repeated sync never awards the same canonical item twice');

$more = [
    'discovered-scoped' => [
        'story_mode' => [
            'jason' => ['locations/mission-a','locations/mission-b','locations/mission-c','locations/mission-d','locations/mission-e'],
            'lucia' => [],
            'shared' => [],
        ],
        'gta_online' => ['shared' => []],
    ],
];
$pdo->beginTransaction();
$awardedUnderCap = awardNewProgressClaims($pdo, $userId, [], $more);
$pdo->commit();
expect($awardedUnderCap === 30, 'daily discovery cap awards only the remaining three slots');
$pending = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND status='pending'")->fetchColumn();
expect($pending === 2, 'claims beyond the daily cap remain durably pending');

$pdo->exec("UPDATE player_xp_events SET period_date=UTC_DATE()-INTERVAL 1 DAY WHERE user_id=2");
$pdo->beginTransaction();
$awardedPending = awardNewProgressClaims($pdo, $userId, [], $more);
$pdo->commit();
expect($awardedPending === 20, 'pending claims are processed on a later day before new candidates');
$pendingAfter = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND status='pending'")->fetchColumn();
expect($pendingAfter === 0, 'all pending claims are marked awarded after capacity becomes available');

$onlineScope = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND game_mode='gta_online' AND character_scope='online' AND status='awarded'")->fetchColumn();
expect($onlineScope === 1, 'GTA Online claim uses the dedicated online character scope');

// A legacy Story Mode discovery must not suppress a new GTA Online claim
// for the same canonical ID: the two game modes have independent XP scopes.
$overlapId = 'locations/legacy-overlap';
$legacyBefore = ['discovered' => [$overlapId]];
$legacyAfter = [
    'discovered' => [$overlapId],
    'discovered-scoped' => [
        'story_mode' => ['jason' => [], 'lucia' => [], 'shared' => []],
        'gta_online' => ['shared' => [$overlapId]],
    ],
];
$pdo->beginTransaction();
$overlapXp = awardNewProgressClaims($pdo, $userId, $legacyBefore, $legacyAfter);
$pdo->commit();
expect($overlapXp === 10, 'legacy Story Mode discovery does not suppress same-ID GTA Online XP');

// Intel missions: tick keys in guide-checks. Seven new Intel items in one day give 6 x 5 XP at most.
$intelBefore = [];
$intelAfter = ['guide-checks' => []];
for ($i = 1; $i <= 7; $i++) $intelAfter['guide-checks']['intel-test-item-' . $i . '-abc'] = 1;
$pdo->beginTransaction();
$intelXp = awardNewProgressClaims($pdo, $userId, $intelBefore, $intelAfter);
$pdo->commit();
expect($intelXp === 30, 'seven Intel ticks award exactly 30 XP (daily limit 6); actual=' . $intelXp);
$pdo->beginTransaction();
$intelAgain = awardNewProgressClaims($pdo, $userId, $intelBefore, $intelAfter);
$pdo->commit();
expect($intelAgain === 0, 'repeating the same Intel ticks never awards XP twice');
$pdo->beginTransaction();
$intelSame = awardNewProgressClaims($pdo, $userId, ['guide-checks' => ['intel-test-item-1-abc' => 1]], ['guide-checks' => ['intel-test-item-1-abc' => 1]]);
$pdo->commit();
expect($intelSame === 0, 'an already known Intel tick awards nothing');

echo "Progression v2 claim integration passed: 11 assertions.\n";

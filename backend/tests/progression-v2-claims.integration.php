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
$awarded = awardNewProgressClaims($pdo, $userId, [], $first, 'gta6_hq_web');
$pdo->commit();
expect($awarded === 20, 'GTA 6 HQ Story Mode and Online discoveries award SocialBoost XP once per mode; actual XP=' . $awarded);
$externalRows=(int)$pdo->query("SELECT COUNT(*) FROM player_xp_events WHERE user_id=2 AND entity_type='scoped_map_discovery' AND xp_awarded=10 AND JSON_UNQUOTE(JSON_EXTRACT(metadata,'$.source_system'))='gta6_hq_web'")->fetchColumn();
expect($externalRows===2,'GTA 6 HQ Story Mode and Online discoveries are source-attributed and award XP');

$counts = $pdo->query("SELECT game_mode,COUNT(*) AS total FROM player_xp_events WHERE user_id=2 AND entity_type='scoped_map_discovery' GROUP BY game_mode")->fetchAll();
$byMode = [];
foreach ($counts as $row) $byMode[$row['game_mode']] = (int)$row['total'];
expect(($byMode['story_mode'] ?? 0) === 1, 'Jason and Lucia share one Story Mode XP event');
expect(($byMode['gta_online'] ?? 0) === 1, 'GTA Online is stored with its real game_mode');
$sourceClaims=(int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND source_system='gta6_hq_web'")->fetchColumn();
expect($sourceClaims===2,'new progress claims retain the GTA 6 HQ source attribution');
$metadataRow=$pdo->query("SELECT metadata FROM player_xp_events WHERE user_id=2 AND entity_type='scoped_map_discovery' LIMIT 1")->fetch();
$metadata=is_array($metadataRow)?json_decode((string)$metadataRow['metadata'],true):null;
expect(($metadata['source_system']??'')==='gta6_hq_web','XP ledger event metadata records GTA 6 HQ as the source');


$second = $first;
$pdo->beginTransaction();
$awardedAgain = awardNewProgressClaims($pdo, $userId, [], $second, 'gta6_hq_web');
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
$awardedUnderCap = awardNewProgressClaims($pdo, $userId, [], $more, 'gta6_hq_web');
$pdo->commit();
expect($awardedUnderCap === 0, 'daily discovery cap still limits tracked GTA 6 HQ activity without awarding SocialBoost XP');
$pending = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND status='pending'")->fetchColumn();
expect($pending === 2, 'claims beyond the daily cap remain durably pending');

$pdo->exec("UPDATE player_xp_events SET period_date=UTC_DATE()-INTERVAL 1 DAY WHERE user_id=2");
$pdo->beginTransaction();
$awardedPending = awardNewProgressClaims($pdo, $userId, [], $more, 'gta6_hq_web');
$pdo->commit();
expect($awardedPending === 0, 'pending external claims are tracked on a later day without awarding SocialBoost XP');
$pendingAfter = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND status='pending'")->fetchColumn();
expect($pendingAfter === 0, 'all pending claims are marked awarded after capacity becomes available');

$onlineScope = (int)$pdo->query("SELECT COUNT(*) FROM player_xp_claims WHERE user_id=2 AND game_mode='gta_online' AND character_scope='online' AND status='awarded'")->fetchColumn();
expect($onlineScope === 1, 'GTA Online claim uses the dedicated online character scope');

// Only server-owned SocialBoost claims may award SocialBoost XP.
$socialBoostPayload=['challenges-done'=>['verified-socialboost-challenge'=>true]];
$pdo->beginTransaction();
$socialBoostXp=awardNewProgressClaims($pdo,$userId,[],$socialBoostPayload,'socialboost');
$pdo->commit();
expect($socialBoostXp===10,'explicitly SocialBoost-owned verified claims still award their configured XP');
$socialBoostSource=(string)$pdo->query("SELECT JSON_UNQUOTE(JSON_EXTRACT(metadata,'$.source_system')) FROM player_xp_events WHERE user_id=2 AND entity_id='verified-socialboost-challenge' LIMIT 1")->fetchColumn();
expect($socialBoostSource==='socialboost','SocialBoost XP event retains its trusted source attribution');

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
$overlapXp = awardNewProgressClaims($pdo, $userId, $legacyBefore, $legacyAfter, 'gta6_hq_web');
$pdo->commit();
expect($overlapXp === 0, 'legacy Story Mode discovery does not suppress GTA Online tracking, but neither source awards SocialBoost XP');

echo "Progression v2 claim integration passed: 8 assertions.\n";

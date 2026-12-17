<?php
declare(strict_types=1);

/**
 * Read-only Player Hub staging schema inventory.
 * This script deliberately refuses every database except sb_playerhub_test.
 * It reads schema metadata and anonymized aggregate counts only; it never returns user IDs,\n * reads progress payload JSON, or writes data.
 */

$configPath = getenv('SB_PLAYERHUB_CONFIG') ?: '';
$realConfigPath = $configPath !== '' ? realpath($configPath) : false;
if (!$realConfigPath || basename($realConfigPath) !== 'config.php'
    || basename(dirname($realConfigPath)) !== 'playerhub'
    || basename(dirname(dirname($realConfigPath))) !== 'private') {
    fwrite(STDERR, "Preflight refused: staging config path is invalid.\n");
    exit(2);
}

$config = require $realConfigPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') {
    fwrite(STDERR, "Preflight refused: database scope is not sb_playerhub_test.\n");
    exit(2);
}

try {
    $pdo = new PDO(
        'mysql:host=' . (string)$db['host'] . ';port=' . (int)$db['port'] . ';dbname=sb_playerhub_test;charset=utf8mb4',
        (string)$db['username'],
        (string)$db['password'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );

    $pdo->exec('SET TRANSACTION READ ONLY');
    $pdo->beginTransaction();

    $server = $pdo->query('SELECT VERSION() AS server_version, DATABASE() AS database_name')->fetch();
    if (($server['database_name'] ?? '') !== 'sb_playerhub_test') {
        throw new RuntimeException('Connected database scope mismatch.');
    }

    $tableQuery = $pdo->prepare(
        'SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ORDER BY TABLE_NAME'
    );
    $tableQuery->execute([
        'users',
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
        'player_xp_claims',
        'player_profiles',
        'player_follows',
        'player_favorites',
        'player_public_shares',
        'player_reports',
        'player_blocks',
        'player_community_rate_limits',
        'player_community_posts',
        'player_community_comments',
        'player_community_reactions',
        'player_community_post_reports',
        'player_elite_unlocks',
    ]);
    $tables = $tableQuery->fetchAll();

    $columnQuery = $pdo->prepare(
        'SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ORDER BY TABLE_NAME, ORDINAL_POSITION'
    );
    $columnQuery->execute([
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
        'player_xp_claims',
        'player_profiles',
        'player_public_shares',
        'player_reports',
        'player_community_posts',
        'player_community_comments',
        'player_community_reactions',
        'player_community_post_reports',
        'player_elite_unlocks',
    ]);
    $columns = $columnQuery->fetchAll();

    $indexQuery = $pdo->prepare(
        'SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME, SUB_PART
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN (?, ?, ?, ?, ?, ?, ?, ?)
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX'
    );
    $indexQuery->execute([
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
        'player_xp_claims',
        'player_profiles',
        'player_public_shares',
        'player_reports',
    ]);
    $indexes = $indexQuery->fetchAll();

    // Aggregates only: no user IDs, payload JSON, email addresses or per-player rows are returned.
    $xpEventSummary = $pdo->query(
        "SELECT COALESCE(JSON_UNQUOTE(JSON_EXTRACT(metadata,'$.source_system')),'legacy_unknown') AS source_system,
                game_mode, event_type, COUNT(*) AS event_count,
                SUM(xp_awarded) AS total_xp, ROUND(AVG(xp_awarded), 2) AS average_xp
         FROM player_xp_events
         GROUP BY source_system, game_mode, event_type
         ORDER BY source_system, game_mode, event_type"
    )->fetchAll();

    $playerXpDistribution = $pdo->query(
        'SELECT COUNT(*) AS players_with_xp,
                COALESCE(MIN(total_xp), 0) AS minimum_total_xp,
                COALESCE(ROUND(AVG(total_xp)), 0) AS average_total_xp,
                COALESCE(MAX(total_xp), 0) AS maximum_total_xp
         FROM (
           SELECT user_id, SUM(xp_awarded) AS total_xp
           FROM player_xp_events
           GROUP BY user_id
         ) AS per_player_totals'
    )->fetch();

    $missionSummary = $pdo->query(
        'SELECT game_mode, COUNT(*) AS mission_records,
                SUM(completed_at IS NOT NULL) AS completed_records,
                COUNT(DISTINCT mission_id) AS distinct_mission_types
         FROM player_missions
         GROUP BY game_mode
         ORDER BY game_mode'
    )->fetchAll();

    $pdo->commit();

    echo json_encode([
        'ok' => true,
        'scope' => 'isolated-staging-only',
        'database' => 'sb_playerhub_test',
        'serverVersion' => (string)($server['server_version'] ?? ''),
        'tables' => $tables,
        'columns' => $columns,
        'indexes' => $indexes,
        'xpEventSummary' => $xpEventSummary,
        'playerXpDistribution' => $playerXpDistribution,
        'missionSummary' => $missionSummary,
        'writesPerformed' => false,
        'playerPayloadsRead' => false,
        'userIdentifiersReturned' => false,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
} catch (Throwable $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Preflight failed. No database changes were performed. Error type: " . get_class($error) . "\n");
    exit(1);
}

<?php
declare(strict_types=1);

/**
 * Read-only Player Hub schema inventory. Defaults to staging; production must be explicit.
 * It reads metadata only; it never reads player payloads or writes data.
 */

$configPath = getenv('SB_PLAYERHUB_CONFIG') ?: '';
$expectedDatabase = $argv[1] ?? 'sb_playerhub_test';
if (!in_array($expectedDatabase, ['sb_playerhub_test', 'sb_playerhub_prod'], true)) {
    fwrite(STDERR, "Preflight refused: expected database is not allowlisted.\n");
    exit(2);
}
$realConfigPath = $configPath !== '' ? realpath($configPath) : false;
if (!$realConfigPath || basename($realConfigPath) !== 'config.php'
    || basename(dirname($realConfigPath)) !== 'playerhub'
    || basename(dirname(dirname($realConfigPath))) !== 'private') {
    fwrite(STDERR, "Preflight refused: staging config path is invalid.\n");
    exit(2);
}

$config = require $realConfigPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== $expectedDatabase) {
    fwrite(STDERR, "Preflight refused: database scope does not match the explicitly requested environment.\n");
    exit(2);
}

try {
    $pdo = new PDO(
        'mysql:host=' . (string)$db['host'] . ';port=' . (int)$db['port'] . ';dbname=' . $expectedDatabase . ';charset=utf8mb4',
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
           AND TABLE_NAME IN (?, ?, ?, ?, ?)
         ORDER BY TABLE_NAME'
    );
    $tableQuery->execute([
        'users',
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
    ]);
    $tables = $tableQuery->fetchAll();

    $columnQuery = $pdo->prepare(
        'SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN (?, ?, ?, ?)
         ORDER BY TABLE_NAME, ORDINAL_POSITION'
    );
    $columnQuery->execute([
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
    ]);
    $columns = $columnQuery->fetchAll();

    $indexQuery = $pdo->prepare(
        'SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME, SUB_PART
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN (?, ?, ?, ?)
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX'
    );
    $indexQuery->execute([
        'player_progress',
        'player_progression',
        'player_xp_events',
        'player_missions',
    ]);
    $indexes = $indexQuery->fetchAll();

    $pdo->commit();

    echo json_encode([
        'ok' => true,
        'scope' => 'isolated-staging-only',
        'database' => 'sb_playerhub_test',
        'serverVersion' => (string)($server['server_version'] ?? ''),
        'tables' => $tables,
        'columns' => $columns,
        'indexes' => $indexes,
        'writesPerformed' => false,
        'playerPayloadsRead' => false,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
} catch (Throwable $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Preflight failed. No database changes were performed. Error type: " . get_class($error) . "\n");
    exit(1);
}

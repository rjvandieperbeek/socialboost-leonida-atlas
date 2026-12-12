<?php
declare(strict_types=1);

/*
 * Applies the additive Phase 4 social graph migration to the isolated staging DB.
 * Usage: php apply_phase4_social_graph.php /path/to/005_phase4_social_graph.sql
 */
$home = rtrim((string)getenv('HOME'), '/');
$configPath = $home . '/private/playerhub/config.php';
$migrationPath = $argv[1] ?? '';
if ($home === '' || !is_file($configPath) || !is_file($migrationPath)) {
    fwrite(STDERR, "Phase 4 migration blocked: required private config or migration file is missing.\n");
    exit(2);
}
$config = require $configPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') {
    fwrite(STDERR, "Phase 4 migration blocked: database scope is not sb_playerhub_test.\n");
    exit(3);
}
try {
    $pdo = new PDO(
        'mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['database'] . ';charset=utf8mb4',
        $db['username'],
        $db['password'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
    );
    $sql = file_get_contents($migrationPath);
    if (!is_string($sql) || trim($sql) === '') throw new RuntimeException('Migration file is empty.');
    $statements = preg_split('/;\\s*(?=\\r?\\n|$)/', $sql);
    foreach ($statements as $statement) {
        $statement = trim($statement);
        if ($statement === '' || str_starts_with($statement, '--')) {
            $lines = preg_split('/\\R/', $statement);
            $lines = array_values(array_filter($lines, static fn($line) => !str_starts_with(trim($line), '--')));
            $statement = trim(implode("\\n", $lines));
        }
        if ($statement !== '') $pdo->exec($statement);
    }
    $required = [
        'player_follows' => ['follower_user_id','followed_user_id','created_at'],
        'player_favorites' => ['user_id','favorite_user_id','created_at']
    ];
    foreach ($required as $table => $columns) {
        $check = $pdo->query('SHOW COLUMNS FROM `' . $table . '`');
        $found = array_column($check->fetchAll(PDO::FETCH_ASSOC), 'Field');
        foreach ($columns as $column) {
            if (!in_array($column, $found, true)) throw new RuntimeException('Schema verification failed for ' . $table . '.' . $column);
        }
    }
    echo "Phase 4 social graph migration applied and verified on sb_playerhub_test.\n";
} catch (Throwable $error) {
    error_log('Phase 4 staging migration failed: ' . get_class($error));
    fwrite(STDERR, "Phase 4 migration failed. Deployment stopped; database credentials and SQL details were not printed.\n");
    exit(4);
}

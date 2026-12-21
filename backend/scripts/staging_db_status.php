<?php
declare(strict_types=1);

/* Read-only status of the isolated Player Hub staging database. Prints counts only: no emails, no hashes, no secrets. */
$home = rtrim((string)getenv('HOME'), '/');
$configPath = $home . '/private/playerhub/config.php';
if ($home === '' || !is_file($configPath)) { fwrite(STDERR, "blocked: private staging config is missing\n"); exit(2); }
$config = require $configPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') { fwrite(STDERR, "blocked: database scope is not sb_playerhub_test\n"); exit(3); }
$pdo = new PDO('mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['database'] . ';charset=utf8mb4', $db['username'], $db['password'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$one = fn(string $sql) => $pdo->query($sql)->fetchColumn();
echo 'server: ' . $one('SELECT VERSION()') . "\n";
$tables = array_map(fn($r) => array_values($r)[0], $pdo->query('SHOW TABLES')->fetchAll());
sort($tables);
echo 'tables (' . count($tables) . '): ' . implode(', ', $tables) . "\n";
$expected = [
  '003_progression_ledger' => ['player_progression', 'player_xp_events', 'player_missions'],
  '004_progression_claims' => ['player_xp_claims'],
  '005_phase4_social_graph' => ['player_follows', 'player_favorites', 'player_blocks'],
];
foreach ($expected as $migration => $list) {
    $missing = array_values(array_diff($list, $tables));
    echo 'migration ' . $migration . ': ' . ($missing ? 'MISSING ' . implode(',', $missing) : 'tables present') . "\n";
}
foreach ($tables as $t) {
    if (!preg_match('/^[a-z0-9_]+$/i', $t)) continue;
    echo 'rows ' . $t . ': ' . $one('SELECT COUNT(*) FROM `' . $t . '`') . "\n";
}
if (in_array('users', $tables, true)) {
    $cols = array_column($pdo->query('SHOW COLUMNS FROM users')->fetchAll(), 'Field');
    echo 'users columns: ' . implode(', ', $cols) . "\n";
    $created = in_array('created_at', $cols, true) ? 'created_at' : null;
    if ($created) {
        echo 'users created last 24h: ' . $one("SELECT COUNT(*) FROM users WHERE $created >= (UTC_TIMESTAMP() - INTERVAL 1 DAY)") . ', last 7d: ' . $one("SELECT COUNT(*) FROM users WHERE $created >= (UTC_TIMESTAMP() - INTERVAL 7 DAY)") . "\n";
    }
    foreach (['email_verified_at', 'verified_at'] as $c) if (in_array($c, $cols, true)) echo 'users verified: ' . $one("SELECT COUNT(*) FROM users WHERE $c IS NOT NULL") . "\n";
}
if (in_array('player_xp_events', $tables, true)) {
    $cols = array_column($pdo->query('SHOW COLUMNS FROM player_xp_events')->fetchAll(), 'Field');
    echo 'xp_events columns: ' . implode(', ', $cols) . "\n";
    foreach (['event_key', 'idempotency_key', 'source_key'] as $k) {
        if (in_array($k, $cols, true)) echo 'xp duplicate ' . $k . ' groups: ' . $one("SELECT COUNT(*) FROM (SELECT $k FROM player_xp_events GROUP BY user_id, $k HAVING COUNT(*) > 1) d") . "\n";
    }
}

// Do the configured owner addresses have an account? (masked, no hashes)
$mask = function ($e) { $e = (string)$e; $p = strpos($e, '@'); return $p === false ? 'id:' . $e : substr($e, 0, 2) . '***' . substr($e, $p); };
foreach (($config['owner']['emails'] ?? []) as $email) {
    $st = $pdo->prepare('SELECT status, email_verified_at IS NOT NULL AS verified FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1');
    $st->execute([(string)$email]);
    $row = $st->fetch();
    echo 'owner ' . $mask($email) . ': ' . ($row ? 'account exists, status=' . $row['status'] . ', verified=' . ($row['verified'] ? 'yes' : 'no') : 'NO ACCOUNT') . "\n";
}
$st = $pdo->query("SELECT COUNT(*) FROM users WHERE LOWER(email) LIKE '%@social-boost.nl'");
echo 'accounts with the hyphen domain @social-boost.nl: ' . $st->fetchColumn() . "\n";

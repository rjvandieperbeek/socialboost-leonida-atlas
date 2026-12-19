<?php
declare(strict_types=1);

/*
 * Verifies real Phase 4 social-graph writes on the isolated staging database.
 * Every inserted row is rolled back; no real player account or relationship is changed.
 * Usage: php verify_phase4_social_graph.php
 */
$home = rtrim((string)getenv('HOME'), '/');
$configPath = $home . '/private/playerhub/config.php';
if ($home === '' || !is_file($configPath)) {
    fwrite(STDERR, "Phase 4 DB verification blocked: private staging config is missing.\n");
    exit(2);
}
$config = require $configPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') {
    fwrite(STDERR, "Phase 4 DB verification blocked: database scope is not sb_playerhub_test.\n");
    exit(3);
}

$pdo = null;
try {
    $pdo = new PDO(
        'mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['database'] . ';charset=utf8mb4',
        $db['username'],
        $db['password'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]
    );

    foreach (['player_follows', 'player_favorites', 'player_blocks'] as $table) {
        $pdo->query('SELECT * FROM ' . $table . ' LIMIT 0');
    }

    $suffix = bin2hex(random_bytes(12));
    $emailA = 'phase4-db-check-a-' . $suffix . '@example.invalid';
    $emailB = 'phase4-db-check-b-' . $suffix . '@example.invalid';
    $passwordHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
    if (!is_string($passwordHash)) throw new RuntimeException('Unable to generate isolated test hash.');

    $pdo->beginTransaction();
    try {
        $createUser = $pdo->prepare("INSERT INTO users (email, password_hash, status) VALUES (?, ?, 'pending_verification')");
        $createUser->execute([$emailA, $passwordHash]);
        $userA = (int)$pdo->lastInsertId();
        $createUser->execute([$emailB, $passwordHash]);
        $userB = (int)$pdo->lastInsertId();
        if ($userA < 1 || $userB < 1 || $userA === $userB) throw new RuntimeException('Isolated test users were not created.');

        $followInsert = $pdo->prepare('INSERT INTO player_follows (follower_user_id, followed_user_id) VALUES (?, ?)');
        $followInsert->execute([$userA, $userB]);
        $followCheck = $pdo->prepare('SELECT COUNT(*) FROM player_follows WHERE follower_user_id=? AND followed_user_id=?');
        $followCheck->execute([$userA, $userB]);
        if ((int)$followCheck->fetchColumn() !== 1) throw new RuntimeException('Follow insert/read round-trip failed.');

        $followDelete = $pdo->prepare('DELETE FROM player_follows WHERE follower_user_id=? AND followed_user_id=?');
        $followDelete->execute([$userA, $userB]);
        $followCheck->execute([$userA, $userB]);
        if ((int)$followCheck->fetchColumn() !== 0) throw new RuntimeException('Follow delete/read round-trip failed.');

        $favoriteInsert = $pdo->prepare('INSERT INTO player_favorites (user_id, favorite_user_id) VALUES (?, ?)');
        $favoriteInsert->execute([$userA, $userB]);
        $favoriteCheck = $pdo->prepare('SELECT COUNT(*) FROM player_favorites WHERE user_id=? AND favorite_user_id=?');
        $favoriteCheck->execute([$userA, $userB]);
        if ((int)$favoriteCheck->fetchColumn() !== 1) throw new RuntimeException('Favorite insert/read round-trip failed.');

        $favoriteDelete = $pdo->prepare('DELETE FROM player_favorites WHERE user_id=? AND favorite_user_id=?');
        $favoriteDelete->execute([$userA, $userB]);
        $favoriteCheck->execute([$userA, $userB]);
        if ((int)$favoriteCheck->fetchColumn() !== 0) throw new RuntimeException('Favorite delete/read round-trip failed.');

        $blockInsert = $pdo->prepare('INSERT INTO player_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)');
        $blockInsert->execute([$userA, $userB]);
        $blockCheck = $pdo->prepare('SELECT COUNT(*) FROM player_blocks WHERE blocker_user_id=? AND blocked_user_id=?');
        $blockCheck->execute([$userA, $userB]);
        if ((int)$blockCheck->fetchColumn() !== 1) throw new RuntimeException('Block insert/read round-trip failed.');

        $blockDelete = $pdo->prepare('DELETE FROM player_blocks WHERE blocker_user_id=? AND blocked_user_id=?');
        $blockDelete->execute([$userA, $userB]);
        $blockCheck->execute([$userA, $userB]);
        if ((int)$blockCheck->fetchColumn() !== 0) throw new RuntimeException('Block delete/read round-trip failed.');
    } finally {
        if ($pdo->inTransaction()) $pdo->rollBack();
    }

    $verifyRollback = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email IN (?, ?)');
    $verifyRollback->execute([$emailA, $emailB]);
    if ((int)$verifyRollback->fetchColumn() !== 0) throw new RuntimeException('Temporary test users were not rolled back.');

    echo "Phase 4 staging database round-trip passed: follows, favorites and blocks insert/read/delete verified; all temporary rows rolled back.\n";
} catch (Throwable $error) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Phase 4 staging DB verification failed: ' . get_class($error));
    fwrite(STDERR, "Phase 4 staging DB verification failed. No credentials or SQL details were printed.\n");
    exit(4);
}

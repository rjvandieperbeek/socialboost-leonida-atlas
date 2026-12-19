<?php
declare(strict_types=1);

/*
 * Real HTTP/API integration check against the isolated staging database.
 * Temporary users, profiles, sessions and social edges are removed in finally.
 * Usage: php verify_phase4_api.php
 */
$home = rtrim((string)getenv('HOME'), '/');
$docroot = $home . '/player-test.socialboost.nl';
$configPath = $home . '/private/playerhub/config.php';
if ($home === '' || basename($docroot) !== 'player-test.socialboost.nl' || !is_dir($docroot) || !is_file($configPath)) {
    fwrite(STDERR, "Phase 4 API verification blocked: staging paths or private config are missing.\\n");
    exit(2);
}
$canonicalDocroot = realpath($docroot);
echo 'Phase 4 API test document-root scope: ' . ($canonicalDocroot && basename($canonicalDocroot) === 'player-test.socialboost.nl' ? 'expected' : 'unexpected') . "\\n";
if ($canonicalDocroot) $docroot = $canonicalDocroot;
/*    fwrite(STDERR, "Phase 4 API verification blocked: staging paths or private config are missing.\n");
    exit(2);
}
$config = require $configPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') {
    fwrite(STDERR, "Phase 4 API verification blocked: database scope is not sb_playerhub_test.\n");
    exit(3);
}

function phase4ApiRequest(int $port, string $method, string $path, string $sessionToken, string $csrf, ?array $payload = null): array {
    $headers = [
        'Accept: application/json',
        'Cookie: sbph_session=' . $sessionToken . '; sbph_csrf=' . $csrf
    ];
    $options = ['method' => $method, 'header' => implode("\r\n", $headers), 'ignore_errors' => true, 'timeout' => 12];
    if ($method !== 'GET') {
        $headers[] = 'Origin: https://player-test.socialboost.nl';
        $headers[] = 'X-CSRF-Token: ' . $csrf;
        $headers[] = 'Content-Type: application/json';
        $options['header'] = implode("\r\n", $headers);
        if ($payload !== null) $options['content'] = json_encode($payload, JSON_THROW_ON_ERROR);
    }
    $context = stream_context_create(['http' => $options]);
    $body = @file_get_contents('http://127.0.0.1:' . $port . $path, false, $context);
    $status = 0;
    foreach (($http_response_header ?? []) as $header) {
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $header, $match)) { $status = (int)$match[1]; break; }
    }
    $data = is_string($body) ? json_decode($body, true) : null;
    return ['status' => $status, 'body' => is_array($data) ? $data : []];
}

$pdo = null;
$server = null;
$routerPath = null;
$logPath = null;
$userA = 0;
$userB = 0;
$exitCode = 0;
$stage = 'initialisatie';
try {
    $pdo = new PDO(
        'mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['database'] . ';charset=utf8mb4',
        $db['username'],
        $db['password'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );

    $suffix = bin2hex(random_bytes(12));
    $emailA = 'phase4-api-a-' . $suffix . '@example.invalid';
    $emailB = 'phase4-api-b-' . $suffix . '@example.invalid';
    $passwordHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
    if (!is_string($passwordHash)) throw new RuntimeException('Unable to generate isolated test hash.');

    $stage = 'testaccounts en sessie voorbereiden';
    $createUser = $pdo->prepare("INSERT INTO users (email, password_hash, status) VALUES (?, ?, 'active')");
    $createUser->execute([$emailA, $passwordHash]);
    $userA = (int)$pdo->lastInsertId();
    $createUser->execute([$emailB, $passwordHash]);
    $userB = (int)$pdo->lastInsertId();
    if ($userA < 1 || $userB < 1 || $userA === $userB) throw new RuntimeException('Temporary API test users were not created.');

    $verifyUser = $pdo->prepare('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?');
    $verifyUser->execute([$userA]);
    $verifyUser->execute([$userB]);

    $createProfile = $pdo->prepare("INSERT INTO player_profiles (user_id, visibility) VALUES (?, 'public')");
    $createProfile->execute([$userA]);
    $createProfile->execute([$userB]);
    $slug = rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
    $updateProfile = $pdo->prepare("UPDATE player_profiles SET public_slug=?, gamertag=?, bio='Temporary Phase 4 API test profile' WHERE user_id=?");
    $updateProfile->execute([$slug, 'Phase4Check' . substr($suffix, 0, 6), $userB]);

    $sessionToken = bin2hex(random_bytes(32));
    $csrf = bin2hex(random_bytes(32));
    $session = $pdo->prepare('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 1 HOUR)');
    $session->execute([$userA, hash('sha256', $sessionToken)]);

    $progressPayload = json_encode(['discovered' => ['locations/vice-city', 'locations/port-gellhorn']], JSON_THROW_ON_ERROR);
    $saveProgress = $pdo->prepare('INSERT INTO player_progress (user_id, schema_version, revision, payload) VALUES (?, 1, 1, ?)');
    $saveProgress->execute([$userA, $progressPayload]);

    $stage = 'lokale testserver starten';
    if (!function_exists('proc_open')) throw new RuntimeException('PHP proc_open is unavailable on this staging host.');
    $socket = @stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if (!$socket) throw new RuntimeException('Unable to allocate a local API test port.');
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $port = (int)substr(strrchr((string)$address, ':'), 1);
    if ($port < 1) throw new RuntimeException('Unable to determine local API test port.');

    $routerPath = tempnam(sys_get_temp_dir(), 'sbph-router-');
    $logPath = tempnam(sys_get_temp_dir(), 'sbph-api-log-');
    if (!$routerPath || !$logPath) throw new RuntimeException('Unable to create temporary API test files.');
    $router = "<?php\n\$_SERVER['DOCUMENT_ROOT'] = " . var_export($docroot, true) . ";\n\$path = parse_url(\$_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';\nif (str_starts_with(\$path, '/api/v1/')) { require \$_SERVER['DOCUMENT_ROOT'] . '/api/v1/index.php'; return true; }\nreturn false;\n";
    if (file_put_contents($routerPath, $router) === false) throw new RuntimeException('Unable to write temporary API router.');

    $descriptors = [0 => ['pipe', 'r'], 1 => ['file', $logPath, 'a'], 2 => ['file', $logPath, 'a']];
    $server = proc_open([PHP_BINARY, '-S', '127.0.0.1:' . $port, '-t', $docroot, $routerPath], $descriptors, $pipes);
    if (!is_resource($server)) throw new RuntimeException('Unable to start isolated local PHP API server.');
    if (isset($pipes[0]) && is_resource($pipes[0])) fclose($pipes[0]);

    $ready = false;
    for ($attempt = 0; $attempt < 50; $attempt++) {
        $probe = @fsockopen('127.0.0.1', $port, $probeErrno, $probeErrstr, 0.2);
        if ($probe) { fclose($probe); $ready = true; break; }
        usleep(100000);
    }
    if (!$ready) throw new RuntimeException('Isolated local API server did not become ready.');

    $stage = 'sessie-authenticatie controleren';
    $sessionCheck = phase4ApiRequest($port, 'GET', '/api/v1/session', $sessionToken, $csrf);
    if ($sessionCheck['status'] !== 200 || ($sessionCheck['body']['data']['authenticated'] ?? false) !== true) {
        $sessionCode = (string)($sessionCheck['body']['error']['code'] ?? 'NO_JSON_ERROR');
        error_log('Phase 4 API session diagnostic: HTTP ' . $sessionCheck['status'] . ' code ' . preg_replace('/[^A-Z0-9_]/', '', $sessionCode));
        throw new RuntimeException('Real API test session was not authenticated.');
    }

    $stage = 'openbare spelers zoeken';
    $playerSearch = phase4ApiRequest($port, 'GET', '/api/v1/community/players?q=Phase4Check', $sessionToken, $csrf);
    $searchRows = $playerSearch['body']['data']['players'] ?? [];
    if ($playerSearch['status'] !== 200 || !in_array($slug, array_column($searchRows, 'publicSlug'), true)) {
        $apiCode = (string)($playerSearch['body']['error']['code'] ?? 'NO_JSON_ERROR');
        $apiMessage = (string)($playerSearch['body']['error']['message'] ?? 'No JSON error message');
        error_log('Phase 4 public search diagnostic: HTTP ' . $playerSearch['status'] . ' code ' . preg_replace('/[^A-Z0-9_]/', '', $apiCode) . ' message ' . substr(preg_replace('/[\\r\\n]+/', ' ', $apiMessage), 0, 160));
        throw new RuntimeException('Real API public player search failed.');
    }

    $stage = 'speler blokkeren';
    $block = phase4ApiRequest($port, 'POST', '/api/v1/community/blocks', $sessionToken, $csrf, ['publicSlug' => $slug]);
    if ($block['status'] !== 200 || ($block['body']['data']['blocked'] ?? false) !== true) throw new RuntimeException('Real API block creation failed.');

    $stage = 'blokkeerlijst lezen';
    $blocks = phase4ApiRequest($port, 'GET', '/api/v1/community/blocks', $sessionToken, $csrf);
    $blockRows = $blocks['body']['data']['blocks'] ?? [];
    if ($blocks['status'] !== 200 || !in_array($slug, array_column($blockRows, 'public_slug'), true)) throw new RuntimeException('Real API block list did not return the saved profile.');

    $stage = 'speler deblokkeren';
    $unblock = phase4ApiRequest($port, 'DELETE', '/api/v1/community/blocks/' . $slug, $sessionToken, $csrf);
    if ($unblock['status'] !== 200 || ($unblock['body']['data']['unblocked'] ?? false) !== true) throw new RuntimeException('Real API block removal failed.');

    $stage = 'profielprivacy opslaan';
    $privacy = phase4ApiRequest($port, 'PUT', '/api/v1/profile/privacy', $sessionToken, $csrf, ['visibility' => 'public', 'statsVisibility' => ['xp', 'discoveries']]);
    if ($privacy['status'] !== 200 || ($privacy['body']['data']['saved'] ?? false) !== true) throw new RuntimeException('Real API profile privacy update failed.');

    $stage = 'speler volgen';
    $follow = phase4ApiRequest($port, 'POST', '/api/v1/community/follows', $sessionToken, $csrf, ['publicSlug' => $slug]);
    if ($follow['status'] !== 200 || ($follow['body']['data']['following'] ?? false) !== true) throw new RuntimeException('Real API follow creation failed.');

    $stage = 'volglijst lezen';
    $following = phase4ApiRequest($port, 'GET', '/api/v1/community/follows', $sessionToken, $csrf);
    $followingRows = $following['body']['data']['players'] ?? [];
    if ($following['status'] !== 200 || !in_array($slug, array_column($followingRows, 'public_slug'), true)) throw new RuntimeException('Real API follow list did not return the saved profile.');

    $stage = 'favoriet opslaan';
    $favorite = phase4ApiRequest($port, 'POST', '/api/v1/community/favorites', $sessionToken, $csrf, ['publicSlug' => $slug]);
    if ($favorite['status'] !== 200 || ($favorite['body']['data']['favorite'] ?? false) !== true) throw new RuntimeException('Real API favorite creation failed.');

    $stage = 'favorietenlijst lezen';
    $favorites = phase4ApiRequest($port, 'GET', '/api/v1/community/favorites', $sessionToken, $csrf);
    $favoriteRows = $favorites['body']['data']['players'] ?? [];
    if ($favorites['status'] !== 200 || !in_array($slug, array_column($favoriteRows, 'public_slug'), true)) throw new RuntimeException('Real API favorite list did not return the saved profile.');

    $stage = 'volgen ongedaan maken';
    $unfollow = phase4ApiRequest($port, 'DELETE', '/api/v1/community/follows/' . $slug, $sessionToken, $csrf);
    if ($unfollow['status'] !== 200 || ($unfollow['body']['data']['changed'] ?? false) !== true) throw new RuntimeException('Real API follow removal failed.');

    $stage = 'favoriet verwijderen';
    $unfavorite = phase4ApiRequest($port, 'DELETE', '/api/v1/community/favorites/' . $slug, $sessionToken, $csrf);
    if ($unfavorite['status'] !== 200 || ($unfavorite['body']['data']['changed'] ?? false) !== true) throw new RuntimeException('Real API favorite removal failed.');

    $stage = 'collectie indienen';
    $sharePayload = [
        'resourceType' => 'collection',
        'resourceId' => 'collection:phase4-test-' . $suffix,
        'title' => 'Phase 4 database test collection',
        'items' => [
            ['id' => 'locations/vice-city', 'label' => 'Vice City', 'category' => 'Locatie'],
            ['id' => 'locations/port-gellhorn', 'label' => 'Port Gellhorn', 'category' => 'Locatie']
        ]
    ];
    $share = phase4ApiRequest($port, 'POST', '/api/v1/community/shares', $sessionToken, $csrf, $sharePayload);
    if ($share['status'] !== 202 || ($share['body']['data']['status'] ?? '') !== 'pending') throw new RuntimeException('Real API collection submission failed.');

    $stage = 'eigen inzendingen lezen';
    $mine = phase4ApiRequest($port, 'GET', '/api/v1/community/shares/mine', $sessionToken, $csrf);
    $shareRows = $mine['body']['data']['shares'] ?? [];
    $savedShare = null;
    foreach ($shareRows as $row) {
        if (($row['title'] ?? '') === $sharePayload['title']) { $savedShare = $row; break; }
    }
    if ($mine['status'] !== 200 || !is_array($savedShare) || (int)($savedShare['id'] ?? 0) < 1) throw new RuntimeException('Real API share list did not return the saved collection.');

    $stage = 'inzending intrekken';
    $revoke = phase4ApiRequest($port, 'DELETE', '/api/v1/community/shares/' . (int)$savedShare['id'], $sessionToken, $csrf);
    if ($revoke['status'] !== 200 || ($revoke['body']['data']['revoked'] ?? false) !== true) throw new RuntimeException('Real API share revocation failed.');

    $stage = 'intrekking controleren';
    $mineAfterRevoke = phase4ApiRequest($port, 'GET', '/api/v1/community/shares/mine', $sessionToken, $csrf);
    $revokedRow = null;
    foreach (($mineAfterRevoke['body']['data']['shares'] ?? []) as $row) {
        if ((int)($row['id'] ?? 0) === (int)$savedShare['id']) { $revokedRow = $row; break; }
    }
    if (($revokedRow['status'] ?? '') !== 'revoked') throw new RuntimeException('Real API revoked share status was not persisted.');

    echo "Phase 4 staging API integration passed: player search, block/unblock, profile privacy, follow/favorite create-list-delete and collection submit-list-revoke verified against MySQL.\n";
} catch (Throwable $error) {
    error_log('Phase 4 staging API integration failed at ' . $stage . ': ' . get_class($error));
    fwrite(STDERR, 'Phase 4 staging API integration failed at ' . $stage . ". No credentials or SQL details were printed.\\n");
    $exitCode = 4;
} finally {
    if (is_resource($server)) {
        proc_terminate($server);
        proc_close($server);
    }
    if ($pdo instanceof PDO && ($userA > 0 || $userB > 0)) {
        try {
            $ids = array_values(array_filter([$userA, $userB], static fn(int $id): bool => $id > 0));
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $pdo->beginTransaction();
            foreach ([
                'DELETE FROM player_follows WHERE follower_user_id IN (' . $marks . ') OR followed_user_id IN (' . $marks . ')' => array_merge($ids,$ids),
                'DELETE FROM player_favorites WHERE user_id IN (' . $marks . ') OR favorite_user_id IN (' . $marks . ')' => array_merge($ids,$ids),
                'DELETE FROM player_public_shares WHERE owner_user_id IN (' . $marks . ')' => $ids,
                'DELETE FROM player_community_rate_limits WHERE user_id IN (' . $marks . ')' => $ids,
                'DELETE FROM player_progress WHERE user_id IN (' . $marks . ')' => $ids,
                'DELETE FROM sessions WHERE user_id IN (' . $marks . ')' => $ids,
                'DELETE FROM player_profiles WHERE user_id IN (' . $marks . ')' => $ids,
                'DELETE FROM users WHERE id IN (' . $marks . ')' => $ids
            ] as $sql => $params) {
                $statement = $pdo->prepare($sql);
                $statement->execute($params);
            }
            $pdo->commit();
        } catch (Throwable $cleanupError) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            error_log('Phase 4 staging API cleanup failed: ' . get_class($cleanupError));
            fwrite(STDERR, "WARNING: Temporary Phase 4 API test data cleanup needs attention.\n");
        }
    }
    if (is_string($routerPath) && is_file($routerPath)) @unlink($routerPath);
    if (is_string($logPath) && is_file($logPath)) @unlink($logPath);
}
if ($exitCode !== 0) exit($exitCode);

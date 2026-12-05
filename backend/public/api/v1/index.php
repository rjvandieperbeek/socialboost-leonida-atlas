<?php
declare(strict_types=1);

/*
 * SocialBoost Player Hub API — staging foundation.
 * Config is deliberately outside the web root: ~/private/playerhub/config.php
 * Routes: GET /api/v1/session, POST /api/v1/login, POST /api/v1/logout
 */
const SB_ALLOWED_ORIGIN = 'https://player-test.socialboost.nl';
const SB_SESSION_COOKIE = 'sbph_session';
const SB_CSRF_COOKIE = 'sbph_csrf';
const SB_SESSION_SECONDS = 2592000;
const SB_MAX_BODY = 16384;

function respond(int $status, array $body): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(int $status, string $code, string $message): never {
    respond($status, ['ok' => false, 'error' => ['code' => $code, 'message' => $message]]);
}
function cookieOptions(int $expires): array {
    return ['expires' => $expires, 'path' => '/api/v1', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict'];
}
function csrfCookieOptions(int $expires): array {
    return ['expires' => $expires, 'path' => '/api/v1', 'secure' => true, 'httponly' => false, 'samesite' => 'Strict'];
}
function db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    // The staging document root is a sibling of the private account directory.
    $documentRoot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    if (!$documentRoot || basename($documentRoot) !== 'player-test.socialboost.nl') {
        fail(500, 'HOST_SCOPE_INVALID', 'API host scope check failed.');
    }
    $configPath = dirname($documentRoot) . '/private/playerhub/config.php';
    if (!is_file($configPath)) fail(500, 'CONFIG_UNAVAILABLE', 'API configuration is unavailable.');
    $config = require $configPath;
    $d = $config['db'] ?? [];
    if (($d['database'] ?? '') !== 'sb_playerhub_test') fail(500, 'DATABASE_SCOPE_INVALID', 'API database scope check failed.');
    try {
        $pdo = new PDO(
            'mysql:host=' . $d['host'] . ';port=' . $d['port'] . ';dbname=' . $d['database'] . ';charset=utf8mb4',
            $d['username'], $d['password'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
        return $pdo;
    } catch (Throwable $e) {
        error_log('Player Hub API database connection failed.');
        fail(503, 'DATABASE_UNAVAILABLE', 'The account service is temporarily unavailable.');
    }
}
function requireOrigin(): void {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== SB_ALLOWED_ORIGIN) fail(403, 'ORIGIN_REJECTED', 'Request origin was not accepted.');
}
function requireCsrf(): void {
    requireOrigin();
    $cookie = $_COOKIE[SB_CSRF_COOKIE] ?? '';
    $header = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($cookie) || !is_string($header) || $cookie === '' || !hash_equals($cookie, $header)) {
        fail(403, 'CSRF_REJECTED', 'Security token is missing or invalid. Refresh and try again.');
    }
}
function requestJson(): array {
    $length = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > SB_MAX_BODY) fail(413, 'REQUEST_TOO_LARGE', 'Request is too large.');
    $raw = file_get_contents('php://input', false, null, 0, SB_MAX_BODY + 1);
    if ($raw === false || strlen($raw) > SB_MAX_BODY) fail(413, 'REQUEST_TOO_LARGE', 'Request is too large.');
    $data = json_decode($raw, true);
    if (!is_array($data)) fail(400, 'INVALID_JSON', 'A valid JSON object is required.');
    return $data;
}
function currentUser(PDO $pdo): ?array {
    $token = $_COOKIE[SB_SESSION_COOKIE] ?? '';
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) return null;
    $q = $pdo->prepare('SELECT u.id, u.email, u.status, u.email_verified_at, s.id AS session_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP() LIMIT 1');
    $q->execute([hash('sha256', $token)]);
    $user = $q->fetch();
    return $user ?: null;
}
function routePath(): string {
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    return rtrim($path, '/');
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = routePath();
$pdo = db();

if ($method === 'GET' && $path === '/api/v1/session') {
    $csrf = $_COOKIE[SB_CSRF_COOKIE] ?? '';
    if (!is_string($csrf) || !preg_match('/^[a-f0-9]{64}$/', $csrf)) {
        $csrf = bin2hex(random_bytes(32));
        setcookie(SB_CSRF_COOKIE, $csrf, csrfCookieOptions(time() + SB_SESSION_SECONDS));
    }
    $user = currentUser($pdo);
    if ($user) {
        $touch = $pdo->prepare('UPDATE sessions SET last_seen_at=UTC_TIMESTAMP() WHERE id=?');
        $touch->execute([$user['session_id']]);
    }
    respond(200, ['ok' => true, 'data' => [
        'authenticated' => (bool)$user,
        'user' => $user ? ['id' => (string)$user['id'], 'email' => $user['email'], 'emailVerified' => (bool)$user['email_verified_at']] : null,
        'csrfToken' => $csrf
    ]]);
}

if ($method === 'POST' && $path === '/api/v1/login') {
    requireCsrf();
    $data = requestJson();
    $email = strtolower(trim((string)($data['email'] ?? '')));
    $password = (string)($data['password'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254 || $password === '' || strlen($password) > 1024) {
        fail(400, 'INVALID_CREDENTIALS_FORMAT', 'Enter a valid email address and password.');
    }
    $identifierHash = hash('sha256', $email);
    $networkHash = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $limit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE identifier_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $limit->execute([$identifierHash]);
    $count = (int)$limit->fetchColumn();
    $networkLimit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE network_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $networkLimit->execute([$networkHash]);
    if ($count >= 8 || (int)$networkLimit->fetchColumn() >= 30) fail(429, 'LOGIN_RATE_LIMITED', 'Too many attempts. Please wait and try again.');
    $q = $pdo->prepare('SELECT id, email, password_hash, status, email_verified_at FROM users WHERE email=? LIMIT 1');
    $q->execute([$email]);
    $user = $q->fetch();
    $valid = $user && $user['status'] === 'active' && $user['email_verified_at'] !== null && password_verify($password, $user['password_hash']);
    $log = $pdo->prepare('INSERT INTO login_attempts (identifier_hash, network_hash, succeeded) VALUES (?, ?, ?)');
    $log->execute([$identifierHash, $networkHash, $valid ? 1 : 0]);
    if (!$valid) fail(401, 'LOGIN_FAILED', 'Email address or password is incorrect.');
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = $pdo->prepare('UPDATE users SET password_hash=? WHERE id=?');
        $rehash->execute([password_hash($password, PASSWORD_DEFAULT), $user['id']]);
    }
    $pdo->beginTransaction();
    try {
        $revoke = $pdo->prepare('UPDATE sessions SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL');
        $revoke->execute([$user['id']]);
        $token = bin2hex(random_bytes(32));
        $insert = $pdo->prepare('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 30 DAY)');
        $insert->execute([$user['id'], hash('sha256', $token)]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Player Hub API session creation failed.');
        fail(500, 'LOGIN_UNAVAILABLE', 'Sign-in could not be completed.');
    }
    setcookie(SB_SESSION_COOKIE, $token, cookieOptions(time() + SB_SESSION_SECONDS));
    respond(200, ['ok' => true, 'data' => ['authenticated' => true, 'user' => ['id' => (string)$user['id'], 'email' => $user['email'], 'emailVerified' => true]]]);
}

if ($method === 'POST' && $path === '/api/v1/logout') {
    requireCsrf();
    $user = currentUser($pdo);
    if ($user) {
        $revoke = $pdo->prepare('UPDATE sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=?');
        $revoke->execute([$user['session_id']]);
    }
    setcookie(SB_SESSION_COOKIE, '', cookieOptions(time() - 3600));
    respond(200, ['ok' => true, 'data' => ['authenticated' => false]]);
}

header('Allow: GET, POST');
fail(404, 'NOT_FOUND', 'API endpoint not found.');

<?php
declare(strict_types=1);

use function SocialBoost\PlayerHub\Map\buildScopedDiscoveryXpIdentity;
use function SocialBoost\PlayerHub\Progression\awardNewProgressClaims;

$privateLibraryDir = defined('SB_PLAYERHUB_TESTING')
    ? dirname(__DIR__, 3) . '/lib'
    : dirname(realpath($_SERVER['DOCUMENT_ROOT'] ?? '') ?: '') . '/private/playerhub/lib';
require_once $privateLibraryDir . '/MapIdentityAdapter.php';
require_once $privateLibraryDir . '/CommunityDiscussions.php';
require_once $privateLibraryDir . '/LeonidaElite.php';
require_once $privateLibraryDir . '/ProgressionClaims.php';

/*
 * SocialBoost Player Hub API — staging foundation.
 * Config is deliberately outside the web root: ~/private/playerhub/config.php
 * Routes: GET /api/v1/session, POST /api/v1/login, POST /api/v1/logout
 */
const SB_ALLOWED_ORIGIN = 'https://player-test.socialboost.nl';
const SB_SESSION_COOKIE = 'sbph_session';
const SB_CSRF_COOKIE = 'sbph_csrf';
const SB_SESSION_SECONDS = 2592000;
const SB_MAX_BODY = 262144;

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

function appConfig(): array {
    $documentRoot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    if (!$documentRoot || basename($documentRoot) !== 'player-test.socialboost.nl') {
        fail(500, 'HOST_SCOPE_INVALID', 'API host scope check failed.');
    }
    $configPath = dirname($documentRoot) . '/private/playerhub/config.php';
    if (!is_file($configPath)) fail(500, 'CONFIG_UNAVAILABLE', 'API configuration is unavailable.');
    $config = require $configPath;
    return is_array($config) ? $config : [];
}
function smtpRead($socket, array $expected, string $stage = 'command'): bool {
    $response = '';
    while (($line = fgets($socket, 515)) !== false) {
        $response .= $line;
        if (strlen($line) < 4 || $line[3] === ' ') break;
    }
    $code = (int)substr($response, 0, 3);
    if (!in_array($code, $expected, true)) {
        error_log('Player Hub SMTP transport rejected a command. SMTP_STAGE=' . preg_replace('/[^a-z0-9_]/i', '', $stage) . ' SMTP_CODE=' . $code);
        return false;
    }
    return true;
}
function smtpCommand($socket, string $command, array $expected, string $stage = 'command'): bool {
    if (fwrite($socket, $command . "\r\n") === false) {
        error_log('Player Hub SMTP transport write failed. SMTP_STAGE=' . preg_replace('/[^a-z0-9_]/i', '', $stage));
        return false;
    }
    return smtpRead($socket, $expected, $stage);
}
function smtpConfigured(array $config): bool {
    $mail = $config['mail'] ?? [];
    $smtp = $mail['smtp'] ?? [];
    return !empty($mail['enabled'])
        && filter_var((string)($mail['from'] ?? ''), FILTER_VALIDATE_EMAIL) !== false
        && trim((string)($smtp['host'] ?? '')) !== ''
        && in_array((int)($smtp['port'] ?? 0), [465,587], true)
        && in_array(strtolower((string)($smtp['encryption'] ?? '')), ['ssl','tls'], true)
        && trim((string)($smtp['username'] ?? '')) !== ''
        && (string)($smtp['password'] ?? '') !== '';
}
function sendSmtpEmail(string $email, string $subject, string $body, array $config): bool {
    $mail = $config['mail'] ?? [];
    $smtp = $mail['smtp'] ?? [];
    $host = trim((string)($smtp['host'] ?? ''));
    $port = (int)($smtp['port'] ?? 465);
    $encryption = strtolower((string)($smtp['encryption'] ?? 'ssl'));
    $username = (string)($smtp['username'] ?? '');
    $password = (string)($smtp['password'] ?? '');
    $from = (string)($mail['from'] ?? '');
    if (empty($mail['enabled']) || !filter_var($from, FILTER_VALIDATE_EMAIL) || $host === '' || !in_array($port,[465,587],true) || !in_array($encryption,['ssl','tls'],true) || $username === '' || $password === '') return false;
    $target = ($encryption === 'ssl' ? 'ssl://' : '') . $host . ':' . $port;
    $socket = @stream_socket_client($target, $errno, $errstr, 12, STREAM_CLIENT_CONNECT);
    if (!$socket) {
        error_log('Player Hub SMTP connection failed. ERRNO=' . (int)$errno);
        return false;
    }
    stream_set_timeout($socket, 12);
    try {
        if (!smtpRead($socket,[220],'greeting')) return false;
        $hello = preg_replace('/[^A-Za-z0-9.-]/','', (string)($_SERVER['HTTP_HOST'] ?? 'socialboost.nl')) ?: 'socialboost.nl';
        if (!smtpCommand($socket,'EHLO '.$hello,[250],'ehlo')) return false;
        if ($encryption === 'tls') {
            if (!smtpCommand($socket,'STARTTLS',[220],'starttls')) return false;
            if (!stream_socket_enable_crypto($socket,true,STREAM_CRYPTO_METHOD_TLS_CLIENT)) return false;
            if (!smtpCommand($socket,'EHLO '.$hello,[250])) return false;
        }
        if (!smtpCommand($socket,'AUTH LOGIN',[334],'auth_login') || !smtpCommand($socket,base64_encode($username),[334],'auth_username') || !smtpCommand($socket,base64_encode($password),[235],'auth_password')) return false;
        if (!smtpCommand($socket,'MAIL FROM:<'.$from.'>',[250],'mail_from') || !smtpCommand($socket,'RCPT TO:<'.$email.'>',[250,251],'recipient') || !smtpCommand($socket,'DATA',[354],'data_begin')) return false;
        $encodedSubject = '=?UTF-8?B?'.base64_encode($subject).'?=';
        $headers = "From: SocialBoost Player Hub <".$from.">\r\n";
        $headers .= "To: <".$email.">\r\nSubject: ".$encodedSubject."\r\n";
        $headers .= "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n";
        $message = $headers."\r\n".str_replace(["\r\n","\r"],"\n",$body);
        $message = preg_replace('/\n\./', "\n..", $message);
        if (fwrite($socket, str_replace("\n","\r\n",$message)."\r\n.\r\n") === false || !smtpRead($socket,[250],'message_data')) return false;
        smtpCommand($socket,'QUIT',[221],'quit');
        error_log('Player Hub SMTP server accepted the verification message for transport. SMTP_STAGE=message_data SMTP_CODE=250');
        return true;
    } catch (Throwable $e) {
        error_log('Player Hub SMTP transport failed. SMTP_STAGE=exception TYPE='.get_class($e));
        return false;
    } finally {
        fclose($socket);
    }
}
function sendVerificationEmail(string $email, string $token, array $config): bool {
    $url = SB_ALLOWED_ORIGIN . '/#/players?account=verify&token=' . rawurlencode($token);
    $body = "Welkom bij SocialBoost Player Hub!\n\nBevestig je e-mailadres via deze link (24 uur geldig):\n" . $url . "\n\nHeb je dit account niet aangemaakt? Dan kun je deze e-mail negeren.";
    return sendSmtpEmail($email, 'Bevestig je SocialBoost Player Hub-account', $body, $config);
}
function sendPasswordResetEmail(string $email, string $token, array $config): bool {
    $url = SB_ALLOWED_ORIGIN . '/#/players?account=reset-password&token=' . rawurlencode($token);
    $body = "We hebben een verzoek ontvangen om het wachtwoord van je SocialBoost Player Hub-account opnieuw in te stellen.\n\nGebruik deze link binnen 60 minuten:\n" . $url . "\n\nHeb je dit niet aangevraagd? Dan kun je deze e-mail negeren. Je wachtwoord blijft ongewijzigd.";
    return sendSmtpEmail($email, 'Wachtwoord opnieuw instellen — SocialBoost Player Hub', $body, $config);
}
function requireUser(PDO $pdo): array {
    $user = currentUser($pdo);
    if (!$user || $user['status'] !== 'active' || !$user['email_verified_at']) {
        fail(401, 'AUTHENTICATION_REQUIRED', 'Log in om deze functie te gebruiken.');
    }
    return $user;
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
        $sqlState = (string)$e->getCode();
        $safeMessage = preg_replace('/(password|passwd|pwd)\\s*[=:]\\s*[^\\s;]+/i', '$1=[redacted]', $e->getMessage());
        $safeMessage = str_replace(["\\r", "\\n"], ' ', (string)$safeMessage);
        $logLine = gmdate('c') . ' Player Hub API database connection failed. SQLSTATE=' . $sqlState . ' ERROR=' . substr($safeMessage, 0, 500) . PHP_EOL;
        // Store diagnostics outside the public document root; never expose them through an API response.
        $privateLog = dirname($documentRoot) . '/private/playerhub/database-errors.log';
        $written = @file_put_contents($privateLog, $logLine, FILE_APPEND | LOCK_EX);
        if ($written !== false) {
            @chmod($privateLog, 0600);
        } else {
            error_log('Player Hub API database connection failed; private diagnostic log could not be written. SQLSTATE=' . $sqlState);
        }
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

function progressAllowedParts(): array {
    return ['favourites','favourite-pins','collections','discovered','discovered-scoped','collectible-ticks','guide-checks','routes','journal','weapon-locker','garage','trophies-earned','cheats-done','challenges-done','map-markers'];
}
function validateProgressPayload(array $payload): array {
    $allowed = progressAllowedParts();
    $clean = [];
    foreach ($payload as $key => $value) {
        if (!is_string($key) || !in_array($key, $allowed, true)) fail(400, 'INVALID_PROGRESS_PART', 'Een onderdeel van de voortgang is niet toegestaan.');
        if (!is_array($value)) fail(400, 'INVALID_PROGRESS_DATA', 'Voortgang moet uit geldige lijsten of objecten bestaan.');
        $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        if ($encoded === false || strlen($encoded) > 65536) fail(413, 'PROGRESS_PART_TOO_LARGE', 'Een onderdeel van de voortgang is te groot.');
        if (count($value) > 5000) fail(413, 'PROGRESS_PART_TOO_LARGE', 'Een onderdeel bevat te veel records.');
        if ($key === 'discovered-scoped') {
            $allowedScopes = ['story_mode', 'gta_online'];
            $allowedCharacters = ['jason', 'lucia', 'shared'];
            if (array_is_list($value)) fail(400, 'INVALID_SCOPED_DISCOVERIES', 'Karakterontdekkingen hebben een ongeldige structuur.');
            foreach ($value as $scope => $characters) {
                if (!in_array($scope, $allowedScopes, true) || !is_array($characters) || array_is_list($characters)) {
                    fail(400, 'INVALID_SCOPED_DISCOVERIES', 'De spelmodus of karakterindeling is ongeldig.');
                }
                foreach ($characters as $character => $ids) {
                    if (!in_array($character, $allowedCharacters, true) || !is_array($ids) || !array_is_list($ids)) {
                        fail(400, 'INVALID_SCOPED_DISCOVERIES', 'De ontdekkingen per karakter hebben een ongeldig formaat.');
                    }
                    foreach ($ids as $id) {
                        if (!is_string($id) || $id === '' || strlen($id) > 191
                            || !preg_match('~^(?!.*(?:^|/)\.\.(?:/|$))[A-Za-z0-9._:-]+(?:/[A-Za-z0-9._:-]+)*$~D', $id)) {
                            fail(400, 'INVALID_SCOPED_DISCOVERY_ID', 'Een canonieke ontdekking-ID is ongeldig.');
                        }
                    }
                }
            }
        }
        $clean[$key] = $value;
    }
    if (!$clean) fail(400, 'EMPTY_PROGRESS', 'Er zijn geen voortgangsgegevens geselecteerd.');
    return $clean;
}
function mergeProgressValue($server, $local, int &$added, int &$conflicts, string $part = '') {
    if (is_array($server) && is_array($local)) {
        $serverIsList = array_is_list($server);
        $localIsList = array_is_list($local);
        if ($serverIsList && $localIsList) {
            $merged = $server;
            $known = [];
            $journalIds = [];
            foreach ($server as $item) {
                $fingerprint = hash('sha256', serialize($item));
                $known[$fingerprint] = true;
                if ($part === 'journal' && is_array($item) && isset($item['id']) && is_string($item['id']) && $item['id'] !== '') {
                    $journalIds[$item['id']] = $item;
                }
            }
            foreach ($local as $item) {
                if ($part === 'journal' && is_array($item) && isset($item['id']) && is_string($item['id']) && $item['id'] !== '') {
                    $id = $item['id'];
                    if (array_key_exists($id, $journalIds)) {
                        if ($journalIds[$id] !== $item) $conflicts++;
                        continue; // Same journal identity: account version wins.
                    }
                    $merged[] = $item;
                    $journalIds[$id] = $item;
                    $added++;
                    continue;
                }
                $fingerprint = hash('sha256', serialize($item));
                if (!isset($known[$fingerprint])) { $merged[] = $item; $known[$fingerprint] = true; $added++; }
            }
            return $merged;
        }
        if (!$serverIsList && !$localIsList) {
            $merged = $server;
            foreach ($local as $key => $value) {
                if (!array_key_exists($key, $merged)) { $merged[$key] = $value; $added++; }
                else $merged[$key] = mergeProgressValue($merged[$key], $value, $added, $conflicts, $part);
            }
            return $merged;
        }
    }
    if ($server === $local) return $server;
    $conflicts++;
    return $server; // Existing account data wins; local data is never silently destructive.
}
function progressItemCount($value): int {
    if (!is_array($value)) return 0;
    // Count top-level records/keys, not every field inside a record.
    // A journal entry is one record even though it contains several fields.
    return count($value);
}


function base64UrlDecode(string $value): string {
    $decoded = base64_decode(strtr($value, '-_', '+/') . str_repeat('=', (4 - strlen($value) % 4) % 4), true);
    if ($decoded === false) fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified.');
    return $decoded;
}
function derLength(int $length): string {
    if ($length < 0x80) return chr($length);
    $bytes = '';
    while ($length > 0) {
        $bytes = chr($length & 0xff) . $bytes;
        $length >>= 8;
    }
    return chr(0x80 | strlen($bytes)) . $bytes;
}
function derElement(int $tag, string $value): string {
    return chr($tag) . derLength(strlen($value)) . $value;
}
function derInteger(string $value): string {
    $value = ltrim($value, "\0");
    if ($value === '') $value = "\0";
    if ((ord($value[0]) & 0x80) !== 0) $value = "\0" . $value;
    return derElement(0x02, $value);
}
function googleJwkPublicKey(array $key) {
    if (($key['kty'] ?? '') !== 'RSA' || empty($key['n']) || empty($key['e'])) return false;
    $modulus = base64UrlDecode((string)$key['n']);
    $exponent = base64UrlDecode((string)$key['e']);
    $rsaPublicKey = derElement(0x30, derInteger($modulus) . derInteger($exponent));
    $algorithm = hex2bin('300d06092a864886f70d0101010500');
    if ($algorithm === false) return false;
    $subjectPublicKeyInfo = derElement(0x30, $algorithm . derElement(0x03, "\0" . $rsaPublicKey));
    $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($subjectPublicKeyInfo), 64, "\n") . "-----END PUBLIC KEY-----\n";
    return openssl_pkey_get_public($pem);
}
function verifyGoogleCredential(string $jwt, string $clientId): array {
    if ($clientId === '' || strlen($jwt) > 12000) fail(503, 'GOOGLE_SIGNIN_NOT_CONFIGURED', 'Google sign-in is not configured yet.');
    $parts = explode('.', $jwt);
    if (count($parts) !== 3) fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified.');
    $header = json_decode(base64UrlDecode($parts[0]), true);
    $claims = json_decode(base64UrlDecode($parts[1]), true);
    if (!is_array($header) || !is_array($claims) || ($header['alg'] ?? '') !== 'RS256' || empty($header['kid'])) {
        fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified.');
    }
    $context = stream_context_create([
        'http' => ['timeout' => 5, 'ignore_errors' => false, 'header' => "Accept: application/json\r\n"],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]
    ]);
    $jwksJson = @file_get_contents('https://www.googleapis.com/oauth2/v3/certs', false, $context);
    $jwks = is_string($jwksJson) ? json_decode($jwksJson, true) : null;
    if (!is_array($jwks['keys'] ?? null)) {
        error_log('Player Hub Google signing keys could not be retrieved.');
        fail(503, 'GOOGLE_VERIFY_UNAVAILABLE', 'Google sign-in is temporarily unavailable. Please try again.');
    }
    $publicKey = null;
    foreach ($jwks['keys'] as $key) {
        if (($key['kid'] ?? '') !== $header['kid'] || ($key['kty'] ?? '') !== 'RSA' || (isset($key['use']) && $key['use'] !== 'sig') || (isset($key['alg']) && $key['alg'] !== 'RS256')) continue;
        if (!empty($key['x5c'][0])) {
            $certificate = "-----BEGIN CERTIFICATE-----\n" . chunk_split($key['x5c'][0], 64, "\n") . "-----END CERTIFICATE-----\n";
            $publicKey = openssl_pkey_get_public($certificate);
        } else {
            // Google may publish RSA JWK modulus/exponent instead of an x5c certificate.
            $publicKey = googleJwkPublicKey($key);
        }
        break;
    }
    if ($publicKey === false || $publicKey === null) fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified.');
    $signature = base64UrlDecode($parts[2]);
    $validSignature = openssl_verify($parts[0] . '.' . $parts[1], $signature, $publicKey, OPENSSL_ALGO_SHA256);
    if ($validSignature !== 1) fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified.');
    $now = time();
    $issuer = (string)($claims['iss'] ?? '');
    $audience = $claims['aud'] ?? '';
    $audienceValid = is_string($audience) ? hash_equals($clientId, $audience) : (is_array($audience) && in_array($clientId, $audience, true));
    $email = strtolower(trim((string)($claims['email'] ?? '')));
    $verified = ($claims['email_verified'] ?? false) === true || ($claims['email_verified'] ?? '') === 'true';
    if (!in_array($issuer, ['accounts.google.com', 'https://accounts.google.com'], true)
        || !$audienceValid
        || (isset($claims['azp']) && !hash_equals($clientId, (string)$claims['azp']))
        || (isset($claims['nbf']) && (int)$claims['nbf'] > $now + 60)
        || (int)($claims['exp'] ?? 0) <= $now
        || (int)($claims['iat'] ?? 0) > $now + 60
        || (int)($claims['iat'] ?? 0) < $now - 3600
        || empty($claims['sub'])
        || !preg_match('/^[A-Za-z0-9._-]{1,255}$/', (string)$claims['sub'])
        || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || !$verified) {
        fail(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not be verified. Please try again.');
    }
    return ['sub' => (string)$claims['sub'], 'email' => $email];
}


function progressionLock(PDO $pdo, int $userId): void {
    $create = $pdo->prepare('INSERT IGNORE INTO player_progression (user_id) VALUES (?)');
    $create->execute([$userId]);
    $lock = $pdo->prepare('SELECT user_id FROM player_progression WHERE user_id=? FOR UPDATE');
    $lock->execute([$userId]);
    if (!$lock->fetch()) throw new RuntimeException('Progression state could not be locked.');
}

function progressionAwardEvent(PDO $pdo, int $userId, string $eventType, string $entityType, string $entityId, int $xp, ?int $dailyLimit, string $gameMode = 'story_mode'): bool {
    $entityId = trim($entityId);
    if ($entityId === '' || strlen($entityId) > 191 || $xp < 1) return false;
    if (!in_array($gameMode, ['story_mode','gta_online','both'], true)) throw new RuntimeException('Invalid XP event game mode.');
    // Preserve every legacy Story Mode key; namespace new non-Story events.
    $key = $gameMode === 'story_mode'
        ? hash('sha256', $eventType . '|' . $entityType . '|' . $entityId)
        : hash('sha256', $gameMode . '|' . $eventType . '|' . $entityType . '|' . $entityId);
    $existing = $pdo->prepare('SELECT id FROM player_xp_events WHERE user_id=? AND idempotency_key=? LIMIT 1');
    $existing->execute([$userId, $key]);
    if ($existing->fetch()) return false;
    if ($dailyLimit !== null) {
        $count = $pdo->prepare('SELECT COUNT(*) FROM player_xp_events WHERE user_id=? AND event_type=? AND period_date=UTC_DATE()');
        $count->execute([$userId, $eventType]);
        if ((int)$count->fetchColumn() >= $dailyLimit) return false;
    }
    $insert = $pdo->prepare('INSERT INTO player_xp_events (user_id,game_mode,event_type,entity_type,entity_id,xp_awarded,period_date,idempotency_key) VALUES (?,?,?,?,?,?,UTC_DATE(),?)');
    $insert->execute([$userId, $gameMode, $eventType, $entityType, $entityId, $xp, $key]);
    return $insert->rowCount() === 1;
}

function progressionNewKeys(array $before, array $after, string $part): array {
    $old = isset($before[$part]) && is_array($before[$part]) ? $before[$part] : [];
    $new = isset($after[$part]) && is_array($after[$part]) ? $after[$part] : [];
    $ids = [];
    if ($part === 'discovered') {
        $known = [];
        foreach ($old as $value) if (is_string($value)) $known[$value] = true;
        foreach ($new as $value) {
            if (is_string($value) && $value !== '' && !isset($known[$value])) {
                $ids[$value] = true;
                $known[$value] = true;
            }
        }
        return array_keys($ids);
    }
    foreach ($new as $key => $value) {
        $id = (string)$key;
        if ($id === '' || array_key_exists($key, $old) || !$value) continue;
        $ids[$id] = true;
    }
    return array_keys($ids);
}

function progressionAwardNewProgress(PDO $pdo, int $userId, array $before, array $after, string $sourceSystem = 'legacy_import'): int {
    // Claims, XP ledger and merged payload share the caller's transaction.
    return awardNewProgressClaims($pdo, $userId, $before, $after, $sourceSystem);
}
/**
 * New canonical map discoveries are stored per game mode and character.
 * XP identity is game-mode + canonical map ID, deliberately excluding character:
 * Jason/Lucia/Shared retain separate status, while the same item earns XP once
 * per account and game mode. Legacy discoveries take precedence during rollout.
 */
function progressionScopedDiscoveryKeys(array $before, array $after): array {
    $old = is_array($before['discovered-scoped'] ?? null) ? $before['discovered-scoped'] : [];
    $new = is_array($after['discovered-scoped'] ?? null) ? $after['discovered-scoped'] : [];
    $legacy = [];
    foreach (($after['discovered'] ?? []) as $id) {
        if (is_string($id) && $id !== '') $legacy[$id] = true;
    }

    $known = [];
    foreach (['story_mode', 'gta_online'] as $scope) {
        foreach (['jason', 'lucia', 'shared'] as $character) {
            $ids = $old[$scope][$character] ?? [];
            if (!is_array($ids)) continue;
            foreach ($ids as $id) {
                if (is_string($id) && $id !== '') {
                    $known[buildScopedDiscoveryXpIdentity($scope, $id)] = true;
                }
            }
        }
    }

    $newIdentities = [];
    foreach (['story_mode', 'gta_online'] as $scope) {
        foreach (['jason', 'lucia', 'shared'] as $character) {
            $ids = $new[$scope][$character] ?? [];
            if (!is_array($ids)) continue;
            foreach ($ids as $id) {
                if (!is_string($id) || $id === '' || isset($legacy[$id])) continue;
                $identity = buildScopedDiscoveryXpIdentity($scope, $id);
                if (!isset($known[$identity])) {
                    $newIdentities[$identity] = true;
                    $known[$identity] = true;
                }
            }
        }
    }
    return array_keys($newIdentities);
}

function progressionLevelData(int $totalXp): array {
    $totals = [0,100,230,380,560,770,1010,1270,1560,1880,2230,2600,3000,3430,3880,4360,4870,5410,5970,6560,7180,7830,8500,9200,9930,10680,11460,12270,13110,13970,14860,15780,16730,17700,18700,19730,20780,21860,22970,24110,25270,26460,27680,28930,30200,31500,32830,34180,35560,36970];
    $ranks = ['Nieuwkomer','Rookie','Street Scout','Verkenner','Local','Runner','Navigator','Driver','Tracker','Streetwise','Pathfinder','Wheelman','Road Captain','Outrider','Trailblazer','Specialist','Fixer','Operator','Enforcer','Veteran','Ace','Maverick','Strategist','Shadow','Kingpin','Shotcaller','Underboss','Collector','Mastermind','High Roller','Elite','Ghost','Phantom','Night Runner','Syndicate','Executive','Architect','Legend','Icon','Dominator','Untouchable','Overlord','Magnate','Warlord','Mythic','Immortal','Apex','Grandmaster','Iconic','Leonida Legend'];
    $totalXp = max(0, min($totalXp, $totals[49]));
    $index = 0;
    for ($i = 1; $i < count($totals); $i++) {
        if ($totalXp >= $totals[$i]) $index = $i;
        else break;
    }
    $level = $index + 1;
    $start = $totals[$index];
    $next = $level < 50 ? $totals[$index + 1] : $totals[49];
    return [
        'level' => $level,
        'rank' => $ranks[$index],
        'totalXp' => $totalXp,
        'levelStartXp' => $start,
        'nextLevelXp' => $next,
        'levelProgressXp' => $totalXp - $start,
        'xpToNextLevel' => max(0, $next - $totalXp),
        'progressPercent' => $level < 50 ? (int)round(($totalXp - $start) / max(1, $next - $start) * 100) : 100
    ];
}

function progressionSnapshot(PDO $pdo, int $userId): array {
    $total = $pdo->prepare('SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=?');
    $total->execute([$userId]);
    $state = $pdo->prepare('SELECT streak_days,last_login_date,last_mission_date FROM player_progression WHERE user_id=? LIMIT 1');
    $state->execute([$userId]);
    $progress = $state->fetch() ?: ['streak_days' => 0, 'last_login_date' => null, 'last_mission_date' => null];
    $today = gmdate('Y-m-d');
    $yesterday = gmdate('Y-m-d', time() - 86400);
    $lastMissionDate = $progress['last_mission_date'] ?? null;

    // A streak is based on at least one valid, server-recorded XP activity per UTC day.
    // Daily login is itself a valid event; completing every daily mission is not required.
    $activityQuery = $pdo->prepare('SELECT DISTINCT period_date FROM player_xp_events WHERE user_id=? ORDER BY period_date DESC LIMIT 366');
    $activityQuery->execute([$userId]);
    $activityDates = array_fill_keys(array_map('strval', $activityQuery->fetchAll(PDO::FETCH_COLUMN)), true);
    $streakCursor = new DateTimeImmutable('today', new DateTimeZone('UTC'));
    if (!isset($activityDates[$streakCursor->format('Y-m-d')])) {
        $streakCursor = $streakCursor->modify('-1 day');
    }
    $streakDays = 0;
    while (isset($activityDates[$streakCursor->format('Y-m-d')])) {
        $streakDays++;
        $streakCursor = $streakCursor->modify('-1 day');
    }

    $recent = $pdo->prepare('SELECT event_type,entity_type,entity_id,xp_awarded,created_at FROM player_xp_events WHERE user_id=? ORDER BY id DESC LIMIT 12');
    $recent->execute([$userId]);
    return progressionLevelData((int)$total->fetchColumn()) + [
        'streakDays' => $streakDays,
        'lastLoginDate' => $progress['last_login_date'],
        'lastMissionDate' => $lastMissionDate,
        'recentEvents' => $recent->fetchAll()
    ];
}


function progressionMissionTemplates(string $periodType, string $periodKey): array {
    $daily = [
        ['id'=>'daily-discover-two','type'=>'discovery','gameMode'=>'both','title'=>'Verken de omgeving','description'=>'Ontdek 2 verschillende locaties','target'=>2,'rewardXp'=>20,'route'=>'#/map'],
        ['id'=>'daily-guide-one','type'=>'guide_step','gameMode'=>'both','title'=>'Kennis opdoen','description'=>'Voltooi 1 guide-stap','target'=>1,'rewardXp'=>15,'route'=>'#/intel'],
        ['id'=>'daily-collect-one','type'=>'collectible','gameMode'=>'both','title'=>'Op jacht','description'=>'Vink 1 collectible af','target'=>1,'rewardXp'=>20,'route'=>'#/tracker'],
        ['id'=>'daily-challenge-one','type'=>'challenge','gameMode'=>'both','title'=>'Even testen','description'=>'Voltooi 1 verschillende challenge','target'=>1,'rewardXp'=>25,'route'=>'#/progress']
    ];
    $weekly = [
        ['id'=>'weekly-discover-ten','type'=>'discovery','gameMode'=>'both','title'=>'Leonida verkennen','description'=>'Ontdek 10 verschillende locaties','target'=>10,'rewardXp'=>75,'route'=>'#/map'],
        ['id'=>'weekly-guides-five','type'=>'guide_step','gameMode'=>'both','title'=>'Veldkennis','description'=>'Voltooi 5 guide-stappen','target'=>5,'rewardXp'=>60,'route'=>'#/intel'],
        ['id'=>'weekly-collect-ten','type'=>'collectible','gameMode'=>'both','title'=>'Verzamelaar','description'=>'Vink 10 collectibles af','target'=>10,'rewardXp'=>75,'route'=>'#/tracker'],
        ['id'=>'weekly-challenges-three','type'=>'challenge','gameMode'=>'both','title'=>'Uitdager','description'=>'Voltooi 3 verschillende challenges','target'=>3,'rewardXp'=>50,'route'=>'#/challenges']
    ];
    if ($periodType === 'daily') {
        $offset = (int)(sprintf('%u', crc32($periodKey)) % count($daily));
        return array_slice(array_merge($daily, $daily), $offset, 3);
    }
    $offset = (int)(sprintf('%u', crc32($periodKey)) % count($weekly));
    return array_slice(array_merge($weekly, $weekly), $offset, 3);
}

function progressionMissionPeriod(string $periodType): array {
    $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    if ($periodType === 'daily') {
        return ['key' => $now->format('Y-m-d'), 'start' => $now->format('Y-m-d'), 'end' => $now->format('Y-m-d'), 'resetAt' => $now->modify('tomorrow')->format('Y-m-d\T00:00:00\Z')];
    }
    $monday = $now->modify('monday this week')->setTime(0, 0);
    $sunday = $monday->modify('+6 days');
    return ['key' => $monday->format('o-\WW'), 'start' => $monday->format('Y-m-d'), 'end' => $sunday->format('Y-m-d'), 'resetAt' => $monday->modify('+7 days')->format('Y-m-d\T00:00:00\Z')];
}

function progressionMissionList(PDO $pdo, int $userId, string $periodType): array {
    $period = progressionMissionPeriod($periodType);
    $templates = progressionMissionTemplates($periodType, $period['key']);
    $items = [];
    foreach ($templates as $mission) {
        $mode = $mission['gameMode'] ?? 'both';
        $modeClause = $mode === 'both' ? "game_mode IN ('story_mode','gta_online')" : 'game_mode=?';
        $params = [$userId, $mission['type']];
        if ($mode !== 'both') $params[] = $mode;
        if ($periodType === 'daily') {
            $count = $pdo->prepare("SELECT COUNT(*) FROM player_xp_events WHERE user_id=? AND event_type=? AND $modeClause AND period_date=?");
            $count->execute(array_merge($params, [$period['start']]));
        } else {
            $count = $pdo->prepare("SELECT COUNT(*) FROM player_xp_events WHERE user_id=? AND event_type=? AND $modeClause AND period_date BETWEEN ? AND ?");
            $count->execute(array_merge($params, [$period['start'], $period['end']]));
        }
        $progress = min((int)$mission['target'], (int)$count->fetchColumn());
        $claimed = $pdo->prepare('SELECT reward_claimed_at FROM player_missions WHERE user_id=? AND mission_id=? AND period_key=? AND game_mode=? LIMIT 1');
        $claimed->execute([$userId, $mission['id'], $period['key'], $mission['gameMode'] ?? 'both']);
        $claimedAt = $claimed->fetchColumn();
        $items[] = $mission + [
            'progress' => $progress,
            'completed' => $progress >= (int)$mission['target'],
            'claimed' => is_string($claimedAt) && $claimedAt !== '',
            'periodKey' => $period['key']
        ];
    }
    return ['periodKey'=>$period['key'],'resetAt'=>$period['resetAt'],'missions'=>$items];
}

function routePath(): string {
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    return rtrim($path, '/');
}


function communityStatsVisibility($raw): array {
    $allowed = ['level','xp','discoveries','collectibles','trophies'];
    $value = is_string($raw) ? json_decode($raw, true) : $raw;
    if (!is_array($value)) return [];
    return array_values(array_intersect($allowed, array_unique(array_filter($value, 'is_string'))));
}
function communityPublicSlug(): string {
    return rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=');
}
function communityRateLimit(PDO $pdo, int $userId, string $action, int $limit, int $seconds): void {
    $pdo->beginTransaction();
    try {
        $seed = $pdo->prepare('INSERT IGNORE INTO player_community_rate_limits (user_id,action_key,window_started_at,action_count) VALUES (?,?,UTC_TIMESTAMP(),0)');
        $seed->execute([$userId,$action]);
        $q = $pdo->prepare('SELECT window_started_at, action_count FROM player_community_rate_limits WHERE user_id=? AND action_key=? FOR UPDATE');
        $q->execute([$userId, $action]);
        $row = $q->fetch();
        if (!$row) {
            $i = $pdo->prepare('INSERT INTO player_community_rate_limits (user_id,action_key,window_started_at,action_count) VALUES (?,?,UTC_TIMESTAMP(),1)');
            $i->execute([$userId, $action]);
        } else {
            $started = strtotime((string)$row['window_started_at'] . ' UTC') ?: 0;
            if ($started + $seconds <= time()) {
                $u = $pdo->prepare('UPDATE player_community_rate_limits SET window_started_at=UTC_TIMESTAMP(),action_count=1 WHERE user_id=? AND action_key=?');
                $u->execute([$userId, $action]);
            } elseif ((int)$row['action_count'] >= $limit) {
                $pdo->rollBack();
                fail(429, 'COMMUNITY_RATE_LIMITED', 'Je doet dit momenteel te vaak. Probeer het later opnieuw.');
            } else {
                $u = $pdo->prepare('UPDATE player_community_rate_limits SET action_count=action_count+1 WHERE user_id=? AND action_key=?');
                $u->execute([$userId, $action]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
function communityViewerBlocked(PDO $pdo, int $ownerUserId): bool {
    $viewer = currentUser($pdo);
    if (!$viewer || (int)$viewer['id'] === $ownerUserId) return false;
    $q = $pdo->prepare('SELECT 1 FROM player_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?) LIMIT 1');
    $q->execute([$viewer['id'],$ownerUserId,$ownerUserId,$viewer['id']]);
    return (bool)$q->fetchColumn();
}
function requireModerator(array $user, array $config): void {
    $moderation = $config['moderation'] ?? [];
    $ids = $moderation['user_ids'] ?? [];
    $emails = $moderation['emails'] ?? [];
    $allowedById = is_array($ids) && in_array((string)$user['id'], array_map('strval', $ids), true);
    $allowedByEmail = is_array($emails) && in_array(strtolower((string)$user['email']), array_map(static fn($email) => strtolower((string)$email), $emails), true);
    if (!$allowedById && !$allowedByEmail) fail(403, 'MODERATOR_REQUIRED', 'Je hebt geen toegang tot de moderatieomgeving.');
}
function requireOwner(array $user, array $config): void {
    $owner = $config['owner'] ?? [];
    $emails = $owner['emails'] ?? [];
    $allowed = is_array($emails) && in_array(strtolower((string)$user['email']), array_map(static fn($email) => strtolower((string)$email), $emails), true);
    if (!$allowed) fail(403, 'OWNER_REQUIRED', 'Alleen de eigenaar heeft toegang tot gebruikersbeheer.');
}
function communityFindCollectionById($collections, string $wanted) {
    if (!is_array($collections)) return null;
    foreach ($collections as $key=>$collection) {
        if ((string)$key === $wanted) return $collection;
        if (is_array($collection)) {
            foreach (['id','slug','collectionId'] as $field) {
                if (isset($collection[$field]) && (string)$collection[$field] === $wanted) return $collection;
            }
        }
    }
    return null;
}
function communityFindNodeById($value, string $wanted) {
    if (is_string($value) || is_int($value)) return (string)$value === $wanted ? $value : null;
    if (!is_array($value)) return null;
    foreach (['id','slug','key','ref','itemId','collectionId'] as $key) {
        if (isset($value[$key]) && (string)$value[$key] === $wanted) return $value;
    }
    foreach ($value as $child) {
        $found = communityFindNodeById($child,$wanted);
        if ($found !== null) return $found;
    }
    return null;
}
function communityCleanShare(array $data): array {
    $type = (string)($data['resourceType'] ?? '');
    if (!in_array($type, ['collection','discovery','achievement'], true)) fail(400, 'INVALID_SHARE_TYPE', 'Dit type kan niet worden gedeeld.');
    $title = trim((string)($data['title'] ?? ''));
    if ($title === '' || mb_strlen($title, 'UTF-8') > 80) fail(400, 'INVALID_SHARE_TITLE', 'Geef een titel op van maximaal 80 tekens.');
    $resourceId = trim((string)($data['resourceId'] ?? ''));
    if ($resourceId === '' || strlen($resourceId) > 191 || !preg_match('/^(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._:-]+(?:\/[A-Za-z0-9._:-]+)*$/D', $resourceId)) fail(400, 'INVALID_SHARE_RESOURCE', 'De gekozen collectie of ontdekking is ongeldig.');
    $items = $data['items'] ?? [];
    if (!is_array($items) || !array_is_list($items) || count($items) < 1 || count($items) > 50) fail(400, 'INVALID_SHARE_ITEMS', 'Een gedeelde inzending moet 1 tot 50 items bevatten.');
    $clean = [];
    foreach ($items as $item) {
        if (!is_array($item)) fail(400, 'INVALID_SHARE_ITEMS', 'Een gedeeld item heeft een ongeldig formaat.');
        $id = trim((string)($item['id'] ?? ''));
        $label = trim((string)($item['label'] ?? ''));
        $category = trim((string)($item['category'] ?? ''));
        if ($id === '' || strlen($id) > 100 || !preg_match('/^(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._:-]+(?:\/[A-Za-z0-9._:-]+)*$/D', $id)
            || $label === '' || mb_strlen($label, 'UTF-8') > 100
            || ($category !== '' && mb_strlen($category, 'UTF-8') > 40)) {
            fail(400, 'INVALID_SHARE_ITEMS', 'Een gedeeld item bevat ongeldige gegevens.');
        }
        $clean[] = ['id'=>$id, 'label'=>$label, 'category'=>$category];
    }
    return ['type'=>$type,'resourceId'=>$resourceId,'title'=>$title,'payload'=>['items'=>$clean]];
}

// Keep pure domain helpers loadable by the CLI regression suite without booting HTTP/DB services.
if (!defined('SB_PLAYERHUB_TESTING')) {
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = routePath();
$pdo = db();
$config = appConfig();
if (str_starts_with($path, '/api/v1/leonida-plus')) {
    fail(410, 'PAID_FEATURE_RETIRED', 'Leonida+ is vervangen door het gratis, te verdienen Leonida Elite-programma.');
}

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
        'googleClientId' => (string)($config['oauth']['google']['client_id'] ?? ''),
        'authenticated' => (bool)$user,
        'user' => $user ? ['id' => (string)$user['id'], 'email' => $user['email'], 'emailVerified' => (bool)$user['email_verified_at']] : null,
        'csrfToken' => $csrf
    ]]);
}


if ($method === 'POST' && $path === '/api/v1/register') {
    requireCsrf();
    $data = requestJson();
    // Honeypot: real visitors never see or fill this field.
    if (trim((string)($data['website'] ?? '')) !== '') {
        respond(202, ['ok' => true, 'data' => ['message' => 'Als registratie mogelijk is, ontvang je instructies per e-mail.']]);
    }
    $email = strtolower(trim((string)($data['email'] ?? '')));
    $password = (string)($data['password'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254) {
        fail(400, 'INVALID_EMAIL', 'Vul een geldig e-mailadres in.');
    }
    if (strlen($password) < 12 || strlen($password) > 1024) {
        fail(400, 'PASSWORD_POLICY', 'Gebruik een wachtwoord van minimaal 12 tekens.');
    }
    $config = appConfig();
    $mail = $config['mail'] ?? [];
    if (!smtpConfigured($config)) {
        fail(503, 'MAIL_NOT_CONFIGURED', 'Accountregistratie is tijdelijk niet beschikbaar. De beveiligde mailverbinding is nog niet volledig ingesteld.');
    }
    // Registration throttling reuses the existing login_attempts table.
    // Hashes are stored instead of raw email addresses or IP addresses.
    $identifierHash = hash('sha256', 'registration:' . $email);
    $networkHash = hash('sha256', 'registration-network:' . (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $identifierLimit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE identifier_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $identifierLimit->execute([$identifierHash]);
    $networkLimit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE network_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $networkLimit->execute([$networkHash]);
    if ((int)$identifierLimit->fetchColumn() >= 3 || (int)$networkLimit->fetchColumn() >= 10) {
        fail(429, 'REGISTRATION_RATE_LIMITED', 'Er zijn te veel registratiepogingen gedaan. Wacht 15 minuten en probeer het opnieuw.');
    }
    $logRegistration = $pdo->prepare('INSERT INTO login_attempts (identifier_hash, network_hash, succeeded) VALUES (?, ?, 0)');
    $logRegistration->execute([$identifierHash, $networkHash]);
    $pdo->beginTransaction();
    try {
        $exists = $pdo->prepare('SELECT id FROM users WHERE email=? LIMIT 1');
        $exists->execute([$email]);
        if ($exists->fetch()) {
            $pdo->rollBack();
            respond(202, ['ok' => true, 'data' => ['message' => 'Als registratie mogelijk is, ontvang je instructies per e-mail.']]);
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $create = $pdo->prepare("INSERT INTO users (email, password_hash, status) VALUES (?, ?, 'pending_verification')");
        $create->execute([$email, $hash]);
        $userId = (int)$pdo->lastInsertId();
        $profile = $pdo->prepare("INSERT INTO player_profiles (user_id, visibility) VALUES (?, 'private')");
        $profile->execute([$userId]);
        $token = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $token);
        $saveToken = $pdo->prepare("INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, 'verify_email', ?, UTC_TIMESTAMP() + INTERVAL 24 HOUR)");
        $saveToken->execute([$userId, $tokenHash]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Player Hub registration transaction failed.');
        fail(500, 'REGISTRATION_UNAVAILABLE', 'Registratie kon niet worden afgerond.');
    }
    if (!sendVerificationEmail($email, $token, $config)) {
        $cleanup = $pdo->prepare("DELETE FROM users WHERE id=? AND status='pending_verification'");
        $cleanup->execute([$userId]);
        error_log('Player Hub verification email could not be handed to the mail transport.');
        fail(503, 'MAIL_DELIVERY_FAILED', 'De verificatiemail kon niet worden verzonden. Probeer het later opnieuw.');
    }
    respond(202, ['ok' => true, 'data' => ['message' => 'Controleer je inbox om je e-mailadres te bevestigen.']]);
}

if ($method === 'POST' && $path === '/api/v1/resend-verification') {
    requireCsrf();
    $data=requestJson();
    $email=strtolower(trim((string)($data['email'] ?? '')));
    if (!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($email)>254) fail(400,'INVALID_EMAIL','Vul een geldig e-mailadres in.');
    if (!smtpConfigured($config)) fail(503,'MAIL_NOT_CONFIGURED','De beveiligde mailverbinding is nog niet volledig ingesteld.');
    $identifierHash=hash('sha256','resend-verification:'.$email);
    $networkHash=hash('sha256','resend-verification-network:'.(string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $limits=$pdo->prepare("SELECT SUM(identifier_hash=?) AS by_email,SUM(network_hash=?) AS by_network FROM login_attempts WHERE attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0");
    $limits->execute([$identifierHash,$networkHash]); $limitRow=$limits->fetch() ?: [];
    if ((int)($limitRow['by_email'] ?? 0)>=3 || (int)($limitRow['by_network'] ?? 0)>=10) fail(429,'RESEND_RATE_LIMITED','Er zijn te veel verzoeken gedaan. Wacht 15 minuten en probeer opnieuw.');
    $log=$pdo->prepare('INSERT INTO login_attempts (identifier_hash,network_hash,succeeded) VALUES (?,?,0)'); $log->execute([$identifierHash,$networkHash]);
    $q=$pdo->prepare("SELECT id FROM users WHERE email=? AND status='pending_verification' LIMIT 1"); $q->execute([$email]); $pending=$q->fetch();
    if ($pending) {
        $pdo->prepare("UPDATE email_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND purpose='verify_email' AND consumed_at IS NULL")->execute([$pending['id']]);
        $token=bin2hex(random_bytes(32));
        $save=$pdo->prepare("INSERT INTO email_tokens (user_id,purpose,token_hash,expires_at) VALUES (?,'verify_email',?,UTC_TIMESTAMP() + INTERVAL 24 HOUR)");
        $save->execute([$pending['id'],hash('sha256',$token)]);
        if (!sendVerificationEmail($email,$token,$config)) fail(503,'MAIL_DELIVERY_FAILED','De verificatiemail kon niet worden verzonden. Controleer de SMTP-instellingen.');
    }
    respond(202,['ok'=>true,'data'=>['message'=>'Als er een account op dit adres wacht op verificatie, is een nieuwe bevestigingsmail verstuurd.']]);
}

if ($method === 'POST' && $path === '/api/v1/verify-email') {
    requireCsrf();
    $data = requestJson();
    $token = (string)($data['token'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) fail(400, 'INVALID_VERIFICATION_TOKEN', 'Deze verificatielink is ongeldig of verlopen.');
    $pdo->beginTransaction();
    try {
        // Keep verification idempotent: a repeated click on the same valid link
        // should still show success after the account has already been activated.
        $q = $pdo->prepare("SELECT et.id, et.user_id, et.consumed_at, et.expires_at, u.email, u.status, u.email_verified_at FROM email_tokens et JOIN users u ON u.id=et.user_id WHERE et.token_hash=? AND et.purpose='verify_email' AND et.expires_at > UTC_TIMESTAMP() LIMIT 1 FOR UPDATE");
        $q->execute([hash('sha256', $token)]);
        $record = $q->fetch();
        if (!$record) {
            $pdo->rollBack();
            fail(400, 'INVALID_VERIFICATION_TOKEN', 'Deze verificatielink is ongeldig of verlopen.');
        }
        if ($record['status'] === 'active' && !empty($record['email_verified_at'])) {
            $pdo->commit();
            respond(200, ['ok' => true, 'data' => ['verified' => true, 'alreadyVerified' => true, 'email' => (string)$record['email'], 'message' => 'Je e-mailadres is al bevestigd. Je account is klaar voor gebruik.']]);
        }
        if (!empty($record['consumed_at'])) {
            $pdo->rollBack();
            fail(400, 'INVALID_VERIFICATION_TOKEN', 'Deze verificatielink is niet meer geldig. Vraag een nieuwe bevestigingsmail aan.');
        }
        $activate = $pdo->prepare("UPDATE users SET status='active', email_verified_at=UTC_TIMESTAMP() WHERE id=? AND status='pending_verification'");
        $activate->execute([$record['user_id']]);
        if ($activate->rowCount() !== 1) {
            $pdo->rollBack();
            fail(400, 'ACCOUNT_NOT_PENDING', 'Dit account kan niet worden geactiveerd. Vraag zo nodig een nieuwe bevestigingsmail aan.');
        }
        $consume = $pdo->prepare('UPDATE email_tokens SET consumed_at=UTC_TIMESTAMP() WHERE id=?');
        $consume->execute([$record['id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException) {
            error_log('Player Hub email verification database operation failed.');
            fail(500, 'VERIFICATION_UNAVAILABLE', 'Verificatie kon niet worden afgerond.');
        }
        throw $e;
    }
    respond(200, ['ok' => true, 'data' => ['verified' => true, 'email' => (string)$record['email'], 'message' => 'Je e-mailadres is bevestigd. Je kunt nu inloggen.']]);
}

if ($method === 'POST' && $path === '/api/v1/forgot-password') {
    requireCsrf();
    $data = requestJson();
    $email = strtolower(trim((string)($data['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254) {
        fail(400, 'INVALID_EMAIL', 'Vul een geldig e-mailadres in.');
    }
    // Always return the same response to avoid account enumeration.
    $q = $pdo->prepare("SELECT id, email FROM users WHERE email=? AND status='active' AND email_verified_at IS NOT NULL LIMIT 1");
    $q->execute([$email]);
    $user = $q->fetch();
    if ($user) {
        $config = appConfig();
        $mail = $config['mail'] ?? [];
        if (!empty($mail['enabled']) && filter_var((string)($mail['from'] ?? ''), FILTER_VALIDATE_EMAIL)) {
            $token = bin2hex(random_bytes(32));
            $pdo->beginTransaction();
            try {
                $invalidate = $pdo->prepare("UPDATE email_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND purpose='password_reset' AND consumed_at IS NULL");
                $invalidate->execute([$user['id']]);
                $save = $pdo->prepare("INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, 'password_reset', ?, UTC_TIMESTAMP() + INTERVAL 60 MINUTE)");
                $save->execute([$user['id'], hash('sha256', $token)]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                error_log('Player Hub password reset token creation failed.');
                fail(503, 'RESET_UNAVAILABLE', 'Wachtwoordherstel is tijdelijk niet beschikbaar.');
            }
            if (!sendPasswordResetEmail($email, $token, $config)) {
                $invalidate = $pdo->prepare("UPDATE email_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND purpose='password_reset' AND token_hash=?");
                $invalidate->execute([$user['id'], hash('sha256', $token)]);
                error_log('Player Hub password reset email could not be handed to the mail transport.');
            }
        }
    }
    respond(202, ['ok' => true, 'data' => ['message' => 'Als er een bevestigd account bestaat voor dit e-mailadres, ontvang je instructies.']]);
}

if ($method === 'POST' && $path === '/api/v1/reset-password') {
    requireCsrf();
    $data = requestJson();
    $token = (string)($data['token'] ?? '');
    $password = (string)($data['password'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) fail(400, 'INVALID_RESET_TOKEN', 'Deze herstel-link is ongeldig of verlopen.');
    if (strlen($password) < 12 || strlen($password) > 1024) fail(400, 'PASSWORD_POLICY', 'Gebruik een wachtwoord van minimaal 12 tekens.');
    $pdo->beginTransaction();
    try {
        $q = $pdo->prepare("SELECT id, user_id FROM email_tokens WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP() LIMIT 1 FOR UPDATE");
        $q->execute([hash('sha256', $token)]);
        $record = $q->fetch();
        if (!$record) {
            $pdo->rollBack();
            fail(400, 'INVALID_RESET_TOKEN', 'Deze herstel-link is ongeldig of verlopen.');
        }
        $update = $pdo->prepare("UPDATE users SET password_hash=? WHERE id=? AND status='active' AND email_verified_at IS NOT NULL");
        $update->execute([password_hash($password, PASSWORD_DEFAULT), $record['user_id']]);
        if ($update->rowCount() !== 1) {
            $pdo->rollBack();
            fail(400, 'RESET_NOT_ALLOWED', 'Het wachtwoord kan voor dit account niet worden gewijzigd.');
        }
        $consume = $pdo->prepare('UPDATE email_tokens SET consumed_at=UTC_TIMESTAMP() WHERE id=?');
        $consume->execute([$record['id']]);
        $revoke = $pdo->prepare('UPDATE sessions SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL');
        $revoke->execute([$record['user_id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException) {
            error_log('Player Hub password reset database operation failed.');
            fail(503, 'RESET_UNAVAILABLE', 'Wachtwoordherstel is tijdelijk niet beschikbaar.');
        }
        throw $e;
    }
    setcookie(SB_SESSION_COOKIE, '', cookieOptions(time() - 3600));
    respond(200, ['ok' => true, 'data' => ['passwordUpdated' => true, 'message' => 'Je wachtwoord is gewijzigd. Je kunt nu opnieuw inloggen.']]);
}

if ($method === 'GET' && $path === '/api/v1/profile') {
    $user = requireUser($pdo);
    $q = $pdo->prepare('SELECT gamertag, avatar_key, bio, visibility, stats_visibility, public_slug, updated_at FROM player_profiles WHERE user_id=? LIMIT 1');
    $q->execute([$user['id']]);
    $profile = $q->fetch();
    if (!$profile) fail(404, 'PROFILE_NOT_FOUND', 'Player profile not found.');
    respond(200, ['ok' => true, 'data' => ['profile' => [
        'gamertag' => $profile['gamertag'],
        'avatar' => $profile['avatar_key'],
        'bio' => $profile['bio'],
        'visibility' => $profile['visibility'],
        'statsVisibility' => communityStatsVisibility($profile['stats_visibility'] ?? null),
        'publicSlug' => $profile['public_slug'] ?? null,
        'updatedAt' => $profile['updated_at']
    ]]]);
}

if ($method === 'PUT' && $path === '/api/v1/profile') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $gamertag = trim((string)($data['gamertag'] ?? ''));
    $avatar = (string)($data['avatar'] ?? 'default');
    $bio = trim((string)($data['bio'] ?? ''));
    // Privacy is opt-in. If an older client omits visibility, preserve the
    // current preference; never silently publish a profile on a profile edit.
    $visibility = isset($data['visibility']) ? (string)$data['visibility'] : '';
    $allowedAvatars = ['🎮','🦈','🐊','🚘','🌴','⭐','💀','🔥','🏁','🌊','🦅','🐬','default'];
    if (mb_strlen($gamertag, 'UTF-8') > 24 || mb_strlen($bio, 'UTF-8') > 100 || $gamertag === '') {
        fail(400, 'INVALID_PROFILE', 'Gamertag is verplicht (maximaal 24 tekens); bio maximaal 100 tekens.');
    }
    if (!in_array($avatar, $allowedAvatars, true)) {
        fail(400, 'INVALID_PROFILE', 'De gekozen avatar is ongeldig.');
    }
    if ($visibility === '') {
        $currentVisibility = $pdo->prepare('SELECT visibility FROM player_profiles WHERE user_id=? LIMIT 1');
        $currentVisibility->execute([$user['id']]);
        $visibility = (string)($currentVisibility->fetchColumn() ?: 'private');
    }
    if (!in_array($visibility, ['public','private'], true)) {
        fail(400, 'INVALID_PROFILE', 'De gekozen profielzichtbaarheid is ongeldig.');
    }
    $save = $pdo->prepare('UPDATE player_profiles SET gamertag=?, avatar_key=?, bio=?, visibility=? WHERE user_id=?');
    $save->execute([$gamertag, $avatar, $bio, $visibility, $user['id']]);
    if ($save->rowCount() === 0) {
        $check = $pdo->prepare('SELECT user_id FROM player_profiles WHERE user_id=?');
        $check->execute([$user['id']]);
        if (!$check->fetch()) fail(404, 'PROFILE_NOT_FOUND', 'Player profile not found.');
    }
    respond(200, ['ok' => true, 'data' => ['saved' => true]]);
}


if ($method === 'POST' && $path === '/api/v1/google-login') {
    requireCsrf();
    $data = requestJson();
    $credential = (string)($data['credential'] ?? '');
    $clientId = (string)($config['oauth']['google']['client_id'] ?? '');
    if ($credential === '' || $clientId === '') fail(503, 'GOOGLE_SIGNIN_NOT_CONFIGURED', 'Google sign-in is not configured yet.');
    $networkHash = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $identifierHash = hash('sha256', 'google-signin');
    $networkLimit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE network_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $networkLimit->execute([$networkHash]);
    if ((int)$networkLimit->fetchColumn() >= 30) fail(429, 'LOGIN_RATE_LIMITED', 'Too many sign-in attempts. Please wait and try again.');
    $attempt = $pdo->prepare('INSERT INTO login_attempts (identifier_hash, network_hash, succeeded) VALUES (?, ?, 0)');
    $attempt->execute([$identifierHash, $networkHash]);
    $attemptId = (int)$pdo->lastInsertId();
    $identity = verifyGoogleCredential($credential, $clientId);
    $networkLimit = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE network_hash=? AND attempted_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE AND succeeded=0');
    $networkLimit->execute([$networkHash]);
    if ((int)$networkLimit->fetchColumn() >= 30) fail(429, 'LOGIN_RATE_LIMITED', 'Too many sign-in attempts. Please wait and try again.');
    $pdo->beginTransaction();
    try {
        $findIdentity = $pdo->prepare("SELECT u.id, u.email, u.status, u.email_verified_at FROM user_identities i JOIN users u ON u.id=i.user_id WHERE i.provider='google' AND i.provider_subject=? LIMIT 1 FOR UPDATE");
        $findIdentity->execute([$identity['sub']]);
        $user = $findIdentity->fetch();
        if (!$user) {
            $findEmail = $pdo->prepare('SELECT id, email, status, email_verified_at FROM users WHERE email=? LIMIT 1 FOR UPDATE');
            $findEmail->execute([$identity['email']]);
            $user = $findEmail->fetch();
            if ($user && $user['status'] === 'disabled') {
                $pdo->rollBack();
                fail(403, 'ACCOUNT_DISABLED', 'This account is currently unavailable.');
            }
            if (!$user) {
                $randomPassword = bin2hex(random_bytes(48));
                $create = $pdo->prepare("INSERT INTO users (email, password_hash, email_verified_at, status) VALUES (?, ?, UTC_TIMESTAMP(), 'active')");
                $create->execute([$identity['email'], password_hash($randomPassword, PASSWORD_DEFAULT)]);
                $userId = (int)$pdo->lastInsertId();
                $profile = $pdo->prepare("INSERT INTO player_profiles (user_id, visibility) VALUES (?, 'private')");
                $profile->execute([$userId]);
                $user = ['id' => $userId, 'email' => $identity['email'], 'status' => 'active', 'email_verified_at' => gmdate('Y-m-d H:i:s')];
            } else {
                // Google has verified ownership of this exact email address; this also completes a pending email registration.
                $activate = $pdo->prepare("UPDATE users SET status='active', email_verified_at=COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id=?");
                $activate->execute([$user['id']]);
                $user['status'] = 'active';
                $user['email_verified_at'] = $user['email_verified_at'] ?: gmdate('Y-m-d H:i:s');
            }
            $existingProvider = $pdo->prepare("SELECT provider_subject FROM user_identities WHERE user_id=? AND provider='google' LIMIT 1 FOR UPDATE");
            $existingProvider->execute([$user['id']]);
            $linkedSubject = $existingProvider->fetchColumn();
            if ($linkedSubject !== false && !hash_equals((string)$linkedSubject, $identity['sub'])) {
                $pdo->rollBack();
                fail(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'This SocialBoost account is already linked to a different Google account.');
            }
            $link = $pdo->prepare("INSERT INTO user_identities (user_id, provider, provider_subject, provider_email) VALUES (?, 'google', ?, ?)");
            $link->execute([$user['id'], $identity['sub'], $identity['email']]);
        }
        if ($user['status'] !== 'active' || !$user['email_verified_at']) {
            $pdo->rollBack();
            fail(403, 'ACCOUNT_UNAVAILABLE', 'This account is not available for sign-in.');
        }
        $markAttempt = $pdo->prepare('UPDATE login_attempts SET succeeded=1 WHERE id=?');
        $markAttempt->execute([$attemptId]);
        $revoke = $pdo->prepare('UPDATE sessions SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL');
        $revoke->execute([$user['id']]);
        $token = bin2hex(random_bytes(32));
        $insert = $pdo->prepare('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 30 DAY)');
        $insert->execute([$user['id'], hash('sha256', $token)]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Player Hub Google sign-in transaction failed: ' . get_class($e) . ' — ' . $e->getMessage());
        fail(500, 'GOOGLE_LOGIN_UNAVAILABLE', 'Google sign-in could not be completed. Please try again.');
    }
    setcookie(SB_SESSION_COOKIE, $token, cookieOptions(time() + SB_SESSION_SECONDS));
    respond(200, ['ok' => true, 'data' => ['authenticated' => true, 'user' => ['id' => (string)$user['id'], 'email' => $user['email'], 'emailVerified' => true]]]);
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





if ($method === 'POST' && $path === '/api/v1/progression/onboarding-complete') {
    requireCsrf();
    $user = requireUser($pdo);
    $userId = (int)$user['id'];
    $pdo->beginTransaction();
    try {
        progressionLock($pdo, $userId);
        $profileQuery = $pdo->prepare('SELECT gamertag FROM player_profiles WHERE user_id=? LIMIT 1');
        $profileQuery->execute([$userId]);
        $gamertag = trim((string)$profileQuery->fetchColumn());
        $progressQuery = $pdo->prepare('SELECT payload FROM player_progress WHERE user_id=? LIMIT 1');
        $progressQuery->execute([$userId]);
        $progressPayload = json_decode((string)($progressQuery->fetchColumn() ?: '{}'), true);
        if (!is_array($progressPayload)) $progressPayload = [];
        $discoveries = $progressPayload['discovered'] ?? [];
        $guideSteps = $progressPayload['guide-checks'] ?? [];
        if ($gamertag === '' || !is_array($discoveries) || count($discoveries) < 1 || !is_array($guideSteps) || count($guideSteps) < 1) {
            $pdo->rollBack();
            fail(409, 'ONBOARDING_NOT_COMPLETE', 'Rond eerst je profiel af, ontdek een item en voltooi een gidsstap. Synchroniseer daarna je voortgang.');
        }
        $claimed = progressionAwardEvent($pdo, $userId, 'onboarding_complete', 'onboarding', 'v1', 25, null);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException) {
            error_log('Player Hub onboarding reward failed.');
            fail(503, 'ONBOARDING_REWARD_UNAVAILABLE', 'De startbonus kon niet worden verwerkt.');
        }
        throw $e;
    }
    respond(200, ['ok'=>true,'data'=>[
        'claimed'=>$claimed,
        'xpAwarded'=>$claimed ? 25 : 0,
        'message'=>$claimed ? 'Je startbonus van 25 XP is toegevoegd.' : 'Je startbonus is al eerder geclaimd.',
        'progression'=>progressionSnapshot($pdo, $userId)
    ]]);
}

if ($method === 'GET' && $path === '/api/v1/progression/missions') {
    $user = requireUser($pdo);
    respond(200, ['ok' => true, 'data' => [
        'daily' => progressionMissionList($pdo, (int)$user['id'], 'daily'),
        'weekly' => progressionMissionList($pdo, (int)$user['id'], 'weekly')
    ]]);
}

if ($method === 'POST' && $path === '/api/v1/progression/mission-claim') {
    requireCsrf();
    $user = requireUser($pdo);
    $userId = (int)$user['id'];
    $data = requestJson();
    $missionId = (string)($data['missionId'] ?? '');
    $gameMode = (string)($data['gameMode'] ?? 'both');
    $periodKey = (string)($data['periodKey'] ?? '');
    $periodType = str_starts_with($missionId, 'daily-') ? 'daily' : (str_starts_with($missionId, 'weekly-') ? 'weekly' : '');
    if ($periodType === '') fail(400, 'INVALID_MISSION', 'Deze missie is ongeldig.');
    $period = progressionMissionPeriod($periodType);
    if (!hash_equals($period['key'], $periodKey)) fail(409, 'MISSION_PERIOD_EXPIRED', 'Deze missieperiode is verlopen. Vernieuw je missies.');
    $mission = null;
    foreach (progressionMissionTemplates($periodType, $periodKey) as $candidate) {
        if (hash_equals($candidate['id'], $missionId) && ($candidate['gameMode'] ?? 'both') === $gameMode) { $mission = $candidate; break; }
    }
    if (!$mission) fail(404, 'MISSION_NOT_FOUND', 'Deze missie hoort niet bij je actieve opdrachten.');
    $missions = progressionMissionList($pdo, $userId, $periodType);
    $current = null;
    foreach ($missions['missions'] as $candidate) if ($candidate['id'] === $missionId) { $current = $candidate; break; }
    if (!$current || !$current['completed']) fail(409, 'MISSION_NOT_COMPLETE', 'Voltooi eerst de missie voordat je de beloning claimt.');
    $pdo->beginTransaction();
    try {
        progressionLock($pdo, $userId);
        $insertMission = $pdo->prepare('INSERT IGNORE INTO player_missions (user_id,mission_id,game_mode,period_key,progress,completed_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())');
        $insertMission->execute([$userId, $missionId, $gameMode, $periodKey, (int)$mission['target']]);
        $missionRow = $pdo->prepare('SELECT reward_claimed_at FROM player_missions WHERE user_id=? AND mission_id=? AND period_key=? AND game_mode=? LIMIT 1 FOR UPDATE');
        $missionRow->execute([$userId, $missionId, $periodKey, $gameMode]);
        $claimedAt = $missionRow->fetchColumn();
        if (is_string($claimedAt) && $claimedAt !== '') {
            $pdo->commit();
            respond(200, ['ok'=>true,'data'=>[
                'claimed'=>false,
                'message'=>'Deze beloning is al eerder geclaimd.',
                'progression'=>progressionSnapshot($pdo, $userId),
                'daily'=>progressionMissionList($pdo, $userId, 'daily'),
                'weekly'=>progressionMissionList($pdo, $userId, 'weekly')
            ]]);
        }
        $rewardEventType = $periodType === 'daily' ? 'daily_mission_reward' : 'weekly_mission_reward';
        $cap = $periodType === 'daily' ? 100 : 300;
        if ($periodType === 'daily') {
            $used = $pdo->prepare("SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=? AND event_type IN ('daily_mission_reward','daily_completion_bonus') AND period_date=?");
            $used->execute([$userId, $period['start']]);
        } else {
            $used = $pdo->prepare("SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=? AND event_type IN ('weekly_mission_reward','weekly_completion_bonus') AND period_date BETWEEN ? AND ?");
            $used->execute([$userId, $period['start'], $period['end']]);
        }
        if ((int)$used->fetchColumn() + (int)$mission['rewardXp'] > $cap) {
            $pdo->rollBack();
            fail(409, 'MISSION_REWARD_CAP', 'De XP-limiet voor deze missieperiode is bereikt.');
        }
        progressionAwardEvent($pdo, $userId, $rewardEventType, 'mission', $missionId . ':' . $periodKey, (int)$mission['rewardXp'], null, $gameMode);
        $mark = $pdo->prepare('UPDATE player_missions SET progress=?,completed_at=COALESCE(completed_at,UTC_TIMESTAMP()),reward_claimed_at=UTC_TIMESTAMP() WHERE user_id=? AND mission_id=? AND period_key=? AND game_mode=?');
        $mark->execute([(int)$mission['target'], $userId, $missionId, $periodKey, $gameMode]);

        $activeIds = array_column(progressionMissionTemplates($periodType, $periodKey), 'id');
        $placeholders = implode(',', array_fill(0, count($activeIds), '?'));
        $claimCount = $pdo->prepare("SELECT COUNT(*) FROM player_missions WHERE user_id=? AND period_key=? AND game_mode=? AND reward_claimed_at IS NOT NULL AND mission_id IN ($placeholders)");
        $claimCount->execute(array_merge([$userId, $periodKey, $gameMode], $activeIds));
        if ((int)$claimCount->fetchColumn() === count($activeIds)) {
            $bonusType = $periodType === 'daily' ? 'daily_completion_bonus' : 'weekly_completion_bonus';
            $bonusXp = $periodType === 'daily' ? 25 : 50;
            $bonusUsed = $pdo->prepare('SELECT id FROM player_xp_events WHERE user_id=? AND game_mode=? AND event_type=? AND entity_id=? LIMIT 1');
            $bonusUsed->execute([$userId, $gameMode, $bonusType, $periodKey]);
            if (!$bonusUsed->fetch()) {
                if ($periodType === 'daily') {
                    $capUsed = $pdo->prepare("SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=? AND event_type IN ('daily_mission_reward','daily_completion_bonus') AND period_date=?");
                    $capUsed->execute([$userId, $period['start']]);
                } else {
                    $capUsed = $pdo->prepare("SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=? AND event_type IN ('weekly_mission_reward','weekly_completion_bonus') AND period_date BETWEEN ? AND ?");
                    $capUsed->execute([$userId, $period['start'], $period['end']]);
                }
                if ((int)$capUsed->fetchColumn() + $bonusXp <= $cap) {
                    progressionAwardEvent($pdo, $userId, $bonusType, 'period', $periodKey, $bonusXp, null, $gameMode);
                }
            }
            if ($periodType === 'daily') {
                $state = $pdo->prepare('SELECT streak_days,last_mission_date FROM player_progression WHERE user_id=? LIMIT 1 FOR UPDATE');
                $state->execute([$userId]);
                $streakState = $state->fetch() ?: ['streak_days'=>0,'last_mission_date'=>null];
                $yesterday = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->modify('-1 day')->format('Y-m-d');
                $today = $period['start'];
                $streak = ($streakState['last_mission_date'] ?? null) === $yesterday ? (int)$streakState['streak_days'] + 1 : 1;
                if (($streakState['last_mission_date'] ?? null) !== $today) {
                    $updateStreak = $pdo->prepare('UPDATE player_progression SET streak_days=?,last_mission_date=? WHERE user_id=?');
                    $updateStreak->execute([$streak, $today, $userId]);
                }
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException) {
            error_log('Player Hub mission reward transaction failed.');
            fail(503, 'MISSION_CLAIM_UNAVAILABLE', 'De missiebeloning kon niet worden geclaimd.');
        }
        throw $e;
    }
    respond(200, ['ok'=>true,'data'=>[
        'claimed'=>true,
        'xpAwarded'=>(int)$mission['rewardXp'],
        'progression'=>progressionSnapshot($pdo, $userId),
        'daily'=>progressionMissionList($pdo, $userId, 'daily'),
        'weekly'=>progressionMissionList($pdo, $userId, 'weekly')
    ]]);
}

if ($method === 'GET' && $path === '/api/v1/progression') {
    $user = requireUser($pdo);
    $snapshot = progressionSnapshot($pdo, (int)$user['id']);
    respond(200, ['ok' => true, 'data' => $snapshot]);
}

if ($method === 'POST' && $path === '/api/v1/progression/daily-login') {
    requireCsrf();
    $user = requireUser($pdo);
    $userId = (int)$user['id'];
    $pdo->beginTransaction();
    try {
        progressionLock($pdo, $userId);
        $today = gmdate('Y-m-d');
        $q = $pdo->prepare('SELECT streak_days,last_login_date FROM player_progression WHERE user_id=? LIMIT 1 FOR UPDATE');
        $q->execute([$userId]);
        $state = $q->fetch() ?: ['streak_days' => 0, 'last_login_date' => null];
        $awarded = false;
        if (($state['last_login_date'] ?? null) !== $today) {
            $awarded = progressionAwardEvent($pdo, $userId, 'daily_login', 'utc_date', $today, 5, 1);
            $update = $pdo->prepare('UPDATE player_progression SET last_login_date=? WHERE user_id=?');
            $update->execute([$today, $userId]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Player Hub daily login progression failed.');
        fail(503, 'PROGRESSION_UNAVAILABLE', 'Je dagelijkse voortgang kon niet worden bijgewerkt.');
    }
    $snapshot = progressionSnapshot($pdo, $userId);
    $snapshot['dailyLoginAwarded'] = $awarded;
    respond(200, ['ok' => true, 'data' => $snapshot]);
}

if ($method === 'GET' && $path === '/api/v1/progress') {
    $user = requireUser($pdo);
    $q = $pdo->prepare('SELECT schema_version, revision, payload, updated_at FROM player_progress WHERE user_id=? LIMIT 1');
    $q->execute([$user['id']]);
    $row = $q->fetch();
    $payload = $row ? json_decode((string)$row['payload'], true) : [];
    if (!is_array($payload)) $payload = [];
    respond(200, ['ok' => true, 'data' => [
        'progress' => $payload,
        'revision' => $row ? (int)$row['revision'] : 0,
        'schemaVersion' => $row ? (int)$row['schema_version'] : 1,
        'updatedAt' => $row['updated_at'] ?? null
    ]]);
}

if ($method === 'POST' && $path === '/api/v1/progress/preview') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $local = validateProgressPayload(is_array($data['progress'] ?? null) ? $data['progress'] : []);
    $sourceSystem = 'gta6_hq_web'; // This endpoint receives GTA 6 HQ map/tracker sync only; never trust a client-supplied XP source.
    $q = $pdo->prepare('SELECT revision, payload FROM player_progress WHERE user_id=? LIMIT 1');
    $q->execute([$user['id']]);
    $row = $q->fetch();
    $server = $row ? json_decode((string)$row['payload'], true) : [];
    if (!is_array($server)) $server = [];
    $summary = [];
    $totalLocal = 0;
    $totalServer = 0;
    $wouldAdd = 0;
    $conflicts = 0;
    foreach ($local as $part => $value) {
        $localCount = progressItemCount($value);
        $serverCount = isset($server[$part]) ? progressItemCount($server[$part]) : 0;
        if (!array_key_exists($part, $server)) {
            $partAdded = $localCount;
            $partConflicts = 0;
        } else {
            $partAdded = 0;
            $partConflicts = 0;
            mergeProgressValue($server[$part], $value, $partAdded, $partConflicts, $part);
        }
        $summary[$part] = [
            'localItems' => $localCount,
            'accountItems' => $serverCount,
            'wouldAddItems' => $partAdded,
            'conflictsKeptOnAccount' => $partConflicts
        ];
        $totalLocal += $localCount;
        $totalServer += $serverCount;
        $wouldAdd += $partAdded;
        $conflicts += $partConflicts;
    }
    respond(200, ['ok' => true, 'data' => [
        'revision' => $row ? (int)$row['revision'] : 0,
        'parts' => $summary,
        'localItems' => $totalLocal,
        'accountItems' => $totalServer,
        'wouldAddItems' => $wouldAdd,
        'conflictsKeptOnAccount' => $conflicts,
        'sourceSystem' => $sourceSystem,
        'message' => 'Dit is alleen een voorbeeld. Er zijn nog geen gegevens opgeslagen.'
    ]]);
}

if ($method === 'PUT' && $path === '/api/v1/progress') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $local = validateProgressPayload(is_array($data['progress'] ?? null) ? $data['progress'] : []);
    $sourceSystem = 'gta6_hq_web'; // This endpoint receives GTA 6 HQ map/tracker sync only; never trust a client-supplied XP source.
    $expectedRevision = filter_var($data['expectedRevision'] ?? null, FILTER_VALIDATE_INT);
    if ($expectedRevision === false || $expectedRevision < 0) fail(400, 'INVALID_REVISION', 'De synchronisatieversie ontbreekt of is ongeldig.');
    $pdo->beginTransaction();
    try {
        $q = $pdo->prepare('SELECT revision, payload FROM player_progress WHERE user_id=? LIMIT 1 FOR UPDATE');
        $q->execute([$user['id']]);
        $row = $q->fetch();
        $revision = $row ? (int)$row['revision'] : 0;
        if ($revision !== $expectedRevision) {
            $pdo->rollBack();
            fail(409, 'PROGRESS_CHANGED', 'Je accountgegevens zijn ondertussen gewijzigd. Maak een nieuwe preview voordat je synchroniseert.');
        }
        $server = $row ? json_decode((string)$row['payload'], true) : [];
        if (!is_array($server)) $server = [];
        $added = 0;
        $conflicts = 0;
        $merged = $server;
        foreach ($local as $part => $value) {
            if (!array_key_exists($part, $merged)) { $merged[$part] = $value; $added += progressItemCount($value); }
            else $merged[$part] = mergeProgressValue($merged[$part], $value, $added, $conflicts, $part);
        }
        $encoded = json_encode($merged, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        if ($encoded === false || strlen($encoded) > 200000) {
            $pdo->rollBack();
            fail(413, 'PROGRESS_TOO_LARGE', 'De samengevoegde voortgang is te groot om veilig op te slaan.');
        }
        $xpAwarded = progressionAwardNewProgress($pdo, (int)$user['id'], $server, $merged, $sourceSystem);
        $nextRevision = $revision + 1;
        $save = $pdo->prepare('INSERT INTO player_progress (user_id, schema_version, revision, payload) VALUES (?, 1, ?, ?) ON DUPLICATE KEY UPDATE schema_version=VALUES(schema_version), revision=VALUES(revision), payload=VALUES(payload)');
        $save->execute([$user['id'], $nextRevision, $encoded]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e instanceof PDOException) {
            error_log('Player Hub progress synchronization failed.');
            fail(503, 'PROGRESS_UNAVAILABLE', 'Voortgang kon niet worden opgeslagen. Probeer het later opnieuw.');
        }
        throw $e;
    }
    respond(200, ['ok' => true, 'data' => [
        'saved' => true,
        'revision' => $nextRevision,
        'addedItems' => $added,
        'conflictsKeptOnAccount' => $conflicts,
        'xpAwarded' => $xpAwarded,
        'sourceSystem' => $sourceSystem,
        'message' => 'Je voortgang is veilig samengevoegd. Bestaande accountgegevens zijn behouden.'
    ]]);
}




/* Phase 4 — authenticated player discovery. Only explicitly public, verified profiles are searchable. */
if ($method === 'GET' && $path === '/api/v1/community/players') {
    $viewer = requireUser($pdo);
    $term = trim((string)($_GET['q'] ?? ''));
    $term = mb_substr($term, 0, 24, 'UTF-8');
    $term = strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']);
    if (mb_strlen($term, 'UTF-8') < 2) fail(400, 'PLAYER_SEARCH_TOO_SHORT', 'Vul minimaal 2 tekens van een gamertag in.');
    $q = $pdo->prepare("SELECT p.public_slug,p.gamertag,p.avatar_key,p.bio,
          EXISTS(SELECT 1 FROM player_follows f WHERE f.follower_user_id=? AND f.followed_user_id=p.user_id) AS is_following,
          EXISTS(SELECT 1 FROM player_favorites v WHERE v.user_id=? AND v.favorite_user_id=p.user_id) AS is_favorite
        FROM player_profiles p
        JOIN users u ON u.id=p.user_id
        WHERE p.visibility='public'
          AND p.public_slug IS NOT NULL
          AND p.user_id<>?
          AND u.status='active'
          AND u.email_verified_at IS NOT NULL
          AND p.gamertag LIKE ? ESCAPE '!'
          AND NOT EXISTS (
            SELECT 1 FROM player_blocks b
            WHERE (b.blocker_user_id=? AND b.blocked_user_id=p.user_id)
               OR (b.blocker_user_id=p.user_id AND b.blocked_user_id=?)
          )
        ORDER BY p.gamertag ASC
        LIMIT 30");
    $q->execute([(int)$viewer['id'],(int)$viewer['id'],(int)$viewer['id'], '%'.$term.'%', (int)$viewer['id'], (int)$viewer['id']]);
    $players = array_map(static fn($row) => [
        'publicSlug' => $row['public_slug'],
        'gamertag' => $row['gamertag'],
        'avatar' => $row['avatar_key'],
        'bio' => $row['bio'],
        'following' => (bool)$row['is_following'],
        'favorite' => (bool)$row['is_favorite']
    ], $q->fetchAll());
    respond(200, ['ok'=>true,'data'=>['players'=>$players,'count'=>count($players)]]);
}

/* Phase 4 — public profiles are explicit opt-in and expose only allowlisted fields. */
if ($method === 'GET' && preg_match('#^/api/v1/public-profiles/([A-Za-z0-9_-]{22})$#', $path, $m)) {
    $q = $pdo->prepare("SELECT p.user_id,p.gamertag,p.avatar_key,p.bio,p.stats_visibility,p.visibility,p.public_slug FROM player_profiles p JOIN users u ON u.id=p.user_id WHERE p.public_slug=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL LIMIT 1");
    $q->execute([$m[1]]);
    $p = $q->fetch();
    if (!$p || communityViewerBlocked($pdo,(int)$p['user_id'])) fail(404, 'PUBLIC_PROFILE_NOT_FOUND', 'Dit spelersprofiel is niet beschikbaar.');
    $visible = communityStatsVisibility($p['stats_visibility'] ?? null);
    $viewer = currentUser($pdo);
    $social = ['followers'=>0,'following'=>false,'favorite'=>false,'isOwner'=>$viewer && (int)$viewer['id']===(int)$p['user_id']];
    $count=$pdo->prepare('SELECT COUNT(*) FROM player_follows WHERE followed_user_id=?');$count->execute([(int)$p['user_id']]);$social['followers']=(int)$count->fetchColumn();
    if($viewer && (int)$viewer['id']!==(int)$p['user_id']) {
        $check=$pdo->prepare('SELECT EXISTS(SELECT 1 FROM player_follows WHERE follower_user_id=? AND followed_user_id=?) AS following, EXISTS(SELECT 1 FROM player_favorites WHERE user_id=? AND favorite_user_id=?) AS favorite');
        $check->execute([(int)$viewer['id'],(int)$p['user_id'],(int)$viewer['id'],(int)$p['user_id']]);$stateSocial=$check->fetch() ?: [];
        $social['following']=(bool)($stateSocial['following'] ?? false);$social['favorite']=(bool)($stateSocial['favorite'] ?? false);
    }
    $profile = ['gamertag'=>$p['gamertag'],'avatar'=>$p['avatar_key'],'bio'=>$p['bio'],'social'=>$social];
    if ($visible) {
        $stateQ = $pdo->prepare('SELECT payload FROM player_progress WHERE user_id=? LIMIT 1');
        $stateQ->execute([$p['user_id']]);
        $state = json_decode((string)($stateQ->fetchColumn() ?: '{}'), true);
        if (!is_array($state)) $state = [];
        $xpQ = $pdo->prepare('SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=?');
        $xpQ->execute([$p['user_id']]);
        $xp = (int)$xpQ->fetchColumn();
        $level = progressionLevelData($xp);
        $stats = [];
        if (in_array('level',$visible,true)) $stats['level'] = (int)($level['level'] ?? 1);
        if (in_array('xp',$visible,true)) $stats['xp'] = $xp;
        if (in_array('discoveries',$visible,true)) $stats['discoveries'] = is_array($state['discovered'] ?? null) ? count($state['discovered']) : 0;
        if (in_array('collectibles',$visible,true)) $stats['collectibles'] = is_array($state['collectible-ticks'] ?? null) ? count($state['collectible-ticks']) : 0;
        if (in_array('trophies',$visible,true)) $stats['trophies'] = is_array($state['trophies-earned'] ?? null) ? count($state['trophies-earned']) : 0;
        $profile['stats'] = $stats;
    }
    respond(200, ['ok'=>true,'data'=>['profile'=>$profile]]);
}

if ($method === 'POST' && $path === '/api/v1/profile/share-link') {
    requireCsrf();
    $user = requireUser($pdo);
    $q = $pdo->prepare("SELECT visibility,public_slug FROM player_profiles WHERE user_id=? LIMIT 1");
    $q->execute([$user['id']]);
    $p = $q->fetch();
    if (!$p || $p['visibility'] !== 'public') fail(409, 'PROFILE_NOT_PUBLIC', 'Zet je profiel eerst op openbaar om een deelbare profielpagina te maken.');
    $slug = (string)($p['public_slug'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{22}$/', $slug)) {
        $slug = communityPublicSlug();
        $save = $pdo->prepare('UPDATE player_profiles SET public_slug=? WHERE user_id=? AND visibility=\'public\'');
        $save->execute([$slug,$user['id']]);
    }
    respond(200, ['ok'=>true,'data'=>['slug'=>$slug,'url'=>SB_ALLOWED_ORIGIN . '/#/players?public=' . $slug]]);
}

if ($method === 'PUT' && $path === '/api/v1/profile/privacy') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $visibility = (string)($data['visibility'] ?? '');
    $stats = $data['statsVisibility'] ?? [];
    $allowed = ['level','xp','discoveries','collectibles','trophies'];
    if (!in_array($visibility,['private','public'],true) || !is_array($stats) || !array_is_list($stats) || count(array_diff($stats,$allowed)) > 0) fail(400,'INVALID_PRIVACY_SETTINGS','Controleer je profielzichtbaarheid en statistiekkeuze.');
    $statsJson = json_encode(array_values(array_unique($stats)));
    $q = $pdo->prepare('SELECT public_slug FROM player_profiles WHERE user_id=? LIMIT 1');
    $q->execute([$user['id']]);
    $existing = $q->fetchColumn();
    $slug = is_string($existing) && preg_match('/^[A-Za-z0-9_-]{22}$/',$existing) ? $existing : null;
    if ($visibility === 'public' && $slug === null) $slug = communityPublicSlug();
    $save = $pdo->prepare('UPDATE player_profiles SET visibility=?,stats_visibility=?,public_slug=? WHERE user_id=?');
    $save->execute([$visibility,$statsJson,$slug,$user['id']]);
    respond(200,['ok'=>true,'data'=>['saved'=>true,'visibility'=>$visibility,'statsVisibility'=>array_values(array_unique($stats)),'slug'=>$slug]]);
}

if ($method === 'GET' && $path === '/api/v1/community/shares/mine') {
    $user = requireUser($pdo);
    $q = $pdo->prepare('SELECT id,resource_type,title,status,moderation_note,created_at,updated_at FROM player_public_shares WHERE owner_user_id=? ORDER BY created_at DESC LIMIT 50');
    $q->execute([$user['id']]);
    respond(200,['ok'=>true,'data'=>['shares'=>$q->fetchAll()]]);
}
if ($method === 'POST' && $path === '/api/v1/community/shares') {
    requireCsrf();
    $user = requireUser($pdo);
    communityRateLimit($pdo,(int)$user['id'],'share_submit',5,3600);
    $clean = communityCleanShare(requestJson());
    $progressQ=$pdo->prepare('SELECT payload FROM player_progress WHERE user_id=? LIMIT 1');
    $progressQ->execute([$user['id']]);
    $savedProgress=json_decode((string)($progressQ->fetchColumn() ?: '{}'),true);
    if(!is_array($savedProgress)) $savedProgress=[];
    $discovered = is_array($savedProgress['discovered'] ?? null) ? $savedProgress['discovered'] : [];
    $earned = is_array($savedProgress['trophies-earned'] ?? null) ? $savedProgress['trophies-earned'] : [];
    if ($clean['type'] === 'achievement') {
        if (!array_key_exists($clean['resourceId'], $earned) || empty($earned[$clean['resourceId']])) fail(409,'SHARE_SOURCE_NOT_SYNCED','Deze achievement is nog niet vrijgespeeld in je account.');
        if (count($clean['payload']['items']) !== 1 || $clean['payload']['items'][0]['id'] !== $clean['resourceId']) fail(400,'SHARE_ITEM_NOT_IN_SOURCE','Een achievement-inzending moet precies de vrijgespeelde achievement bevatten.');
    } elseif ($clean['type'] === 'discovery') {
        if (!in_array($clean['resourceId'], $discovered, true) || count($clean['payload']['items']) !== 1 || $clean['payload']['items'][0]['id'] !== $clean['resourceId']) fail(409,'SHARE_SOURCE_NOT_SYNCED','Deze ontdekking staat niet in je gesynchroniseerde accountvoortgang.');
    } else {
        if (count($clean['payload']['items']) < 2) fail(400,'INVALID_SHARE_ITEMS','Een collectie bevat minimaal twee ontdekkingen.');
        foreach ($clean['payload']['items'] as $sharedItem) {
            if (!in_array($sharedItem['id'], $discovered, true)) fail(400,'SHARE_ITEM_NOT_IN_SOURCE','Een gedeeld item is niet als ontdekking in je account geregistreerd.');
        }
    }
    $token = bin2hex(random_bytes(32));
    $insert = $pdo->prepare("INSERT INTO player_public_shares (owner_user_id,share_token_hash,resource_type,resource_id,title,public_payload,status) VALUES (?,?,?,?,?,?,'pending')");
    $insert->execute([$user['id'],hash('sha256',$token),$clean['type'],$clean['resourceId'],$clean['title'],json_encode($clean['payload'],JSON_UNESCAPED_UNICODE)]);
    respond(202,['ok'=>true,'data'=>['submitted'=>true,'status'=>'pending','shareToken'=>$token,'shareUrl'=>SB_ALLOWED_ORIGIN . '/#/players?share=' . $token,'message'=>'Je inzending staat klaar voor moderatie.']]);
}
if ($method === 'GET' && preg_match('#^/api/v1/community/shares/([a-f0-9]{64})$#',$path,$m)) {
    $q = $pdo->prepare("SELECT s.title,s.resource_type,s.public_payload,p.gamertag FROM player_public_shares s JOIN users u ON u.id=s.owner_user_id JOIN player_profiles p ON p.user_id=s.owner_user_id WHERE s.share_token_hash=? AND s.status='approved' AND u.status='active' LIMIT 1");
    $q->execute([hash('sha256',$m[1])]);
    $share = $q->fetch();
    if (!$share) fail(404,'SHARE_NOT_AVAILABLE','Deze gedeelde inhoud is niet beschikbaar.');
    $ownerQ=$pdo->prepare('SELECT owner_user_id FROM player_public_shares WHERE share_token_hash=? LIMIT 1'); $ownerQ->execute([hash('sha256',$m[1])]);
    if (communityViewerBlocked($pdo,(int)$ownerQ->fetchColumn())) fail(404,'SHARE_NOT_AVAILABLE','Deze gedeelde inhoud is niet beschikbaar.');
    respond(200,['ok'=>true,'data'=>['share'=>['title'=>$share['title'],'resourceType'=>$share['resource_type'],'items'=>json_decode((string)$share['public_payload'],true)['items'] ?? [],'player'=>['gamertag'=>$share['gamertag']]]]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/shares/(\d+)$#',$path,$m)) {
    requireCsrf();
    $user = requireUser($pdo);
    $q = $pdo->prepare("UPDATE player_public_shares SET status='revoked' WHERE id=? AND owner_user_id=?");
    $q->execute([(int)$m[1],$user['id']]);
    respond(200,['ok'=>true,'data'=>['revoked'=>$q->rowCount()===1]]);
}

if ($method === 'POST' && $path === '/api/v1/community/blocks') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $slug = (string)($data['publicSlug'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{22}$/',$slug)) fail(400,'INVALID_BLOCK_TARGET','Kies een geldig openbaar spelersprofiel.');
    $q = $pdo->prepare('SELECT user_id FROM player_profiles WHERE public_slug=? AND visibility=\'public\' LIMIT 1');
    $q->execute([$slug]);
    $target = (int)$q->fetchColumn();
    if (!$target || $target === (int)$user['id']) fail(404,'BLOCK_TARGET_NOT_FOUND','Deze speler kan niet worden geblokkeerd.');
    $insert = $pdo->prepare('INSERT IGNORE INTO player_blocks (blocker_user_id,blocked_user_id) VALUES (?,?)');
    $insert->execute([$user['id'],$target]);
    respond(200,['ok'=>true,'data'=>['blocked'=>true]]);
}
if ($method === 'GET' && $path === '/api/v1/community/blocks') {
    $user = requireUser($pdo);
    $q = $pdo->prepare('SELECT p.public_slug,p.gamertag,b.created_at FROM player_blocks b JOIN player_profiles p ON p.user_id=b.blocked_user_id WHERE b.blocker_user_id=? ORDER BY b.created_at DESC');
    $q->execute([$user['id']]);
    respond(200,['ok'=>true,'data'=>['blocks'=>$q->fetchAll()]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/blocks/([A-Za-z0-9_-]{22})$#',$path,$m)) {
    requireCsrf();
    $user = requireUser($pdo);
    $q = $pdo->prepare('DELETE b FROM player_blocks b JOIN player_profiles p ON p.user_id=b.blocked_user_id WHERE b.blocker_user_id=? AND p.public_slug=?');
    $q->execute([$user['id'],$m[1]]);
    respond(200,['ok'=>true,'data'=>['unblocked'=>$q->rowCount()===1]]);
}

/* Phase 4 — follows, favorites and a privacy-filtered community feed. */
if ($method === 'POST' && $path === '/api/v1/community/follows') {
    requireCsrf(); $user=requireUser($pdo); $data=requestJson();
    $slug=(string)($data['publicSlug'] ?? '');
    if(!preg_match('/^[A-Za-z0-9_-]{22}$/',$slug)) fail(400,'INVALID_FOLLOW_TARGET','Kies een geldig openbaar spelersprofiel.');
    $q=$pdo->prepare("SELECT p.user_id FROM player_profiles p JOIN users u ON u.id=p.user_id WHERE p.public_slug=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL LIMIT 1");
    $q->execute([$slug]); $target=(int)$q->fetchColumn();
    if(!$target || $target===(int)$user['id'] || communityViewerBlocked($pdo,$target)) fail(404,'FOLLOW_TARGET_NOT_FOUND','Deze speler kan niet worden gevolgd.');
    $q=$pdo->prepare('INSERT IGNORE INTO player_follows (follower_user_id,followed_user_id) VALUES (?,?)');
    $q->execute([(int)$user['id'],$target]);
    respond(200,['ok'=>true,'data'=>['following'=>true]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/follows/([A-Za-z0-9_-]{22})$#',$path,$m)) {
    requireCsrf(); $user=requireUser($pdo);
    $q=$pdo->prepare('DELETE f FROM player_follows f JOIN player_profiles p ON p.user_id=f.followed_user_id WHERE f.follower_user_id=? AND p.public_slug=?');
    $q->execute([(int)$user['id'],$m[1]]);
    respond(200,['ok'=>true,'data'=>['following'=>false,'changed'=>$q->rowCount()===1]]);
}
if ($method === 'GET' && $path === '/api/v1/community/follows') {
    $user=requireUser($pdo); $kind=(string)($_GET['type'] ?? 'following');
    if($kind==='followers') {
        $q=$pdo->prepare("SELECT p.public_slug,p.gamertag,p.avatar_key,p.bio,f.created_at FROM player_follows f JOIN player_profiles p ON p.user_id=f.follower_user_id JOIN users u ON u.id=p.user_id WHERE f.followed_user_id=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=p.user_id) OR (b.blocker_user_id=p.user_id AND b.blocked_user_id=?)) ORDER BY f.created_at DESC LIMIT 100");
        $q->execute([(int)$user['id'],(int)$user['id'],(int)$user['id']]);
    } else {
        $q=$pdo->prepare("SELECT p.public_slug,p.gamertag,p.avatar_key,p.bio,f.created_at FROM player_follows f JOIN player_profiles p ON p.user_id=f.followed_user_id JOIN users u ON u.id=p.user_id WHERE f.follower_user_id=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=p.user_id) OR (b.blocker_user_id=p.user_id AND b.blocked_user_id=?)) ORDER BY f.created_at DESC LIMIT 100");
        $q->execute([(int)$user['id'],(int)$user['id'],(int)$user['id']]);
    }
    respond(200,['ok'=>true,'data'=>['players'=>$q->fetchAll(),'type'=>$kind]]);
}
if ($method === 'POST' && $path === '/api/v1/community/favorites') {
    requireCsrf(); $user=requireUser($pdo); $data=requestJson();
    $slug=(string)($data['publicSlug'] ?? '');
    if(!preg_match('/^[A-Za-z0-9_-]{22}$/',$slug)) fail(400,'INVALID_FAVORITE_TARGET','Kies een geldig openbaar spelersprofiel.');
    $q=$pdo->prepare("SELECT p.user_id FROM player_profiles p JOIN users u ON u.id=p.user_id WHERE p.public_slug=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL LIMIT 1");
    $q->execute([$slug]); $target=(int)$q->fetchColumn();
    if(!$target || $target===(int)$user['id'] || communityViewerBlocked($pdo,$target)) fail(404,'FAVORITE_TARGET_NOT_FOUND','Deze speler kan niet als favoriet worden opgeslagen.');
    $q=$pdo->prepare('INSERT IGNORE INTO player_favorites (user_id,favorite_user_id) VALUES (?,?)');
    $q->execute([(int)$user['id'],$target]);
    respond(200,['ok'=>true,'data'=>['favorite'=>true]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/favorites/([A-Za-z0-9_-]{22})$#',$path,$m)) {
    requireCsrf(); $user=requireUser($pdo);
    $q=$pdo->prepare('DELETE f FROM player_favorites f JOIN player_profiles p ON p.user_id=f.favorite_user_id WHERE f.user_id=? AND p.public_slug=?');
    $q->execute([(int)$user['id'],$m[1]]);
    respond(200,['ok'=>true,'data'=>['favorite'=>false,'changed'=>$q->rowCount()===1]]);
}
if ($method === 'GET' && $path === '/api/v1/community/favorites') {
    $user=requireUser($pdo);
    $q=$pdo->prepare("SELECT p.public_slug,p.gamertag,p.avatar_key,p.bio,f.created_at FROM player_favorites f JOIN player_profiles p ON p.user_id=f.favorite_user_id JOIN users u ON u.id=p.user_id WHERE f.user_id=? AND p.visibility='public' AND u.status='active' AND u.email_verified_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=p.user_id) OR (b.blocker_user_id=p.user_id AND b.blocked_user_id=?)) ORDER BY f.created_at DESC LIMIT 100");
    $q->execute([(int)$user['id'],(int)$user['id'],(int)$user['id']]);
    respond(200,['ok'=>true,'data'=>['players'=>$q->fetchAll()]]);
}

/* Phase 4 expansion — open, text-first community discussions. */
/* Free, earned and permanent Leonida Elite status. */
if ($method === 'GET' && $path === '/api/v1/elite') {
    $user=requireUser($pdo);
    respond(200,['ok'=>true,'data'=>leonidaEliteProgress($pdo,(int)$user['id'])]);
}
if ($method === 'POST' && $path === '/api/v1/elite/evaluate') {
    requireCsrf();$user=requireUser($pdo);
    respond(200,['ok'=>true,'data'=>leonidaEliteEvaluate($pdo,(int)$user['id'])]);
}

if ($method === 'GET' && $path === '/api/v1/community/posts') {
    $viewer = currentUser($pdo);
    $viewerId = $viewer && $viewer['status'] === 'active' && !empty($viewer['email_verified_at']) ? (int)$viewer['id'] : 0;
    $category = isset($_GET['category']) && $_GET['category'] !== '' ? (string)$_GET['category'] : null;
    $beforeId = max(0,(int)($_GET['before'] ?? 0));
    try {
        $items = communityDiscussionListPosts($pdo,$viewerId,(int)($_GET['limit'] ?? 20),$category,$beforeId);
    } catch (InvalidArgumentException $error) {
        fail(400,'INVALID_COMMUNITY_FILTER',$error->getMessage());
    }
    respond(200,['ok'=>true,'data'=>['items'=>$items,'count'=>count($items),'nextCursor'=>count($items) ? (int)$items[count($items)-1]['id'] : null]]);
}
if ($method === 'POST' && $path === '/api/v1/community/posts') {
    requireCsrf();
    $user = requireUser($pdo);
    communityRateLimit($pdo,(int)$user['id'],'discussion_post',5,3600);
    try { $clean = communityDiscussionCleanPost(requestJson()); }
    catch (InvalidArgumentException $error) { fail(400,'INVALID_COMMUNITY_POST',$error->getMessage()); }
    $postId = communityDiscussionCreatePost($pdo,(int)$user['id'],$clean);
    respond(201,['ok'=>true,'data'=>['created'=>true,'postId'=>$postId,'status'=>'published']]);
}
if ($method === 'GET' && preg_match('#^/api/v1/community/posts/(\\d+)/comments$#',$path,$m)) {
    $viewer = currentUser($pdo);
    $viewerId = $viewer && $viewer['status'] === 'active' && !empty($viewer['email_verified_at']) ? (int)$viewer['id'] : 0;
    $postId = (int)$m[1];
    $owner = $pdo->prepare("SELECT owner_user_id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $owner->execute([$postId]);
    $ownerId = $owner->fetchColumn();
    if ($ownerId === false || ($viewerId > 0 && communityViewerBlocked($pdo,(int)$ownerId))) fail(404,'COMMUNITY_POST_NOT_FOUND','Dit bericht is niet beschikbaar.');
    respond(200,['ok'=>true,'data'=>['comments'=>communityDiscussionListComments($pdo,$viewerId,$postId)]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/posts/(\\d+)/comments$#',$path,$m)) {
    requireCsrf();
    $user = requireUser($pdo);
    $postId = (int)$m[1];
    $owner = $pdo->prepare("SELECT owner_user_id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $owner->execute([$postId]);
    $ownerId = $owner->fetchColumn();
    if ($ownerId === false || communityViewerBlocked($pdo,(int)$ownerId)) fail(404,'COMMUNITY_POST_NOT_FOUND','Dit bericht is niet beschikbaar.');
    communityRateLimit($pdo,(int)$user['id'],'discussion_comment',20,3600);
    try { $clean = communityDiscussionCleanComment(requestJson()); }
    catch (InvalidArgumentException $error) { fail(400,'INVALID_COMMUNITY_COMMENT',$error->getMessage()); }
    try { $commentId = communityDiscussionCreateComment($pdo,(int)$user['id'],$postId,$clean); }
    catch (DomainException $error) { fail(409,'COMMUNITY_COMMENT_NOT_AVAILABLE',$error->getMessage()); }
    respond(201,['ok'=>true,'data'=>['created'=>true,'commentId'=>$commentId]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/posts/(\\d+)/reaction$#',$path,$m)) {
    requireCsrf();
    $user = requireUser($pdo);
    $postId=(int)$m[1];
    $postOwner=$pdo->prepare("SELECT owner_user_id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $postOwner->execute([$postId]);$postOwnerId=$postOwner->fetchColumn();
    if($postOwnerId===false||communityViewerBlocked($pdo,(int)$postOwnerId))fail(404,'COMMUNITY_POST_NOT_FOUND','Dit bericht is niet beschikbaar.');
    communityRateLimit($pdo,(int)$user['id'],'discussion_reaction',90,3600);
    $data=requestJson();
    try { communityDiscussionSetReaction($pdo,(int)$user['id'],$postId,(string)($data['reaction'] ?? '')); }
    catch (InvalidArgumentException $error) { fail(400,'INVALID_COMMUNITY_REACTION',$error->getMessage()); }
    catch (DomainException $error) { fail(404,'COMMUNITY_POST_NOT_FOUND',$error->getMessage()); }
    respond(200,['ok'=>true,'data'=>['saved'=>true]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/posts/(\\d+)/reaction$#',$path,$m)) {
    requireCsrf();$user=requireUser($pdo);
    $removed=communityDiscussionRemoveReaction($pdo,(int)$user['id'],(int)$m[1]);
    respond(200,['ok'=>true,'data'=>['removed'=>$removed]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/community/posts/(\\d+)$#',$path,$m)) {
    requireCsrf();$user=requireUser($pdo);
    $q=$pdo->prepare("UPDATE player_community_posts SET status='removed' WHERE id=? AND owner_user_id=? AND status='published'");
    $q->execute([(int)$m[1],(int)$user['id']]);
    respond(200,['ok'=>true,'data'=>['removed'=>$q->rowCount()===1]]);
}
if ($method === 'POST' && $path === '/api/v1/community/post-reports') {
    requireCsrf();$user=requireUser($pdo);
    communityRateLimit($pdo,(int)$user['id'],'discussion_report',5,3600);
    try { $reportId=communityDiscussionReport($pdo,(int)$user['id'],requestJson()); }
    catch (InvalidArgumentException $error) { fail(400,'INVALID_COMMUNITY_REPORT',$error->getMessage()); }
    catch (DomainException $error) { fail(404,'COMMUNITY_ITEM_NOT_FOUND',$error->getMessage()); }
    respond(202,['ok'=>true,'data'=>['submitted'=>true,'reportId'=>$reportId]]);
}
if ($method === 'GET' && $path === '/api/v1/community/moderation/discussions') {
    $user=requireUser($pdo);requireModerator($user,$config);
    $posts=$pdo->query("SELECT p.id,p.category,p.title,p.body,p.status,p.created_at,pr.gamertag,
        (SELECT COUNT(*) FROM player_community_post_reports r WHERE r.post_id=p.id AND r.status='pending' AND r.comment_id IS NULL) AS reports,
        (SELECT GROUP_CONCAT(DISTINCT r.reason ORDER BY r.reason SEPARATOR ', ') FROM player_community_post_reports r WHERE r.post_id=p.id AND r.status='pending' AND r.comment_id IS NULL) AS report_reasons
      FROM player_community_posts p JOIN player_profiles pr ON pr.user_id=p.owner_user_id
      WHERE p.status IN ('published','hidden') AND EXISTS (SELECT 1 FROM player_community_post_reports r WHERE r.post_id=p.id AND r.status='pending')
      ORDER BY p.created_at ASC LIMIT 100")->fetchAll();
    $comments=$pdo->query("SELECT c.id,c.post_id,c.body,c.status,c.created_at,pr.gamertag,p.title AS post_title,
        (SELECT COUNT(*) FROM player_community_post_reports r WHERE r.comment_id=c.id AND r.status='pending') AS reports,
        (SELECT GROUP_CONCAT(DISTINCT r.reason ORDER BY r.reason SEPARATOR ', ') FROM player_community_post_reports r WHERE r.comment_id=c.id AND r.status='pending') AS report_reasons
      FROM player_community_comments c JOIN player_profiles pr ON pr.user_id=c.owner_user_id
      JOIN player_community_posts p ON p.id=c.post_id
      WHERE c.status IN ('published','hidden') AND EXISTS (SELECT 1 FROM player_community_post_reports r WHERE r.comment_id=c.id AND r.status='pending')
      ORDER BY c.created_at ASC LIMIT 100")->fetchAll();
    respond(200,['ok'=>true,'data'=>['posts'=>$posts,'comments'=>$comments]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/moderation/(posts|comments)/(\\d+)$#',$path,$m)) {
    requireCsrf();$user=requireUser($pdo);requireModerator($user,$config);
    $data=requestJson();$reason=trim((string)($data['reason'] ?? ''));
    try { communityDiscussionModerate($pdo,(int)$user['id'],$m[1]==='posts'?'post':'comment',(int)$m[2],(string)($data['decision'] ?? ''),$reason); }
    catch (InvalidArgumentException $error) { fail(400,'INVALID_MODERATION_ACTION',$error->getMessage()); }
    catch (DomainException $error) { fail(404,'COMMUNITY_ITEM_NOT_FOUND',$error->getMessage()); }
    respond(200,['ok'=>true,'data'=>['moderated'=>true]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/moderation/discussion-reports/(\\d+)$#',$path,$m)) {
    requireCsrf();$user=requireUser($pdo);requireModerator($user,$config);
    $data=requestJson();$decision=(string)($data['decision'] ?? '');$note=trim((string)($data['note'] ?? ''));
    if(!in_array($decision,['reviewed','dismissed'],true)||$note===''||mb_strlen($note,'UTF-8')>500)fail(400,'INVALID_REPORT_DECISION','Kies een beslissing en geef een toelichting op.');
    $q=$pdo->prepare('UPDATE player_community_post_reports SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(),resolution_note=? WHERE id=? AND status=\'pending\'');
    $q->execute([$decision,$user['id'],$note,(int)$m[1]]);
    respond(200,['ok'=>true,'data'=>['updated'=>$q->rowCount()===1]]);
}

if ($method === 'GET' && $path === '/api/v1/community/feed') {
    $user=requireUser($pdo);
    $limit=max(1,min(30,(int)($_GET['limit'] ?? 20)));
    $q=$pdo->prepare("SELECT s.id,s.title,s.resource_type,s.public_payload,s.created_at,p.public_slug,p.gamertag,p.avatar_key
      FROM player_public_shares s
      JOIN player_follows f ON f.followed_user_id=s.owner_user_id AND f.follower_user_id=?
      JOIN player_profiles p ON p.user_id=s.owner_user_id AND p.visibility='public'
      JOIN users u ON u.id=p.user_id AND u.status='active' AND u.email_verified_at IS NOT NULL
      WHERE s.status='approved'
        AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=s.owner_user_id) OR (b.blocker_user_id=s.owner_user_id AND b.blocked_user_id=?))
      ORDER BY s.created_at DESC LIMIT ".$limit);
    $q->execute([(int)$user['id'],(int)$user['id'],(int)$user['id']]);
    $items=array_map(static function($row){
      $payload=json_decode((string)$row['public_payload'],true);
      return ['id'=>(int)$row['id'],'title'=>$row['title'],'resourceType'=>$row['resource_type'],'items'=>is_array($payload['items'] ?? null)?$payload['items']:[],'createdAt'=>$row['created_at'],'player'=>['publicSlug'=>$row['public_slug'],'gamertag'=>$row['gamertag'],'avatar'=>$row['avatar_key']]];
    },$q->fetchAll());
    respond(200,['ok'=>true,'data'=>['items'=>$items,'count'=>count($items)]]);
}

if ($method === 'POST' && $path === '/api/v1/community/reports') {
    requireCsrf();
    $user = requireUser($pdo);
    communityRateLimit($pdo,(int)$user['id'],'report_submit',5,3600);
    $data = requestJson();
    $reason = (string)($data['reason'] ?? '');
    $details = trim((string)($data['details'] ?? ''));
    $allowedReasons = ['spam','harassment','inappropriate','personal_information','impersonation','other'];
    if (!in_array($reason,$allowedReasons,true) || mb_strlen($details,'UTF-8') > 500) fail(400,'INVALID_REPORT','Controleer de reden en toelichting van je melding.');
    $targetUser = null; $shareId = null;
    if (!empty($data['publicSlug'])) {
        $q = $pdo->prepare('SELECT user_id FROM player_profiles WHERE public_slug=? AND visibility=\'public\' LIMIT 1');
        $q->execute([(string)$data['publicSlug']]);
        $targetUser = $q->fetchColumn();
    } elseif (!empty($data['shareToken']) && preg_match('/^[a-f0-9]{64}$/',(string)$data['shareToken'])) {
        $q = $pdo->prepare('SELECT id,owner_user_id FROM player_public_shares WHERE share_token_hash=? LIMIT 1');
        $q->execute([hash('sha256',(string)$data['shareToken'])]);
        $found = $q->fetch();
        if ($found) { $shareId=(int)$found['id']; $targetUser=(int)$found['owner_user_id']; }
    }
    if (!$targetUser && !$shareId) fail(404,'REPORT_TARGET_NOT_FOUND','De gemelde inhoud is niet meer beschikbaar.');
    if ((int)$targetUser === (int)$user['id']) fail(400,'INVALID_REPORT_TARGET','Je kunt jezelf niet rapporteren.');
    $insert = $pdo->prepare('INSERT INTO player_reports (reporter_user_id,target_user_id,share_id,reason,details) VALUES (?,?,?,?,?)');
    $insert->execute([$user['id'],$targetUser,$shareId,$reason,$details !== '' ? $details : null]);
    respond(202,['ok'=>true,'data'=>['reported'=>true,'message'=>'Bedankt. Je melding is veilig doorgestuurd voor beoordeling.']]);
}

/* Owner-only account administration. Owner emails are configured outside the web root. */
if ($method === 'GET' && $path === '/api/v1/admin/users') {
    $user = requireUser($pdo); requireOwner($user,$config);
    $users = $pdo->query("SELECT id,email,status,email_verified_at,created_at FROM users ORDER BY created_at DESC LIMIT 250")->fetchAll();
    $counts = $pdo->query("SELECT COUNT(*) AS total, SUM(status='active') AS active, SUM(status='pending_verification') AS pending, SUM(status='disabled') AS disabled FROM users")->fetch();
    respond(200,['ok'=>true,'data'=>['users'=>$users,'counts'=>$counts ?: [],'currentUserId'=>(int)$user['id']]]);
}
if ($method === 'DELETE' && preg_match('#^/api/v1/admin/users/(\\d+)$#',$path,$m)) {
    requireCsrf(); $user=requireUser($pdo); requireOwner($user,$config);
    $targetId=(int)$m[1];
    if ($targetId <= 0 || $targetId === (int)$user['id']) fail(400,'INVALID_USER_DELETE','Je kunt dit account niet vanuit deze sessie verwijderen.');
    $lookup=$pdo->prepare('SELECT id,email,status FROM users WHERE id=? LIMIT 1'); $lookup->execute([$targetId]); $target=$lookup->fetch();
    if (!$target) fail(404,'USER_NOT_FOUND','Dit account bestaat niet (meer).');
    if (in_array(strtolower((string)$target['email']), array_map('strtolower', $config['owner']['emails'] ?? []), true)) fail(403,'PROTECTED_OWNER_ACCOUNT','Een eigenaaraccount kan niet via gebruikersbeheer worden verwijderd.');
    try {
        $delete=$pdo->prepare('DELETE FROM users WHERE id=?'); $delete->execute([$targetId]);
        if ($delete->rowCount() !== 1) fail(404,'USER_NOT_FOUND','Dit account bestaat niet (meer).');
    } catch (Throwable $e) {
        error_log('Player Hub owner account deletion failed. USER_ID='.$targetId);
        fail(409,'USER_DELETE_BLOCKED','Dit account heeft nog een verwijzing in de moderatiehistorie en kan niet automatisch worden verwijderd.');
    }
    respond(200,['ok'=>true,'data'=>['deleted'=>true,'userId'=>$targetId]]);
}

/* Moderator endpoints fail closed unless the user ID is explicitly allowlisted in private staging config. */
if ($method === 'GET' && $path === '/api/v1/community/moderation/queue') {
    $user = requireUser($pdo); requireModerator($user,$config);
    $shares = $pdo->query("SELECT s.id,s.title,s.resource_type,s.public_payload,s.created_at,p.gamertag FROM player_public_shares s JOIN player_profiles p ON p.user_id=s.owner_user_id WHERE s.status='pending' ORDER BY s.created_at ASC LIMIT 100")->fetchAll();
    $reports = $pdo->query("SELECT r.id,r.reason,r.details,r.status,r.created_at,p.gamertag,s.title AS share_title FROM player_reports r LEFT JOIN player_profiles p ON p.user_id=r.target_user_id LEFT JOIN player_public_shares s ON s.id=r.share_id WHERE r.status IN ('pending','reviewing') ORDER BY r.created_at ASC LIMIT 100")->fetchAll();
    respond(200,['ok'=>true,'data'=>['shares'=>$shares,'reports'=>$reports]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/moderation/shares/(\d+)$#',$path,$m)) {
    requireCsrf(); $user=requireUser($pdo); requireModerator($user,$config);
    $data=requestJson(); $decision=(string)($data['decision'] ?? ''); $reason=trim((string)($data['reason'] ?? ''));
    $map=['approve'=>'approved','reject'=>'rejected','remove'=>'revoked'];
    if (!isset($map[$decision]) || $reason==='' || mb_strlen($reason,'UTF-8')>500) fail(400,'INVALID_MODERATION_ACTION','Kies een geldige beslissing en leg de reden vast.');
    $pdo->beginTransaction();
    try {
        $q=$pdo->prepare('SELECT id,owner_user_id,status FROM player_public_shares WHERE id=? FOR UPDATE'); $q->execute([(int)$m[1]]); $share=$q->fetch();
        if (!$share) { $pdo->rollBack(); fail(404,'SHARE_NOT_FOUND','De inzending bestaat niet meer.'); }
        $upd=$pdo->prepare('UPDATE player_public_shares SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(),moderation_note=? WHERE id=?');
        $upd->execute([$map[$decision],$user['id'],$reason,$share['id']]);
        $log=$pdo->prepare('INSERT INTO player_moderation_actions (moderator_user_id,target_user_id,share_id,action,reason) VALUES (?,?,?,?,?)');
        $log->execute([$user['id'],$share['owner_user_id'],$share['id'],$decision==='approve'?'approve_share':($decision==='reject'?'reject_share':'remove_share'),$reason]);
        $pdo->commit();
    } catch(Throwable $e) { if($pdo->inTransaction())$pdo->rollBack(); throw $e; }
    respond(200,['ok'=>true,'data'=>['moderated'=>true,'status'=>$map[$decision]]]);
}
if ($method === 'POST' && preg_match('#^/api/v1/community/moderation/reports/(\d+)$#',$path,$m)) {
    requireCsrf(); $user=requireUser($pdo); requireModerator($user,$config);
    $data=requestJson(); $status=(string)($data['status'] ?? ''); $note=trim((string)($data['note'] ?? ''));
    if (!in_array($status,['reviewing','resolved','dismissed'],true) || mb_strlen($note,'UTF-8')>255) fail(400,'INVALID_REPORT_STATUS','Kies een geldige status voor deze melding.');
    $q=$pdo->prepare('UPDATE player_reports SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(),resolution_note=? WHERE id=?');
    $q->execute([$status,$user['id'],$note !== ''?$note:null,(int)$m[1]]);
    if ($q->rowCount()===0) fail(404,'REPORT_NOT_FOUND','De melding bestaat niet meer of is al bijgewerkt.');
    $log=$pdo->prepare("INSERT INTO player_moderation_actions (moderator_user_id,action,reason) VALUES (?,?,?)");
    $log->execute([$user['id'],'review_report','Report #'.$m[1].' status: '.$status.($note!==''?' — '.$note:'')]);
    respond(200,['ok'=>true,'data'=>['updated'=>true,'status'=>$status]]);
}


if ($method === 'GET' && $path === '/api/v1/export') {
    $user = requireUser($pdo);
    $profileQuery = $pdo->prepare('SELECT gamertag, avatar_key, bio, visibility, created_at, updated_at FROM player_profiles WHERE user_id=? LIMIT 1');
    $profileQuery->execute([$user['id']]);
    $progressQuery = $pdo->prepare('SELECT schema_version, revision, payload, updated_at FROM player_progress WHERE user_id=? LIMIT 1');
    $progressQuery->execute([$user['id']]);
    $progressRow = $progressQuery->fetch();
    $progress = $progressRow ? json_decode((string)$progressRow['payload'], true) : [];
    if (!is_array($progress)) $progress = [];
    $progressionStateQuery = $pdo->prepare('SELECT streak_days,last_login_date,last_mission_date,created_at,updated_at FROM player_progression WHERE user_id=? LIMIT 1');
    $progressionStateQuery->execute([$user['id']]);
    $xpEventsQuery = $pdo->prepare('SELECT event_type,entity_type,entity_id,xp_awarded,period_date,created_at FROM player_xp_events WHERE user_id=? ORDER BY id ASC');
    $xpEventsQuery->execute([$user['id']]);
    $missionsQuery = $pdo->prepare('SELECT mission_id,period_key,progress,completed_at,reward_claimed_at,created_at,updated_at FROM player_missions WHERE user_id=? ORDER BY id ASC');
    $missionsQuery->execute([$user['id']]);
    respond(200, ['ok' => true, 'data' => [
        'exportVersion' => 2,
        'exportedAt' => gmdate('c'),
        'account' => ['email' => $user['email'], 'emailVerified' => true],
        'profile' => $profileQuery->fetch() ?: null,
        'progress' => $progress,
        'progressRevision' => $progressRow ? (int)$progressRow['revision'] : 0,
        'progressionState' => $progressionStateQuery->fetch() ?: null,
        'xpEvents' => $xpEventsQuery->fetchAll(),
        'missions' => $missionsQuery->fetchAll()
    ]]);
}

if ($method === 'POST' && $path === '/api/v1/delete-account') {
    requireCsrf();
    $user = requireUser($pdo);
    $data = requestJson();
    $password = (string)($data['password'] ?? '');
    $confirmation = (string)($data['confirmation'] ?? '');
    if ($confirmation !== 'DELETE MY ACCOUNT' || $password === '' || strlen($password) > 1024) {
        fail(400, 'DELETE_CONFIRMATION_REQUIRED', 'Vul de bevestigingstekst exact in en voer je wachtwoord in.');
    }
    $q = $pdo->prepare('SELECT password_hash FROM users WHERE id=? LIMIT 1');
    $q->execute([$user['id']]);
    $hash = $q->fetchColumn();
    if (!is_string($hash) || !password_verify($password, $hash)) {
        fail(401, 'PASSWORD_CONFIRMATION_FAILED', 'Het wachtwoord klopt niet. Je account is niet verwijderd.');
    }
    $pdo->beginTransaction();
    try {
        $delete = $pdo->prepare('DELETE FROM users WHERE id=?');
        $delete->execute([$user['id']]);
        if ($delete->rowCount() !== 1) {
            $pdo->rollBack();
            fail(409, 'ACCOUNT_DELETE_CONFLICT', 'Het account kon niet worden verwijderd. Probeer het opnieuw.');
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Player Hub account deletion failed.');
        fail(503, 'ACCOUNT_DELETE_UNAVAILABLE', 'Het account kon momenteel niet worden verwijderd.');
    }
    setcookie(SB_SESSION_COOKIE, '', cookieOptions(time() - 3600));
    respond(200, ['ok' => true, 'data' => ['deleted' => true, 'message' => 'Je account en bijbehorende accountgegevens zijn verwijderd.']]);
}

header('Allow: GET, POST');
fail(404, 'NOT_FOUND', 'API endpoint not found.');
}

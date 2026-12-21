<?php
declare(strict_types=1);
/*
 * Production helper (CLI only). Never prints secrets.
 *   php production_db.php init-config   create ~/private/playerhub-production/config.php from the staging config
 *                                       (same mail, same owner, same DB user), database name sb_playerhub_prod, no Stripe
 *   php production_db.php check         connect, scope-check the database name, count tables
 *   php production_db.php apply FILE    run a structure-only SQL file (CREATE TABLE IF NOT EXISTS ...)
 *   php production_db.php dump DIR      write a full SQL backup of the production database into DIR
 */
if (PHP_SAPI !== 'cli') { exit(1); }
$home = rtrim((string)getenv('HOME'), '/');
$dir = $home . '/private/playerhub-production';
$cfgPath = $dir . '/config.php';
const PROD_DB = 'sb_playerhub_prod';
$mode = $argv[1] ?? '';

function out(string $m): void { fwrite(STDOUT, $m . PHP_EOL); }
function connect(array $c): PDO {
    $d = $c['db'] ?? [];
    $name = (string)($d['database'] ?? '');
    if ($name === 'sb_playerhub_test' || !preg_match('/^[A-Za-z0-9_]*playerhub[A-Za-z0-9_]*$/', $name)) { out('REFUSED: database name is not a production database'); exit(3); }
    return new PDO('mysql:host=' . $d['host'] . ';port=' . $d['port'] . ';dbname=' . $name . ';charset=utf8mb4', $d['username'], $d['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
}

if ($mode === 'init-config') {
    // Optional owner-provided database credentials arrive as JSON on stdin (never on the command line).
    $in = json_decode((string)stream_get_contents(STDIN), true);
    $own = is_array($in) && !empty($in['username']) && !empty($in['password']) && !empty($in['database']) ? $in : null;
    if (is_file($cfgPath) && !$own) { out('CONFIG_EXISTS (left untouched)'); exit(0); }
    $stagingPath = $home . '/private/playerhub/config.php';
    if (!is_file($stagingPath)) { out('NO_STAGING_CONFIG'); exit(2); }
    $s = require $stagingPath;
    $c = [
        'db' => ['host' => $s['db']['host'], 'port' => $s['db']['port'], 'database' => $own['database'] ?? PROD_DB, 'username' => $own['username'] ?? $s['db']['username'], 'password' => $own['password'] ?? $s['db']['password'], 'charset' => 'utf8mb4'],
        'mail' => $s['mail'] ?? ['enabled' => false],
        'oauth' => $s['oauth'] ?? [],
        'owner' => $s['owner'] ?? ['emails' => []],
        'features' => ['leonida_plus' => false, 'leonida_plus_billing' => false],
        'stripe' => ['enabled' => false],
    ];
    if (!is_dir($dir)) { mkdir($dir, 0700, true); }
    foreach (['lib', 'scripts'] as $sub) { if (!is_dir("$dir/$sub")) { mkdir("$dir/$sub", 0755, true); } }
    file_put_contents($cfgPath, "<?php\nreturn " . var_export($c, true) . ";\n");
    chmod($cfgPath, 0600);
    out('CONFIG_CREATED (database ' . $c['db']['database'] . ', own user: ' . ($own ? 'yes' : 'no') . ', no payment settings, secrets not shown)');
    exit(0);
}
if (!is_file($cfgPath)) { out('NO_PRODUCTION_CONFIG'); exit(2); }
$config = require $cfgPath;
try { $pdo = connect($config); } catch (Throwable $e) {
    out('DB_CONNECT_FAILED sqlstate=' . $e->getCode());
    out('Hint: database ' . PROD_DB . ' must exist and the staging database user must have access to it.');
    exit(4);
}
$tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
if ($mode === 'check') { out('DB_OK tables=' . count($tables)); exit(0); }
if ($mode === 'apply') {
    $file = $argv[2] ?? '';
    $sql = is_file($file) ? (string)file_get_contents($file) : '';
    if ($sql === '') { out('REFUSED: schema file missing'); exit(5); }
    $n = 0;
    foreach (preg_split('/;\s*\n/', $sql) as $stmt) {
        $stmt = trim(preg_replace('/^--.*$/m', '', $stmt));
        if ($stmt === '') continue;
        if (!preg_match('/^(CREATE TABLE IF NOT EXISTS |SET FOREIGN_KEY_CHECKS=[01]$)/', $stmt)) { out('REFUSED: only CREATE TABLE IF NOT EXISTS is allowed'); exit(5); }
        $pdo->exec($stmt); $n++;
    }
    $after = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    out("SCHEMA_APPLIED statements=$n tables=" . count($after));
    exit(count($after) >= 31 ? 0 : 6);
}
if ($mode === 'dump') {
    $to = rtrim($argv[2] ?? '', '/');
    if ($to === '') exit(1);
    if (!is_dir($to)) mkdir($to, 0700, true);
    $fh = fopen($to . '/' . PROD_DB . '.sql', 'w');
    foreach ($tables as $t) {
        fwrite($fh, "DROP TABLE IF EXISTS `$t`;\n" . $pdo->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1] . ";\n");
        $st = $pdo->query("SELECT * FROM `$t`", PDO::FETCH_NUM);
        while ($r = $st->fetch()) { fwrite($fh, "INSERT INTO `$t` VALUES (" . implode(',', array_map(fn($v) => $v === null ? 'NULL' : $pdo->quote((string)$v), $r)) . ");\n"); }
    }
    fclose($fh); chmod($to . '/' . PROD_DB . '.sql', 0600);
    out('DUMP_WRITTEN tables=' . count($tables));
    exit(0);
}
out('unknown mode'); exit(1);

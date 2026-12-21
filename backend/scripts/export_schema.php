<?php
declare(strict_types=1);
/* Read-only: prints CREATE TABLE statements (structure only, no rows) of the staging database. */
$home = rtrim((string)getenv('HOME'), '/');
$config = require $home . '/private/playerhub/config.php';
$d = $config['db'];
if (($d['database'] ?? '') !== 'sb_playerhub_test') { fwrite(STDERR, "blocked: not the staging database\n"); exit(3); }
$pdo = new PDO('mysql:host=' . $d['host'] . ';port=' . $d['port'] . ';dbname=' . $d['database'] . ';charset=utf8mb4', $d['username'], $d['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
echo "-- SocialBoost Player Hub schema (structure only), exported from staging\n";
echo "SET FOREIGN_KEY_CHECKS=0;\n";
foreach ($pdo->query('SHOW FULL TABLES WHERE Table_type="BASE TABLE"')->fetchAll(PDO::FETCH_NUM) as $row) {
    $t = $row[0];
    $c = $pdo->query('SHOW CREATE TABLE `' . str_replace('`', '', $t) . '`')->fetch(PDO::FETCH_NUM)[1];
    $c = preg_replace('/^CREATE TABLE /', 'CREATE TABLE IF NOT EXISTS ', $c);
    $c = preg_replace('/ AUTO_INCREMENT=\d+/', '', $c);
    echo "\n$c;\n";
}
echo "\nSET FOREIGN_KEY_CHECKS=1;\n";

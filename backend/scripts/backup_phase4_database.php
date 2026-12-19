<?php
declare(strict_types=1);

/* Verified SQL backup of the isolated Player Hub staging database. */
$home = rtrim((string)getenv('HOME'), '/');
$configPath = $home . '/private/playerhub/config.php';
if ($home === '' || !is_file($configPath)) {
    fwrite(STDERR, "Database backup blocked: private staging config is missing.\n");
    exit(2);
}
$config = require $configPath;
$db = is_array($config) ? ($config['db'] ?? []) : [];
if (($db['database'] ?? '') !== 'sb_playerhub_test') {
    fwrite(STDERR, "Database backup blocked: database scope is not sb_playerhub_test.\n");
    exit(3);
}
$pdo = null;
$dumpPath = '';
try {
    $pdo = new PDO(
        'mysql:host=' . $db['host'] . ';port=' . $db['port'] . ';dbname=' . $db['database'] . ';charset=utf8mb4',
        $db['username'],
        $db['password'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
    $root = $home . '/player-hub-deploy-backups';
    if (!is_dir($root) && !mkdir($root, 0700, true) && !is_dir($root)) throw new RuntimeException('Unable to create private backup directory.');
    @chmod($root, 0700);
    $stamp = gmdate('Ymd\\THis\\Z');
    $dir = $root . '/' . $stamp . '-database';
    if (!mkdir($dir, 0700)) throw new RuntimeException('Unable to create unique database backup directory.');
    $dumpPath = $dir . '/sb_playerhub_test.sql';
    $handle = fopen($dumpPath, 'xb');
    if ($handle === false) throw new RuntimeException('Unable to create SQL dump.');
    $write = static function (string $text) use ($handle): void {
        if (fwrite($handle, $text) === false) throw new RuntimeException('Unable to write SQL dump.');
    };
    $pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $pdo->beginTransaction();
    $write("-- SocialBoost Player Hub staging database backup\n");
    $write("-- Database: sb_playerhub_test\n");
    $write("-- Created UTC: " . gmdate('c') . "\n");
    $write("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");
    $tables = $pdo->query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME")->fetchAll(PDO::FETCH_COLUMN);
    if (!$tables) throw new RuntimeException('No base tables found; refusing to create an empty backup.');
    $rowCount = 0;
    $tick = chr(96);
    foreach ($tables as $table) {
        $quotedTable = $tick . str_replace($tick, $tick . $tick, (string)$table) . $tick;
        $create = $pdo->query('SHOW CREATE TABLE ' . $quotedTable)->fetch(PDO::FETCH_NUM);
        if (!isset($create[1]) || !is_string($create[1])) throw new RuntimeException('Could not read table definition for ' . $table);
        $write("\n-- Structure for " . $table . "\n" . $create[1] . ";\n");
        $stmt = $pdo->query('SELECT * FROM ' . $quotedTable);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $columns = [];
            $values = [];
            foreach ($row as $column => $value) {
                $columns[] = $tick . str_replace($tick, $tick . $tick, (string)$column) . $tick;
                if ($value === null) $values[] = 'NULL';
                else {
                    $quoted = $pdo->quote((string)$value);
                    if (!is_string($quoted)) throw new RuntimeException('Could not safely encode a value in ' . $table . '.' . $column);
                    $values[] = $quoted;
                }
            }
            $write('INSERT INTO ' . $quotedTable . ' (' . implode(', ', $columns) . ') VALUES (' . implode(', ', $values) . ");\n");
            $rowCount++;
        }
        $stmt->closeCursor();
    }
    $write("\nSET FOREIGN_KEY_CHECKS=1;\n");
    $pdo->commit();
    if (!fclose($handle)) throw new RuntimeException('Could not close SQL dump.');
    @chmod($dumpPath, 0600);
    clearstatcache(true, $dumpPath);
    $bytes = filesize($dumpPath);
    if (!is_int($bytes) || $bytes < 100) throw new RuntimeException('SQL dump is unexpectedly small.');
    $hash = hash_file('sha256', $dumpPath);
    if (!is_string($hash) || strlen($hash) !== 64) throw new RuntimeException('Could not calculate SQL dump checksum.');
    $metadata = [
        'database' => 'sb_playerhub_test',
        'created_utc' => gmdate('c'),
        'tables' => count($tables),
        'rows' => $rowCount,
        'bytes' => $bytes,
        'sha256' => $hash,
        'dump' => basename($dumpPath),
        'restore_note' => 'Import this SQL file into a NEW, empty staging database using Plesk phpMyAdmin. Verify the restored tables before changing private/playerhub/config.php. Never import over production.'
    ];
    $metaPath = $dir . '/backup-manifest.json';
    if (file_put_contents($metaPath, json_encode($metadata, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX) === false) throw new RuntimeException('Could not write backup manifest.');
    @chmod($metaPath, 0600);
    if (file_put_contents($dir . '/RESTORE.txt', $metadata['restore_note'] . "\nSHA-256: " . $hash . "\n", LOCK_EX) === false) throw new RuntimeException('Could not write restore instructions.');
    @chmod($dir . '/RESTORE.txt', 0600);
    echo "Verified staging database backup created.\n";
    echo "Backup directory: " . $dir . "\n";
    echo "Tables: " . count($tables) . "; rows: " . $rowCount . "; bytes: " . $bytes . "\n";
    echo "SHA-256: " . $hash . "\n";
} catch (Throwable $e) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    if ($dumpPath !== '' && is_file($dumpPath)) @unlink($dumpPath);
    fwrite(STDERR, "Database backup failed: " . $e->getMessage() . "\n");
    exit(1);
}

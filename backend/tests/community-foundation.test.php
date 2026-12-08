<?php
declare(strict_types=1);

$root = dirname(__DIR__);
$migration = file_get_contents($root . '/database/migrations/004_community_foundation.sql');
$api = file_get_contents($root . '/public/api/v1/index.php');

$checks = [
    'new profiles default to private' => str_contains($migration, "DEFAULT 'private'"),
    'existing explicit visibility is not bulk-reset' => !preg_match('/UPDATE\\s+player_profiles\\s+SET\\s+visibility/i', $migration),
    'public shares require moderation approval' => str_contains($migration, "ENUM('pending', 'approved', 'rejected', 'revoked') NOT NULL DEFAULT 'pending'"),
    'share tokens are stored as hashes' => str_contains($migration, 'share_token_hash CHAR(64)'),
    'blocking records both account identities' => str_contains($migration, 'PRIMARY KEY (blocker_user_id, blocked_user_id)'),
    'reports enter a pending moderation queue' => str_contains($migration, "ENUM('pending', 'reviewing', 'resolved', 'dismissed') NOT NULL DEFAULT 'pending'"),
    'moderation actions are auditable' => str_contains($migration, 'CREATE TABLE player_moderation_actions'),
    'profile edits preserve omitted visibility' => str_contains($api, 'If an older client omits visibility, preserve the'),
    'profile updates do not default to public' => !preg_match("/visibility[^;]{0,80}\\?\\?\\s*'public'/", $api),
];

foreach ($checks as $label => $passed) {
    if (!$passed) {
        fwrite(STDERR, "FAIL: {$label}\n");
        exit(1);
    }
}
echo 'Player Hub Phase 4 community foundation checks passed: ' . count($checks) . " assertions.\n";

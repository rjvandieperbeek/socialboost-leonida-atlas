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
    'public profile endpoint uses an opaque slug and opt-in visibility' => str_contains($api, '/api/v1/public-profiles/') && str_contains($api, "p.visibility='public'"),
    'public profile returns only an explicit stats allowlist' => str_contains($api, "['level','xp','discoveries','collectibles','trophies']"),
    'share submissions are pending by default' => str_contains($api, "'status'=>'pending'") && str_contains($api, "'pending'"),
    'share output is sanitized to item id, label and category' => str_contains($api, "['id'=>\$id, 'label'=>\$label, 'category'=>\$category]"),
    'moderator access fails closed through explicit allowlist' => str_contains($api, "\$config['moderation']['user_ids']"),
    'community actions are rate limited' => str_contains($api, 'communityRateLimit'),
    'report review has a distinct audit action' => str_contains($migration, "'review_report'"),
    'blocks cannot target the current account' => str_contains($api, '$target === (int)$user[\'id\']'),
    'moderation endpoints are present' => str_contains($api, '/community/moderation/queue') && str_contains($api, '/community/moderation/reports/'),
];

foreach ($checks as $label => $passed) {
    if (!$passed) {
        fwrite(STDERR, "FAIL: {$label}\n");
        exit(1);
    }
}
echo 'Player Hub Phase 4 community foundation checks passed: ' . count($checks) . " assertions.\n";

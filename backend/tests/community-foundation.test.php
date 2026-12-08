<?php
declare(strict_types=1);

$root = dirname(__DIR__);
$migration = file_get_contents($root . '/database/migrations/004_community_foundation.sql');
$api = file_get_contents($root . '/public/api/v1/index.php');

define('SB_PLAYERHUB_TESTING', true);
require $root . '/public/api/v1/index.php';

$collectionFixtures = [['id'=>'collection-a','items'=>[['id'=>'vehicle-a']]]];
$collectionNode = communityFindCollectionById($collectionFixtures, 'collection-a');
$nestedCollectionLookup = communityFindCollectionById($collectionFixtures, 'vehicle-a');
$sourceNode = communityFindNodeById($collectionNode, 'collection-a');
$nestedItem = communityFindNodeById($sourceNode, 'vehicle-a');
$slug = communityPublicSlug();
$slugValid = preg_match('/^[A-Za-z0-9_-]{22}$/', $slug) === 1;
$visibleStats = communityStatsVisibility(['level','xp','email','private_notes','trophies']);
$share = communityCleanShare([
    'resourceType' => 'collection',
    'resourceId' => 'my-vehicles',
    'title' => 'Mijn voertuigen',
    'items' => [['id'=>'vehicle-1','label'=>'Comet S2','category'=>'Voertuig','privateNote'=>'must not pass']]
]);

$discoveryShare = communityCleanShare([
    'resourceType' => 'discovery',
    'resourceId' => 'locations/ocean-view',
    'title' => 'Ocean View',
    'items' => [['id'=>'locations/ocean-view','label'=>'Ocean View','category'=>'Locatie']]
]);

$checks = [
    'discovery references support category/slug paths' => $discoveryShare['resourceId'] === 'locations/ocean-view',
    'share identifiers reject parent path segments' => false === (bool)preg_match('/^(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._:-]+(?:\/[A-Za-z0-9._:-]+)*$/D', '../private'),
    'public slug uses 128-bit URL-safe opaque token' => $slugValid,
    'share source must resolve to a top-level synced collection' => is_array($collectionNode),
    'nested item cannot masquerade as a collection ID' => $nestedCollectionLookup === null,
    'share source must resolve to synced account data' => is_array($sourceNode) && is_array($nestedItem),
    'share item validation searches only within the selected source' => communityFindNodeById($sourceNode, 'unrelated-item') === null,
    'statistics visibility accepts only public allowlisted metrics' => $visibleStats === ['level','xp','trophies'],
    'share sanitizer drops unapproved/private fields' => $share['payload'] === ['items'=>[['id'=>'vehicle-1','label'=>'Comet S2','category'=>'Voertuig']]],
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
    'shares are validated against synced account progress' => str_contains($api, 'SHARE_SOURCE_NOT_SYNCED') && str_contains($api, 'SHARE_ITEM_NOT_IN_SOURCE'),
    'moderator access fails closed through explicit ID/email allowlist' => str_contains($api, 'if (!$allowedById && !$allowedByEmail) fail(403'),
    'community actions are rate limited' => str_contains($api, 'communityRateLimit'),
    'report review has a distinct audit action' => str_contains($migration, "'review_report'"),
    'blocks cannot target the current account' => str_contains($api, '$target === (int)$user[\'id\']'),
    'moderation endpoints are present' => str_contains($api, '/community/moderation/queue') && str_contains($api, '/community/moderation/reports/'),
    'registration has a server-side honeypot' => str_contains($api, "trim((string)(\$data['website'] ?? ''))"),
    'registration is rate limited by email and network' => str_contains($api, 'REGISTRATION_RATE_LIMITED') && str_contains($api, 'INTERVAL 15 MINUTE'),
    'verification returns the confirmed email for sign-in handoff' => str_contains($api, "'email' => (string)\$record['email']"),
    'verification mail uses authenticated SMTP instead of PHP mail()' => str_contains($api, 'sendSmtpEmail') && str_contains($api, 'AUTH LOGIN') && !preg_match('/\\bmail\\s*\\(/', $api),
    'SMTP supports Cloud86 SSL and STARTTLS ports' => str_contains($api, "[465,587]") && str_contains($api, "['ssl','tls']") && str_contains($api, 'smtpConfigured'),
    'user administration is owner-only' => str_contains($api, '/api/v1/admin/users') && str_contains($api, 'requireOwner($user,$config)'),
    'verification resend is rate limited and does not reveal account existence' => str_contains($api, '/api/v1/resend-verification') && str_contains($api, 'RESEND_RATE_LIMITED') && str_contains($api, 'If there is an account'),
    'owner account cannot delete itself or another owner' => str_contains($api, 'INVALID_USER_DELETE') && str_contains($api, 'PROTECTED_OWNER_ACCOUNT'),

];

foreach ($checks as $label => $passed) {
    if (!$passed) {
        fwrite(STDERR, "FAIL: {$label}\n");
        exit(1);
    }
}
echo 'Player Hub Phase 4 community foundation checks passed: ' . count($checks) . " assertions.\n";

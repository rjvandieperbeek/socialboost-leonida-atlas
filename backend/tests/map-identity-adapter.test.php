<?php
declare(strict_types=1);

require __DIR__ . '/../lib/MapIdentityAdapter.php';

$assertions = 0;
$expect = static function (bool $condition, string $message) use (&$assertions): void {
    $assertions++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
};

$collisions = [
    'p:Rusty Anchor@0.596,0.788',
    'p:24/7 (West Mount Kalaga)@0.461,0.192',
    "p:Brian's Boat Works & Marina@0.570,0.817",
    'p:Fleeca Field@0.632,0.489',
];

$unmapped = \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('L123', 'legacy:old-key');
$expect($unmapped['status'] === 'unmapped', 'unknown Atlas IDs never receive an inferred legacy identity');
$expect($unmapped['canonical_id'] === null, 'unmapped Atlas IDs cannot become XP canonical IDs');
$expect($unmapped['legacy_key'] === 'legacy:old-key', 'existing legacy discovery key is preserved unchanged');

$mapped = \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('L123', 'legacy:old-key', ['L123' => 'businesses/reviewed-entry']);
$expect($mapped['status'] === 'mapped', 'an explicit reviewed alias can be resolved');
$expect($mapped['canonical_id'] === 'businesses/reviewed-entry', 'only the exact allowlisted canonical ID is returned');

foreach ($collisions as $collision) {
    $result = \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('L999', $collision, [], $collisions);
    $expect($result['status'] === 'ambiguous', 'each known rounded-key collision is quarantined');
    $expect($result['canonical_id'] === null, 'ambiguous legacy keys cannot become XP identities');
}

$aliasCollision = \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('L777', null, ['L777' => $collisions[0]], $collisions);
$expect($aliasCollision['status'] === 'ambiguous', 'an alias cannot bypass collision quarantine');

$emptyLegacy = \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('region:vice-city', null);
$expect($emptyLegacy['status'] === 'unmapped', 'region IDs also require an explicit reviewed alias');

$thrown = false;
try {
    \SocialBoost\PlayerHub\Map\resolveAtlasDiscoveryIdentity('', null);
} catch (InvalidArgumentException $error) {
    $thrown = true;
}
$expect($thrown, 'empty Atlas IDs are rejected');


$storyJason = \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$storyLucia = \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$storyShared = \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$online = \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('gta_online', 'locations/vice-city');
$expect($storyJason === $storyLucia && $storyLucia === $storyShared, 'Jason, Lucia and Shared resolve to one account-wide Story Mode XP identity');
$expect($storyJason !== $online, 'Story Mode and GTA Online use separate XP identities');
$expect($storyJason === 'story_mode:locations/vice-city', 'scoped discovery identity retains the canonical place ID');

$invalidScope = false;
try {
    \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('unknown', 'locations/vice-city');
} catch (InvalidArgumentException $error) {
    $invalidScope = true;
}
$expect($invalidScope, 'unknown game scopes cannot produce XP identities');

$invalidCanonicalId = false;
try {
    \\SocialBoost\\PlayerHub\\Map\\buildScopedDiscoveryXpIdentity('story_mode', '');
} catch (InvalidArgumentException $error) {
    $invalidCanonicalId = true;
}
$expect($invalidCanonicalId, 'empty canonical IDs cannot produce XP identities');

echo "Map identity adapter tests passed: {$assertions} assertions.\n";

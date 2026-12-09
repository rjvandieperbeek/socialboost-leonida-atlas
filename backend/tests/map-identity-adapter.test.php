<?php
declare(strict_types=1);

use function SocialBoost\PlayerHub\Map\buildScopedDiscoveryXpIdentity;
use function SocialBoost\PlayerHub\Map\resolveLegacyMapPinIdentity;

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



$knownWikiIds = ['locations/vice-city', 'businesses/fleeca'];
$resolvedEntry = resolveLegacyMapPinIdentity('businesses/fleeca', null, $knownWikiIds, 'p:fleeca@0.632,0.489');
$expect($resolvedEntry['status'] === 'resolved', 'an entry reference resolves only when present in the merged wiki');
$expect($resolvedEntry['canonical_id'] === 'businesses/fleeca', 'resolved entry references retain their exact section/slug ID');

$resolvedLocation = resolveLegacyMapPinIdentity(null, 'vice-city', $knownWikiIds, 'p:vice-city@0.673,0.518');
$expect($resolvedLocation['canonical_id'] === 'locations/vice-city', 'location slugs are normalized and checked against the wiki');

$unresolvedOne = resolveLegacyMapPinIdentity('missions/not-in-wiki-one', null, $knownWikiIds, 'p:legacy-one@0.111,0.222');
$expect($unresolvedOne['status'] === 'fallback', 'an unknown entry reference falls back instead of masquerading as a wiki identity');
$expect($unresolvedOne['canonical_id'] === null, 'an unknown entry reference cannot become an XP canonical ID');
$expect($unresolvedOne['legacy_key'] === 'p:legacy-one@0.111,0.222', 'the first unresolved reference preserves its legacy discovery key');

$unresolvedTwo = resolveLegacyMapPinIdentity(null, 'not-in-wiki-two', $knownWikiIds, 'p:legacy-two@0.333,0.444');
$expect($unresolvedTwo['status'] === 'fallback', 'an unknown location reference falls back instead of masquerading as a wiki identity');
$expect($unresolvedTwo['canonical_id'] === null, 'an unknown location reference cannot become an XP canonical ID');
$expect($unresolvedTwo['legacy_key'] === 'p:legacy-two@0.333,0.444', 'the second unresolved reference preserves its legacy discovery key');

$noReference = resolveLegacyMapPinIdentity(null, null, $knownWikiIds, 'p:unlinked-pin@0.5,0.5');
$expect($noReference['status'] === 'fallback', 'unlinked pins retain their generated legacy identity');

$invalidFallback = false;
try {
    resolveLegacyMapPinIdentity('locations/vice-city', null, $knownWikiIds, '');
} catch (InvalidArgumentException $error) {
    $invalidFallback = true;
}
$expect($invalidFallback, 'empty legacy fallback keys are rejected');

$storyJason = buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$storyLucia = buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$storyShared = buildScopedDiscoveryXpIdentity('story_mode', 'locations/vice-city');
$online = buildScopedDiscoveryXpIdentity('gta_online', 'locations/vice-city');
$expect($storyJason === $storyLucia && $storyLucia === $storyShared, 'Jason, Lucia and Shared resolve to one account-wide Story Mode XP identity');
$expect($storyJason !== $online, 'Story Mode and GTA Online use separate XP identities');
$expect($storyJason === 'story_mode:locations/vice-city', 'scoped discovery identity retains the canonical place ID');

$invalidScope = false;
try {
    buildScopedDiscoveryXpIdentity('unknown', 'locations/vice-city');
} catch (InvalidArgumentException $error) {
    $invalidScope = true;
}
$expect($invalidScope, 'unknown game scopes cannot produce XP identities');

$invalidCanonicalId = false;
try {
    buildScopedDiscoveryXpIdentity('story_mode', '');
} catch (InvalidArgumentException $error) {
    $invalidCanonicalId = true;
}
$expect($invalidCanonicalId, 'empty canonical IDs cannot produce XP identities');

echo "Map identity adapter tests passed: {$assertions} assertions.\n";

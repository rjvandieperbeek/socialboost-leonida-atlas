<?php
declare(strict_types=1);

namespace SocialBoost\\PlayerHub\\Map;

use InvalidArgumentException;

/**
 * Read-only bridge between Atlas catalogue IDs and legacy discovery keys.
 *
 * No fuzzy/name matching and no implicit ID conversion is performed. Only
 * reviewed aliases supplied by the caller can bridge the two ID families.
 * Legacy keys are returned unchanged unless they are known ambiguous.
 *
 * @param array<string,string> $verifiedAliases Atlas ID => canonical legacy key
 * @param list<string> $ambiguousLegacyKeys Legacy keys known to identify >1 pin
 * @return array{status:string,atlas_id:string,legacy_key:?string,canonical_id:?string,reason:string}
 */
function resolveAtlasDiscoveryIdentity(
    string $atlasId,
    ?string $legacyKey,
    array $verifiedAliases = [],
    array $ambiguousLegacyKeys = []
): array {
    $atlasId = trim($atlasId);
    if ($atlasId === '' || strlen($atlasId) > 191) {
        throw new InvalidArgumentException('Invalid Atlas ID.');
    }

    foreach ($verifiedAliases as $sourceId => $targetKey) {
        if (!is_string($sourceId) || !is_string($targetKey) || trim($sourceId) === '' || trim($targetKey) === '') {
            throw new InvalidArgumentException('Alias manifest must contain non-empty string pairs.');
        }
    }

    $alias = $verifiedAliases[$atlasId] ?? null;
    if ($alias !== null) {
        if (in_array($alias, $ambiguousLegacyKeys, true)) {
            return [
                'status' => 'ambiguous',
                'atlas_id' => $atlasId,
                'legacy_key' => $alias,
                'canonical_id' => null,
                'reason' => 'verified alias points to a colliding legacy key'
            ];
        }
        return [
            'status' => 'mapped',
            'atlas_id' => $atlasId,
            'legacy_key' => $alias,
            'canonical_id' => $alias,
            'reason' => 'explicit reviewed alias'
        ];
    }

    if ($legacyKey !== null && in_array($legacyKey, $ambiguousLegacyKeys, true)) {
        return [
            'status' => 'ambiguous',
            'atlas_id' => $atlasId,
            'legacy_key' => $legacyKey,
            'canonical_id' => null,
            'reason' => 'legacy key is shared by multiple map pins'
        ];
    }

    return [
        'status' => 'unmapped',
        'atlas_id' => $atlasId,
        'legacy_key' => $legacyKey,
        'canonical_id' => null,
        'reason' => 'no reviewed alias; preserve legacy discovery independently'
    ];
}

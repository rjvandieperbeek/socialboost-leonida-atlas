<?php
declare(strict_types=1);

namespace SocialBoost\PlayerHub\Map;

use InvalidArgumentException;

const AMBIGUOUS_LEGACY_MAP_KEYS = [
    'p:Rusty Anchor@0.596,0.788',
    'p:24/7 (West Mount Kalaga)@0.461,0.192',
    "p:Brian's Boat Works & Marina@0.570,0.817",
    'p:Fleeca Field@0.632,0.489',
];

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

    $ambiguousLegacyKeys = array_values(array_unique(array_merge(
        AMBIGUOUS_LEGACY_MAP_KEYS,
        $ambiguousLegacyKeys
    )));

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

/**
 * Build the XP event identity for a resolved map discovery.
 *
 * The game mode is part of the identity, while the active protagonist is
 * deliberately excluded: Jason, Lucia and Shared discoveries for the same
 * canonical place must award account XP only once within a game mode.
 * Story Mode and GTA Online remain independent XP scopes.
 */
function buildScopedDiscoveryXpIdentity(string $gameScope, string $canonicalId): string
{
    $allowedScopes = ['story_mode', 'gta_online'];
    $canonicalId = trim($canonicalId);
    if (!in_array($gameScope, $allowedScopes, true)) {
        throw new InvalidArgumentException('Invalid discovery game scope.');
    }
    if ($canonicalId === '' || strlen($canonicalId) > 191) {
        throw new InvalidArgumentException('Invalid canonical discovery ID.');
    }
    return $gameScope . ':' . $canonicalId;
}

/**
 * Resolve a legacy map marker reference using the exact upstream wiki identity.
 *
 * A raw `entry` value is not trusted by itself: it must exist in the supplied
 * runtime wiki ID set. A raw `location` slug is normalized to locations/<slug>
 * and receives the same existence check. Unknown references retain the
 * generated legacy fallback key; they never become canonical XP identities.
 *
 * @param list<string> $knownEntryIds Exact section/slug IDs from the merged wiki.
 * @return array{status:string,reference:?string,canonical_id:?string,legacy_key:string,reason:string}
 */
function resolveLegacyMapPinIdentity(
    ?string $entryReference,
    ?string $locationSlug,
    array $knownEntryIds,
    string $fallbackKey
): array {
    $fallbackKey = trim($fallbackKey);
    if ($fallbackKey === '' || strlen($fallbackKey) > 255) {
        throw new InvalidArgumentException('Invalid legacy fallback key.');
    }

    foreach ($knownEntryIds as $knownId) {
        if (!is_string($knownId) || trim($knownId) === '') {
            throw new InvalidArgumentException('Known entry IDs must be non-empty strings.');
        }
    }

    $reference = null;
    if (is_string($entryReference) && trim($entryReference) !== '') {
        $reference = trim($entryReference);
    } elseif (is_string($locationSlug) && trim($locationSlug) !== '') {
        $reference = 'locations/' . trim($locationSlug);
    }

    if ($reference !== null && in_array($reference, $knownEntryIds, true)) {
        return [
            'status' => 'resolved',
            'reference' => $reference,
            'canonical_id' => $reference,
            'legacy_key' => $reference,
            'reason' => 'reference exists in the merged runtime wiki'
        ];
    }

    return [
        'status' => 'fallback',
        'reference' => $reference,
        'canonical_id' => null,
        'legacy_key' => $fallbackKey,
        'reason' => $reference === null
            ? 'marker has no encyclopedia reference'
            : 'reference is absent from the merged runtime wiki'
    ];
}

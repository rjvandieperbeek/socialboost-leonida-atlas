<?php
declare(strict_types=1);

namespace SocialBoost\PlayerHub\Progression;

use InvalidArgumentException;

/**
 * Pure claim planner. It does not write to the database or award XP itself.
 *
 * A claim is unique per account + game mode + event type + entity type +
 * canonical activity ID. Character is metadata only, so Jason/Lucia/Shared
 * cannot earn duplicate account XP for the same Story Mode activity.
 *
 * @param list<array<string,mixed>> $candidates
 * @param list<string> $claimedKeys Previously awarded claim keys.
 * @param list<array<string,mixed>> $pendingClaims Durable pending claims from storage.
 * @param array<string,int> $dailyCounts Counts already awarded today, by event type.
 * @param array<string,int|null> $dailyLimits Daily caps by event type; null means unlimited.
 * @return array{awarded:list<array<string,mixed>>,pending:list<array<string,mixed>>,dailyCounts:array<string,int>}
 */
function planClaims(
    array $candidates,
    array $claimedKeys,
    array $pendingClaims,
    array $dailyCounts,
    array $dailyLimits
): array {
    $claimed = array_fill_keys($claimedKeys, true);
    $pendingByKey = [];

    $normalise = static function (array $claim): array {
        $mode = (string)($claim['game_mode'] ?? '');
        $character = (string)($claim['character'] ?? '');
        $eventType = (string)($claim['event_type'] ?? '');
        $entityType = (string)($claim['entity_type'] ?? '');
        $canonicalId = trim((string)($claim['canonical_id'] ?? ''));
        $xp = filter_var($claim['xp'] ?? null, FILTER_VALIDATE_INT);

        if (!in_array($mode, ['story_mode', 'gta_online'], true)) {
            throw new InvalidArgumentException('Unsupported game mode.');
        }
        $validCharacters = $mode === 'story_mode' ? ['jason', 'lucia', 'shared'] : ['online'];
        if (!in_array($character, $validCharacters, true)) {
            throw new InvalidArgumentException('Character scope does not match game mode.');
        }
        foreach ([$eventType, $entityType] as $part) {
            if ($part === '' || !preg_match('/^[a-z][a-z0-9_]{0,31}$/', $part)) {
                throw new InvalidArgumentException('Invalid event or entity type.');
            }
        }
        if ($canonicalId === '' || strlen($canonicalId) > 191 || $xp === false || $xp < 1) {
            throw new InvalidArgumentException('Invalid canonical ID or XP value.');
        }

        $key = hash('sha256', implode('|', [$mode, $eventType, $entityType, $canonicalId]));
        // Before mode scoping existed, all XP ledger keys used this legacy
        // form. Existing rows are treated as Story Mode during compatibility.
        $legacyKey = $mode === 'story_mode'
            ? hash('sha256', implode('|', [$eventType, $entityType, $canonicalId]))
            : null;
        return [
            'claim_key' => $key,
            'legacy_claim_key' => $legacyKey,
            'game_mode' => $mode,
            'character' => $character,
            'event_type' => $eventType,
            'entity_type' => $entityType,
            'canonical_id' => $canonicalId,
            'xp' => $xp
        ];
    };

    // Pending claims are considered before newly observed activity, so old
    // valid progress is not starved by a continuous stream of new discoveries.
    $queue = [];
    $isAlreadyClaimed = static function (array $claim) use (&$claimed): bool {
        return isset($claimed[$claim['claim_key']])
            || (is_string($claim['legacy_claim_key'] ?? null) && isset($claimed[$claim['legacy_claim_key']]));
    };
    foreach ($pendingClaims as $claim) {
        if (!is_array($claim)) {
            throw new InvalidArgumentException('Pending claims must be records.');
        }
        $normal = $normalise($claim);
        $key = $normal['claim_key'];
        if (!$isAlreadyClaimed($normal) && !isset($pendingByKey[$key])) {
            $pendingByKey[$key] = true;
            $queue[] = $normal;
        }
    }

    foreach ($candidates as $claim) {
        if (!is_array($claim)) {
            throw new InvalidArgumentException('Candidates must be records.');
        }
        $normal = $normalise($claim);
        $key = $normal['claim_key'];
        if (!$isAlreadyClaimed($normal) && !isset($pendingByKey[$key])) {
            $pendingByKey[$key] = true;
            $queue[] = $normal;
        }
    }

    $awarded = [];
    $pending = [];
    foreach ($queue as $claim) {
        $type = $claim['event_type'];
        if (!array_key_exists($type, $dailyLimits)) {
            throw new InvalidArgumentException('No daily-limit policy exists for this event type.');
        }
        $limit = $dailyLimits[$type];
        if ($limit !== null && (!is_int($limit) || $limit < 0)) {
            throw new InvalidArgumentException('Daily limits must be non-negative integers or null.');
        }
        $count = max(0, (int)($dailyCounts[$type] ?? 0));

        if ($limit !== null && $count >= $limit) {
            $pending[] = $claim;
            continue;
        }

        $awarded[] = $claim;
        $dailyCounts[$type] = $count + 1;
    }

    return [
        'awarded' => $awarded,
        'pending' => $pending,
        'dailyCounts' => $dailyCounts
    ];
}

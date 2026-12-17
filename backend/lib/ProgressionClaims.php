<?php
declare(strict_types=1);

namespace SocialBoost\PlayerHub\Progression;

use PDO;
use RuntimeException;

/**
 * Durable, account-wide XP claims for newly observed progress.
 *
 * The caller must run this inside the existing progress-sync transaction.
 * The progression row lock serializes all claim processing for one account.
 * Pending claims are evaluated before new claims; daily caps remain per
 * account + event type, matching the existing progression rules.
 */
function awardNewProgressClaims(PDO $pdo, int $userId, array $before, array $after, string $sourceSystem = 'legacy_import'): int
{
    if (!in_array($sourceSystem, ['legacy_import','gta6_hq_web','socialboost'], true)) {
        throw new RuntimeException('Invalid progress source system.');
    }
    $createLock = $pdo->prepare('INSERT IGNORE INTO player_progression (user_id) VALUES (?)');
    $createLock->execute([$userId]);
    $lock = $pdo->prepare('SELECT user_id FROM player_progression WHERE user_id=? FOR UPDATE');
    $lock->execute([$userId]);
    if (!$lock->fetchColumn()) {
        throw new RuntimeException('Progression claim lock could not be acquired.');
    }

    $rules = [
        ['part' => 'discovered', 'type' => 'discovery', 'entity' => 'encyclopedia_entry', 'xp' => 10, 'limit' => 5],
        ['part' => 'collectible-ticks', 'type' => 'collectible', 'entity' => 'collectible', 'xp' => 5, 'limit' => 10],
        ['part' => 'guide-checks', 'type' => 'guide_step', 'entity' => 'guide_step', 'xp' => 5, 'limit' => 6],
        ['part' => 'trophies-earned', 'type' => 'trophy', 'entity' => 'trophy', 'xp' => 20, 'limit' => null],
        ['part' => 'challenges-done', 'type' => 'challenge', 'entity' => 'challenge', 'xp' => 10, 'limit' => 5],
    ];

    $candidates = [];
    foreach ($rules as $rule) {
        $old = is_array($before[$rule['part']] ?? null) ? $before[$rule['part']] : [];
        $new = is_array($after[$rule['part']] ?? null) ? $after[$rule['part']] : [];
        if ($rule['part'] === 'discovered') {
            $known = [];
            foreach ($old as $id) if (is_string($id)) $known[$id] = true;
            foreach ($new as $id) {
                if (is_string($id) && $id !== '' && !isset($known[$id])) {
                    $candidates[] = ['game_mode'=>'story_mode','event_type'=>$rule['type'],'entity_type'=>$rule['entity'],'canonical_id'=>$id,'character_scope'=>'shared','xp_value'=>$rule['xp'],'daily_limit'=>$rule['limit']];
                    $known[$id] = true;
                }
            }
            continue;
        }
        foreach ($new as $id => $value) {
            $canonicalId = (string)$id;
            if ($canonicalId !== '' && $value && !array_key_exists($id, $old)) {
                $candidates[] = ['game_mode'=>'story_mode','event_type'=>$rule['type'],'entity_type'=>$rule['entity'],'canonical_id'=>$canonicalId,'character_scope'=>'shared','xp_value'=>$rule['xp'],'daily_limit'=>$rule['limit']];
            }
        }
    }

    // Scoped map discoveries keep character status separate, but the claim
    // identity deliberately excludes character: XP is awarded once per
    // account + mode + canonical map item.
    $oldScoped = is_array($before['discovered-scoped'] ?? null) ? $before['discovered-scoped'] : [];
    $newScoped = is_array($after['discovered-scoped'] ?? null) ? $after['discovered-scoped'] : [];
    $legacy = [];
    foreach (($after['discovered'] ?? []) as $id) if (is_string($id) && $id !== '') $legacy[$id] = true;
    $knownScoped = [];
    foreach (['story_mode','gta_online'] as $mode) {
        foreach (['jason','lucia','shared'] as $character) {
            foreach (($oldScoped[$mode][$character] ?? []) as $id) {
                if (is_string($id) && $id !== '') $knownScoped[$mode . '|' . $id] = true;
            }
        }
    }
    foreach (['story_mode','gta_online'] as $mode) {
        foreach (['jason','lucia','shared'] as $character) {
            $ids = $newScoped[$mode][$character] ?? [];
            if (!is_array($ids)) continue;
            foreach ($ids as $id) {
                if (!is_string($id) || $id === '' || ($mode === 'story_mode' && isset($legacy[$id]))) continue;
                $identity = $mode . '|' . $id;
                if (isset($knownScoped[$identity])) continue;
                $candidates[] = [
                    'game_mode'=>$mode,
                    'event_type'=>'discovery',
                    'entity_type'=>'scoped_map_discovery',
                    'canonical_id'=>$id,
                    'character_scope'=>$mode === 'gta_online' ? 'online' : $character,
                    'xp_value'=>10,
                    'daily_limit'=>5,
                ];
                $knownScoped[$identity] = true;
            }
        }
    }

    $insertClaim = $pdo->prepare(
        "INSERT IGNORE INTO player_xp_claims
         (user_id,game_mode,event_type,entity_type,source_system,canonical_id,character_scope,xp_value,status)
         VALUES (?,?,?,?,?,?,?,?, 'pending')"
    );
    foreach ($candidates as $claim) {
        $insertClaim->execute([
            $userId,$claim['game_mode'],$claim['event_type'],$claim['entity_type'],$sourceSystem,
            $claim['canonical_id'],$claim['character_scope'],$claim['xp_value']
        ]);
    }

    // Rebuild policy from code for all pending rows, including claims first
    // observed on earlier days. Values are frozen when a claim is created.
    $limits = [
        'discovery'=>5, 'collectible'=>10, 'guide_step'=>6,
        'trophy'=>null, 'challenge'=>5,
    ];
    $pendingQuery = $pdo->prepare(
        "SELECT id,game_mode,event_type,entity_type,canonical_id,character_scope,xp_value,source_system
         FROM player_xp_claims WHERE user_id=? AND status='pending'
         ORDER BY first_seen_at ASC,id ASC FOR UPDATE"
    );
    $pendingQuery->execute([$userId]);
    $pending = $pendingQuery->fetchAll();

    $dailyCounts = [];
    $countQuery = $pdo->prepare(
        'SELECT COUNT(*) FROM player_xp_events WHERE user_id=? AND event_type=? AND period_date=UTC_DATE()'
    );
    $existingByKey = $pdo->prepare(
        'SELECT id FROM player_xp_events WHERE user_id=? AND idempotency_key=? LIMIT 1'
    );
    $existingByEntity = $pdo->prepare(
        'SELECT id FROM player_xp_events WHERE user_id=? AND game_mode=? AND event_type=? AND entity_type=? AND entity_id=? LIMIT 1'
    );
    $insertEvent = $pdo->prepare(
        'INSERT IGNORE INTO player_xp_events (user_id,game_mode,event_type,entity_type,entity_id,xp_awarded,period_date,idempotency_key,metadata)
         VALUES (?,?,?,?,?,?,UTC_DATE(),?,?)'
    );
    $findInserted = $pdo->prepare(
        'SELECT id FROM player_xp_events WHERE user_id=? AND game_mode=? AND event_type=? AND entity_type=? AND entity_id=? LIMIT 1'
    );
    $markAwarded = $pdo->prepare(
        "UPDATE player_xp_claims SET status='awarded',awarded_at=UTC_TIMESTAMP(),last_evaluated_at=UTC_TIMESTAMP(),ledger_event_id=? WHERE id=? AND status='pending'"
    );
    $markPending = $pdo->prepare(
        'UPDATE player_xp_claims SET last_evaluated_at=UTC_TIMESTAMP() WHERE id=? AND status=\'pending\''
    );

    $awardedXp = 0;
    foreach ($pending as $claim) {
        $mode = (string)$claim['game_mode'];
        $eventType = (string)$claim['event_type'];
        $entityType = (string)$claim['entity_type'];
        $canonicalId = (string)$claim['canonical_id'];
        $entityId = $entityType === 'scoped_map_discovery' ? $mode . ':' . $canonicalId : $canonicalId;

        // Story Mode keeps the exact pre-v2 hash. GTA Online is namespaced.
        $idempotencyKey = $mode === 'story_mode'
            ? hash('sha256', $eventType . '|' . $entityType . '|' . $entityId)
            : hash('sha256', $mode . '|' . $eventType . '|' . $entityType . '|' . $canonicalId);

        $existingByEntity->execute([$userId,$mode,$eventType,$entityType,$entityId]);
        $existingId = $existingByEntity->fetchColumn();
        if ($existingId === false) {
            $existingByKey->execute([$userId,$idempotencyKey]);
            $existingId = $existingByKey->fetchColumn();
        }
        if ($existingId !== false) {
            $markAwarded->execute([(int)$existingId,(int)$claim['id']]);
            continue;
        }

        $limit = $limits[$eventType] ?? null;
        if (!array_key_exists($eventType, $limits)) {
            throw new RuntimeException('No daily XP policy exists for claim event type: ' . $eventType);
        }
        if (!array_key_exists($eventType, $dailyCounts)) {
            $countQuery->execute([$userId,$eventType]);
            $dailyCounts[$eventType] = (int)$countQuery->fetchColumn();
        }
        if ($limit !== null && $dailyCounts[$eventType] >= $limit) {
            $markPending->execute([(int)$claim['id']]);
            continue;
        }

        $claimSource=(string)($claim['source_system'] ?? $sourceSystem);
        // Only events explicitly created by SocialBoost may award SocialBoost XP.
        // GTA 6 HQ and legacy-import progress is still recorded as a zero-XP
        // activity event so existing mission counters continue to work.
        $xpToAward=$claimSource==='socialboost'?(int)$claim['xp_value']:0;
        $metadata=json_encode([
            'source_system'=>$claimSource,
            'game_mode'=>$mode,
            'character_scope'=>(string)$claim['character_scope'],
            'canonical_id'=>$canonicalId,
        ],JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
        if($metadata===false)throw new RuntimeException('XP source metadata could not be encoded.');
        $insertEvent->execute([
            $userId,$mode,$eventType,$entityType,$entityId,$xpToAward,$idempotencyKey,$metadata
        ]);
        $findInserted->execute([$userId,$mode,$eventType,$entityType,$entityId]);
        $ledgerId = $findInserted->fetchColumn();
        if ($ledgerId === false) {
            throw new RuntimeException('XP ledger event could not be confirmed after claim insert.');
        }
        $markAwarded->execute([(int)$ledgerId,(int)$claim['id']]);
        if ($insertEvent->rowCount() === 1) {
            $awardedXp += $xpToAward;
            $dailyCounts[$eventType]++;
        }
    }

    return $awardedXp;
}

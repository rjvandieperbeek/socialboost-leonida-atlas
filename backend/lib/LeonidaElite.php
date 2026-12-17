<?php
declare(strict_types=1);

use PDO;
use RuntimeException;

const LEONIDA_ELITE_CRITERIA_VERSION = 1;
const LEONIDA_ELITE_TARGET_XP = 2500;
const LEONIDA_ELITE_REQUIRED_MISSIONS = 15;
const LEONIDA_ELITE_REQUIRED_CATEGORIES = 3;

/**
 * Calculate earned Elite progress from the authoritative server-side XP ledger.
 * Only gameplay activity event types count toward the category requirement.
 */
function leonidaEliteProgress(PDO $pdo, int $userId): array {
    $xpQuery=$pdo->prepare('SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events WHERE user_id=?');
    $xpQuery->execute([$userId]);
    $totalXp=(int)$xpQuery->fetchColumn();

    $missionQuery=$pdo->prepare('SELECT COUNT(*) FROM player_missions WHERE user_id=? AND reward_claimed_at IS NOT NULL');
    $missionQuery->execute([$userId]);
    $completedMissions=(int)$missionQuery->fetchColumn();

    $categoryQuery=$pdo->prepare(
        "SELECT DISTINCT event_type FROM player_xp_events
         WHERE user_id=? AND event_type IN ('discovery','collectible','guide_step','trophy','challenge')
         ORDER BY event_type"
    );
    $categoryQuery->execute([$userId]);
    $categoryKeys=$categoryQuery->fetchAll(PDO::FETCH_COLUMN);
    $labels=[
        'discovery'=>'Ontdekkingen',
        'collectible'=>'Collectibles',
        'guide_step'=>'Gidsstappen',
        'trophy'=>'Trophies',
        'challenge'=>'Challenges',
    ];
    $categories=array_values(array_map(static fn($key)=>$labels[$key] ?? (string)$key,$categoryKeys));
    $categoryCount=count($categories);

    $unlockQuery=$pdo->prepare('SELECT criteria_version,unlocked_at,total_xp_at_unlock,completed_missions_at_unlock,activity_categories_at_unlock FROM player_elite_unlocks WHERE user_id=? LIMIT 1');
    $unlockQuery->execute([$userId]);
    $unlock=$unlockQuery->fetch() ?: null;

    $xpProgress=min(1,$totalXp/LEONIDA_ELITE_TARGET_XP);
    $missionProgress=min(1,$completedMissions/LEONIDA_ELITE_REQUIRED_MISSIONS);
    $categoryProgress=min(1,$categoryCount/LEONIDA_ELITE_REQUIRED_CATEGORIES);
    $percent=(int)floor(min($xpProgress,$missionProgress,$categoryProgress)*100);
    $eligible=$totalXp>=LEONIDA_ELITE_TARGET_XP
        && $completedMissions>=LEONIDA_ELITE_REQUIRED_MISSIONS
        && $categoryCount>=LEONIDA_ELITE_REQUIRED_CATEGORIES;
    $unlocked=is_array($unlock);

    if ($unlocked) {
        $nextStep='Leonida Elite is permanent aan je account gekoppeld.';
        $statusMessage='Je hebt Leonida Elite verdiend. Deze status blijft permanent van jou.';
    } elseif ($eligible) {
        $nextStep='Alle voorwaarden zijn behaald. Activeer je permanente Elite-status.';
        $statusMessage='Je voldoet aan alle voorwaarden. Je kunt Leonida Elite nu claimen.';
    } else {
        $remainingXp=max(0,LEONIDA_ELITE_TARGET_XP-$totalXp);
        $remainingMissions=max(0,LEONIDA_ELITE_REQUIRED_MISSIONS-$completedMissions);
        $remainingCategories=max(0,LEONIDA_ELITE_REQUIRED_CATEGORIES-$categoryCount);
        $gaps=[
            ['ratio'=>$xpProgress,'text'=>$remainingXp.' XP verdienen om je Elite-doel te bereiken.'],
            ['ratio'=>$missionProgress,'text'=>$remainingMissions.' missies voltooien om je Elite-doel te bereiken.'],
            ['ratio'=>$categoryProgress,'text'=>$remainingCategories.' extra activiteitscategorieën gebruiken.'],
        ];
        usort($gaps,static fn($a,$b)=>$a['ratio']<=>$b['ratio']);
        $nextStep=$gaps[0]['text'];
        $statusMessage='Je Elite-status is gratis te verdienen. Voltooi de drie voorwaarden; je bestaande level en beloningen blijven gewoon bestaan.';
    }

    return [
        'unlocked'=>$unlocked,
        'eligible'=>$eligible,
        'unlockedAt'=>$unlock['unlocked_at'] ?? null,
        'criteriaVersion'=>(int)($unlock['criteria_version'] ?? LEONIDA_ELITE_CRITERIA_VERSION),
        'totalXp'=>$totalXp,
        'targetXp'=>LEONIDA_ELITE_TARGET_XP,
        'completedMissions'=>$completedMissions,
        'requiredMissions'=>LEONIDA_ELITE_REQUIRED_MISSIONS,
        'completedCategories'=>$categoryCount,
        'requiredCategories'=>LEONIDA_ELITE_REQUIRED_CATEGORIES,
        'activityCategories'=>$categories,
        'progressPercent'=>$percent,
        'nextStep'=>$nextStep,
        'statusMessage'=>$statusMessage,
    ];
}

/**
 * Persist a permanent unlock once all criteria are met. Repeated calls are safe.
 */
function leonidaEliteEvaluate(PDO $pdo, int $userId): array {
    $pdo->beginTransaction();
    try {
        $seed=$pdo->prepare('INSERT IGNORE INTO player_progression (user_id) VALUES (?)');
        $seed->execute([$userId]);
        $lock=$pdo->prepare('SELECT user_id FROM player_progression WHERE user_id=? FOR UPDATE');
        $lock->execute([$userId]);
        if (!$lock->fetchColumn()) throw new RuntimeException('Elite progression lock could not be acquired.');

        $snapshot=leonidaEliteProgress($pdo,$userId);
        if ($snapshot['eligible'] && !$snapshot['unlocked']) {
            $insert=$pdo->prepare(
                'INSERT IGNORE INTO player_elite_unlocks
                 (user_id,criteria_version,unlocked_at,total_xp_at_unlock,completed_missions_at_unlock,activity_categories_at_unlock)
                 VALUES (?,?,UTC_TIMESTAMP(),?,?,?)'
            );
            $insert->execute([
                $userId,LEONIDA_ELITE_CRITERIA_VERSION,$snapshot['totalXp'],
                $snapshot['completedMissions'],$snapshot['completedCategories']
            ]);
        }
        $pdo->commit();
        return leonidaEliteProgress($pdo,$userId);
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

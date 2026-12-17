<?php
declare(strict_types=1);

const LEONIDA_ELITE_CRITERIA_VERSION = 1;
const LEONIDA_ELITE_TARGET_XP = 2500;
const LEONIDA_ELITE_REQUIRED_MISSIONS = 15;
const LEONIDA_ELITE_REQUIRED_CATEGORIES = 3;

/**
 * Calculate earned Elite progress from the authoritative server-side XP ledger.
 * Only gameplay activity event types count toward the category requirement.
 */
function leonidaEliteProgress(PDO $pdo, int $userId): array {
    // Elite has its own qualifying-XP view. Raw map/tracker event types
    // (discovery, collectible, guide_step, trophy, challenge) remain in the
    // existing progression ledger but are deliberately excluded here.
    $xpQuery=$pdo->prepare(
        "SELECT COALESCE(SUM(xp_awarded),0) FROM player_xp_events
         WHERE user_id=? AND event_type IN (
           'daily_login','daily_mission_reward','weekly_mission_reward',
           'daily_completion_bonus','weekly_completion_bonus'
         )"
    );
    $xpQuery->execute([$userId]);
    $totalXp=(int)$xpQuery->fetchColumn();

    $missionQuery=$pdo->prepare('SELECT mission_id FROM player_missions WHERE user_id=? AND reward_claimed_at IS NOT NULL');
    $missionQuery->execute([$userId]);
    $missionIds=$missionQuery->fetchAll(PDO::FETCH_COLUMN);
    $completedMissions=count($missionIds);

    // Categories are derived only from claimed SocialBoost mission records,
    // never from imported GTA 6 HQ map/tracker progress.
    $categoryLabels=[
        'discovery'=>'Ontdekkingen',
        'guide'=>'Gidsstappen',
        'collectible'=>'Collectible-missies',
        'challenge'=>'Challenges',
    ];
    $categoryKeys=[];
    foreach($missionIds as $missionId){
        $missionId=(string)$missionId;
        if(str_contains($missionId,'discover'))$categoryKeys['discovery']=true;
        elseif(str_contains($missionId,'guide'))$categoryKeys['guide']=true;
        elseif(str_contains($missionId,'collect'))$categoryKeys['collectible']=true;
        elseif(str_contains($missionId,'challenge'))$categoryKeys['challenge']=true;
    }
    $categories=array_values(array_map(static fn($key)=>$categoryLabels[$key] ?? $key,array_keys($categoryKeys)));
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
        'xpSource'=>'socialboost_mission_rewards_and_daily_login',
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

<?php
declare(strict_types=1);

require __DIR__ . '/../lib/ProgressionClaims.php';

use function SocialBoost\PlayerHub\Progression\planClaims;

$assertions = 0;
function expect(bool $condition, string $message): void {
    global $assertions;
    $assertions++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}
function claim(string $id, string $character = 'jason', string $mode = 'story_mode', string $type = 'discovery', int $xp = 10): array {
    return [
        'game_mode' => $mode,
        'character' => $character,
        'event_type' => $type,
        'entity_type' => $type === 'discovery' ? 'encyclopedia_entry' : $type,
        'canonical_id' => $id,
        'xp' => $xp
    ];
}

$limits = ['discovery' => 2, 'collectible' => 1, 'trophy' => null];
$first = planClaims(
    [claim('loc-1', 'jason'), claim('loc-1', 'lucia'), claim('loc-2', 'lucia'), claim('loc-3', 'shared')],
    [],
    [],
    [],
    $limits
);
expect(count($first['awarded']) === 2, 'daily cap awards only two discoveries');
expect(count($first['pending']) === 1, 'overflow remains pending instead of disappearing');
expect($first['awarded'][0]['character'] === 'jason', 'first character context is retained');
expect($first['awarded'][1]['canonical_id'] === 'loc-2', 'same account activity is not awarded twice across characters');
expect($first['pending'][0]['canonical_id'] === 'loc-3', 'third discovery is retained for a later day');

$nextDay = planClaims(
    [],
    array_column($first['awarded'], 'claim_key'),
    $first['pending'],
    [],
    $limits
);
expect(count($nextDay['awarded']) === 1, 'pending claim can be awarded when the next day has capacity');
expect($nextDay['awarded'][0]['canonical_id'] === 'loc-3', 'pending activity identity remains unchanged');
expect($nextDay['pending'] === [], 'awarded pending claim leaves the pending queue');

$retry = planClaims(
    [claim('loc-1', 'lucia'), claim('loc-2', 'shared'), claim('loc-3', 'jason')],
    array_merge(array_column($first['awarded'], 'claim_key'), array_column($nextDay['awarded'], 'claim_key')),
    [],
    [],
    $limits
);
expect($retry['awarded'] === [] && $retry['pending'] === [], 'repeated sync cannot award the same canonical activities again');

$legacyKey = hash('sha256', 'discovery|encyclopedia_entry|loc-legacy');
$legacy = planClaims(
    [claim('loc-legacy', 'lucia')],
    [$legacyKey],
    [],
    [],
    $limits
);
expect($legacy['awarded'] === [], 'existing pre-v2 Story Mode ledger key prevents a duplicate award');

$modes = planClaims(
    [claim('loc-1', 'jason', 'story_mode'), claim('loc-1', 'online', 'gta_online')],
    [],
    [],
    [],
    $limits
);
expect(count($modes['awarded']) === 2, 'Story Mode and GTA Online activity identities remain separate');
expect($modes['awarded'][0]['claim_key'] !== $modes['awarded'][1]['claim_key'], 'game mode is part of the idempotency identity');

$pendingPriority = planClaims(
    [claim('new-1'), claim('new-2')],
    [],
    [claim('old-1')],
    ['discovery' => 1],
    $limits
);
expect($pendingPriority['awarded'][0]['canonical_id'] === 'old-1', 'older pending claims are processed before new activity');
expect(count($pendingPriority['pending']) === 2, 'new overflow is retained behind existing pending work');

$trophies = planClaims(
    [claim('trophy-1', 'shared', 'story_mode', 'trophy', 20), claim('trophy-2', 'shared', 'story_mode', 'trophy', 20)],
    [],
    [],
    ['trophy' => 500],
    $limits
);
expect(count($trophies['awarded']) === 2, 'unlimited event type is not blocked by a daily cap');

$thrown = false;
try {
    planClaims([claim('bad-id', 'not-a-character')], [], [], [], $limits);
} catch (InvalidArgumentException $error) {
    $thrown = true;
}
expect($thrown, 'invalid character scope is rejected');

$mismatchThrown = false;
try {
    planClaims([claim('bad-scope', 'jason', 'gta_online')], [], [], [], $limits);
} catch (InvalidArgumentException $error) {
    $mismatchThrown = true;
}
expect($mismatchThrown, 'Story Mode character cannot be submitted under GTA Online');

echo "Progression claim planner tests passed: {$assertions} assertions.\n";

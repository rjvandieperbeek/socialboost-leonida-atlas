<?php
declare(strict_types=1);

define('SB_PLAYERHUB_TESTING', true);
require __DIR__ . '/../public/api/v1/index.php';

$tests = 0;
function check(bool $condition, string $message): void {
    global $tests;
    $tests++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

$added = 0;
$conflicts = 0;
$account = ['a' => 1, 'shared' => ['account' => true]];
$device = ['b' => 2, 'shared' => ['device' => true]];
$merged = mergeProgressValue($account, $device, $added, $conflicts, 'guide-checks');
check($merged === ['a' => 1, 'shared' => ['account' => true, 'device' => true], 'b' => 2], 'object maps merge additively and retain account values');
check($added === 2, 'object merge counts only newly added keys');
check($conflicts === 0, 'non-conflicting object merge reports no conflicts');

$added = 0;
$conflicts = 0;
$accountJournal = [
    ['id' => 'entry-1', 'name' => 'Account version'],
    ['id' => 'entry-2', 'name' => 'Second entry']
];
$deviceJournal = [
    ['id' => 'entry-1', 'name' => 'Older device version'],
    ['id' => 'entry-3', 'name' => 'New device entry']
];
$mergedJournal = mergeProgressValue($accountJournal, $deviceJournal, $added, $conflicts, 'journal');
check(count($mergedJournal) === 3, 'journal merge appends a new stable ID only once');
check($mergedJournal[0]['name'] === 'Account version', 'account version wins for duplicate journal ID');
check($mergedJournal[2]['id'] === 'entry-3', 'new journal entry is retained');
check($added === 1 && $conflicts === 1, 'journal merge reports one addition and one conflict');

$added = 0;
$conflicts = 0;
$list = mergeProgressValue(['alpha', 'beta'], ['beta', 'gamma', 'gamma'], $added, $conflicts, 'discovered');
check($list === ['alpha', 'beta', 'gamma'], 'ordinary lists deduplicate repeated values');
check($added === 1, 'ordinary list counts one new record');

$added = 0;
$conflicts = 0;
$kept = mergeProgressValue(['same' => 'account'], ['same' => 'device'], $added, $conflicts, 'profile');
check($kept === ['same' => 'account'] && $conflicts === 1, 'conflicting scalar values preserve account data');

check(progressItemCount(['one' => ['nested' => true], 'two' => ['nested' => false]]) === 2, 'record count counts top-level records, not nested fields');
check(progressItemCount([]) === 0, 'empty progress contains zero records');

echo "Player Hub progress merge tests passed: {$tests} assertions.\n";

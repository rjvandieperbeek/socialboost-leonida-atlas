<?php
declare(strict_types=1);

/**
 * Regression checks for the generated, read-only map identity audit artifact.
 * This test does not connect to a database and does not award or migrate XP.
 */

$csvPath = __DIR__ . '/../docs/map-identity-crosswalk-v1.csv';
if (!is_file($csvPath)) {
    fwrite(STDERR, "FAIL: map identity crosswalk artifact is missing.\n");
    exit(1);
}

$handle = fopen($csvPath, 'rb');
if ($handle === false) {
    fwrite(STDERR, "FAIL: map identity crosswalk artifact cannot be opened.\n");
    exit(1);
}

$header = fgetcsv($handle, 0, ',', '"', '\\');
if (!is_array($header)) {
    fwrite(STDERR, "FAIL: map identity crosswalk has no header.\n");
    exit(1);
}

$rows = [];
while (($values = fgetcsv($handle, 0, ',', '"', '\\')) !== false) {
    if (count($values) !== count($header)) {
        fwrite(STDERR, "FAIL: map identity crosswalk contains a malformed row.\n");
        exit(1);
    }
    $rows[] = array_combine($header, $values);
}
fclose($handle);

$assertions = 0;
$expect = static function (bool $condition, string $message) use (&$assertions): void {
    $assertions++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
};

$atlas = array_values(array_filter($rows, static fn(array $r): bool => $r['record_family'] === 'atlas_place'));
$legacy = array_values(array_filter($rows, static fn(array $r): bool => $r['record_family'] === 'legacy_map_pin'));
$atlasIds = array_column($atlas, 'current_id');
$expect(count($rows) === 10060, 'crosswalk contains the expected 10,060 data rows');
$expect(count($atlas) === 3431, 'Atlas source contains 3,431 records');
$expect(count(array_unique($atlasIds)) === 3431, 'all Atlas IDs are unique');
$expect(count($legacy) === 6629, 'legacy map source contains 6,629 marker records');

$unpositionedAtlas = array_filter($atlas, static fn(array $r): bool => $r['position_status'] === 'unpositioned');
$expect(count($unpositionedAtlas) === 91, '91 Atlas records are correctly marked unpositioned');

$fallback = array_values(array_filter($legacy, static fn(array $r): bool => $r['identity_basis'] === 'generated-pin-key'));
$expect(count($fallback) === 5920, '5,920 legacy pins use generated fallback identities');

$groups = [];
foreach ($fallback as $row) {
    $key = $row['legacy_discovery_key_candidate'];
    $groups[$key] = ($groups[$key] ?? 0) + 1;
}
$collisions = array_filter($groups, static fn(int $count): bool => $count > 1);
$expect(count($collisions) === 4, 'four rounded-coordinate fallback-key collisions remain explicitly visible');
$expect(count(array_filter($collisions, static fn(int $count): bool => $count !== 2)) === 0, 'each known fallback collision contains exactly two pins');

$expectedCollisionKeys = [
    "p:Rusty Anchor@0.596,0.788",
    "p:24/7 (West Mount Kalaga)@0.461,0.192",
    "p:Brian's Boat Works & Marina@0.570,0.817",
    "p:Fleeca Field@0.632,0.489",
];
$expect(
    array_diff($expectedCollisionKeys, array_keys($collisions)) === [],
    'all four specifically audited fallback-key collisions remain present'
);

$legacyWithCandidates = array_filter($legacy, static fn(array $r): bool => (int)$r['exact_name_candidate_count'] > 0);
$legacyAmbiguous = array_filter($legacy, static fn(array $r): bool => $r['mapping_status'] === 'ambiguous-candidates');
$legacySingleCandidate = array_filter($legacy, static fn(array $r): bool => $r['mapping_status'] === 'candidate-needs-review');
$expect(count($legacyWithCandidates) === 36, '36 legacy records have exact-name candidates, not verified aliases');
$expect(count($legacyAmbiguous) === 31, '31 exact-name candidate records remain ambiguous');
$expect(count($legacySingleCandidate) === 5, 'five single exact-name candidates still require human review');

$expect(
    count(array_filter($legacy, static fn(array $r): bool => $r['mapping_status'] === 'resolved')) === 0,
    'the audit does not silently promote name matches to verified aliases'
);

echo "Map identity crosswalk tests passed: {$assertions} assertions.\n";

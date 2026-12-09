# Map identity audit — GTA6-HQ v0.4.0

## Scope and source

This audit reads the upstream map datasets and map identity functions at the pinned upstream ref `xpbeats00-sudo/gta6-hq@v0.4.0`.

Files inspected:
- `data/wiki/map.01-hand-placed.json` (blob `837ce66d6e56201da685759805f0b5e26bd91310`)
- `data/wiki/map.02-gtabase.json` (blob `b2d179ae04fabec096e0b7097ea2d3c27bf1f7b7`)
- `ui/map.js` (blob `4187e16574f40b49a1c4965e0dbdb79ca55befd8`)

Relevant upstream functions:
- `mapPins()`: combines explicit map markers with positioned wiki entries.
- `pinKey(pin)`: returns `e:<section>/<slug>` when a pin resolves to an entry; otherwise returns `p:<keyName-or-name>@<x rounded to 3 decimals>,<y rounded to 3 decimals>`.
- `foundKey(pin)`: returns the entry reference when present, otherwise `pinKey(pin)`.

This is a source-code/data audit only. It does not inspect or modify the live staging database.

## Dataset inventory

| Source | Pins | Categories |
|---|---:|---|
| Hand-placed | 1,081 | 12 |
| GTABase | 5,548 | 10 |
| **Combined** | **6,629** | **12 distinct categories** |

Combined category totals:

| Category | Pins |
|---|---:|
| food | 541 |
| collectibles | 2,405 |
| services | 1,133 |
| activities | 626 |
| crime | 632 |
| missions | 553 |
| landmarks | 407 |
| style | 152 |
| guns | 158 |
| regions | 6 |
| districts | 6 |
| key | 10 |

Identity coverage across the two raw datasets:
- 709 pins contain an `entry` or `location` reference and can resolve to an encyclopedia/location identity, subject to successful resolution.
- 5,920 pins have neither an `entry` nor a `location` reference and use the generated fallback identity.
- Neither raw dataset contains an explicit `id` or `slug` property on its map-pin records.

The 709 entry-linked pins do not necessarily represent 709 independent discoveries. Multiple pins intentionally point to the same encyclopedia entry. The current UI explicitly treats the found/favourite state as shared for all map pins that resolve to the same entry.

## Confirmed fallback-key collisions

The current fallback key rounds coordinates to three decimal places. A full comparison of all 5,920 fallback pins found four collisions (5,916 unique generated keys):

| Generated key | First point | Second point |
|---|---|---|
| `p:Rusty Anchor@0.596,0.788` | key, (0.59647, 0.78850) | food, (0.59615, 0.78812) |
| `p:24/7 (West Mount Kalaga)@0.461,0.192` | services, (0.46115, 0.19247) | food, (0.46114, 0.19161) |
| `p:Brian's Boat Works & Marina@0.570,0.817` | collectibles, (0.56951, 0.81727) | services, (0.56970, 0.81718) |
| `p:Fleeca Field@0.632,0.489` | collectibles, (0.63155, 0.48895) | collectibles, (0.63169, 0.48855) |

These collisions are confirmed by the upstream key-generation rule and raw dataset values. They are not database observations.

## Shared entry identities

The datasets contain multiple pins that resolve to the same entry reference. The audit found 13 entry references used by more than one map pin. Examples include:
- `businesses/fleeca` (8 pins)
- `businesses/lombank` (6 pins)
- `gameplay/payday-loans` (3 pins)
- `businesses/ron-car-wash` (3 pins)
- `businesses/alpha-sports` (6 pins)
- `gameplay/vice-city-retro-easter-egg` (4 pins)

This matches the current UI's explicit shared-entry behaviour. Do not convert these into independent discoveries without a deliberate product decision: doing so would change existing found-state semantics.

## Safe implementation requirements

1. Preserve all existing `discovered` keys exactly as stored. Do not bulk-rename them.
2. Build an explicit, versioned identity/alias manifest before changing fallback key generation.
3. For the four confirmed collisions, do not automatically assign the old shared key to both new identities. The old key is ambiguous and must be treated as legacy/ambiguous; never silently award XP twice or claim both locations were discovered.
4. Keep entry-linked identity semantics shared across map pins that resolve to the same entry, unless the product explicitly chooses per-location discoveries.
5. Verify the complete runtime-resolved map inventory against these raw source datasets before XP integration. Wiki entries with coordinates can add pins beyond the two marker arrays.
6. Add regression tests for all four collision pairs, shared entry references, old-key compatibility, and repeat sync.
7. Only after the manifest and tests are reviewed should a separate implementation change be proposed.

## Conclusion

The map has a large, mixed identity surface: stable encyclopedia references for some pins and generated name/rounded-coordinate keys for most others. The four confirmed rounded-key collisions mean the current fallback scheme is not globally unique. The safe next step is a compatibility manifest and tests, not a direct key rewrite or database migration.


## Current staging branch: separate Atlas catalogue identity

The current Player Hub staging foundation was also inspected at `player-hub/staging-foundation`. Its interactive Atlas catalogue is a different dataset and identity system from the upstream GTA6-HQ v0.4.0 map-pin arrays above.

Verified files:
- `public/assets/street-leonida/maps/gtadb-landmarks-5c1d69f.json` (blob `5ff03e3eb2bc83485be303e3c57e04177943c622`)
- `src/data/catalogue.ts` (blob `a1db90446bd663b59141c222857e79a9140e6352`)
- `src/features/street-leonida/gtadb.ts`
- `src/domain/types.ts`
- `src/db/repository.ts`
- `src/stores/atlas.ts`
- `tests/unit/atlas-map-catalogue.test.ts`

The checked-in staging test explicitly asserts:
- 3,431 community records plus 6 named regions = 3,437 catalogue places.
- 91 community records are unpositioned and remain searchable.
- All 3,437 resulting place IDs are unique.
- Community records retain source IDs matching `L<number>`; named regions use `region:<slug>`.
- Coordinates are sourced only from GTADB in-game coordinate pairs; real-world analogue coordinates are not used as Leonida positions.
- Malformed and duplicate source records are rejected.

The staging Atlas `Place` model has a stable `id`, but its `UserData` model currently contains favorites, notes, collections, personal markers and preferences — no discovered/completed field and no XP ledger. Its `AtlasDatabase` stores these local records in IndexedDB. This means the current Atlas catalogue IDs are stable and test-covered, but discovery/XP is not yet connected to this local Atlas data model.

The Player Hub's existing upstream `UserStore` discovery keys are a separate compatibility surface. Do not assume its `discovered` keys already refer to the Atlas `L<number>` place IDs. A deliberate adapter/identity map is required before the two systems can share discovery state or award XP.

### Updated integration decision

There are now two distinct map identity families to protect:
1. **Atlas catalogue**: `L<number>` and `region:<slug>` stable place IDs; 3,437 unique IDs in the checked-in staging catalogue.
2. **Legacy GTA6-HQ map pins**: entry references or generated fallback keys; 5,920 fallback pins include four confirmed collisions under the three-decimal key rule.

The next implementation step is not to merge these IDs or rewrite either dataset. First build a read-only crosswalk that records source family, current ID, entry reference (if any), position availability, and any legacy discovery key. Then define explicit mapping/alias rules and regression tests. The two inventories must remain separately versioned until that crosswalk is reviewed.


## Generated crosswalk v1

A machine-readable first-pass crosswalk is now committed at `backend/docs/map-identity-crosswalk-v1.csv` (10,060 data rows). It was generated directly from the pinned source snapshots below; it does not read or modify user progress or any database.

Pinned inputs:
- Atlas catalogue: `player-hub/staging-foundation`, file blob `5ff03e3eb2bc83485be303e3c57e04177943c622` (GTADB revision `5c1d69ff864623d181da5457afaacd00b623e1a4`).
- Legacy map marker arrays: `xpbeats00-sudo/gta6-hq@v0.4.0`, hand-placed blob `837ce66d6e56201da685759805f0b5e26bd91310`, GTABase blob `b2d179ae04fabec096e0b7097ea2d3c27bf1f7b7`.
- Legacy key semantics verified in `ui/map.js`, blob `4187e16574f40b49a1c4965e0dbdb79ca55befd8`: resolved pin references are saved as the resolved `section/slug`; unreferenced pins use `p:<keyName-or-name>@<x to 3 decimals>,<y to 3 decimals>`.

Crosswalk v1 results:
- 3,431 Atlas records, all 3,431 IDs unique; 91 have no in-game position.
- 6,629 legacy marker records: 709 have a location/entry reference candidate and 5,920 use generated fallback keys.
- 5,920 fallback records produce 5,916 unique generated keys: the four collision groups described above.
- The combined legacy key column has 6,574 distinct values; this is a source-key count, not a count of verified distinct discoveries.
- Exact normalized text comparison found 36 legacy records with at least one Atlas address candidate: 5 have one candidate and 31 have multiple candidates. These are **textual candidates only**, not verified identity links. Repeated generic names and differing source semantics make automatic linking unsafe.
- Atlas records have no existing discovery key in the Atlas `UserData` model; its current local model has favorites, notes, collections, personal markers and preferences only.

CSV columns include source family/ref, source record ID, current ID, legacy discovery-key candidate, identity basis, name/address, category/tags, coordinates, position status, exact-name candidate Atlas IDs/count and a review status.

### Critical interpretation limits

1. This is a crosswalk of the checked-in Atlas catalogue and the two raw legacy map-marker arrays, **not yet the full runtime `mapPins()` result**. Legacy `mapPins()` also appends positioned wiki entries not already represented by a marker. Those wiki JSON sources and the runtime resolver still need a separate inventory.
2. A raw `location`/`entry` field is recorded as a reference candidate. It must be resolved through the actual wiki resolver before being treated as the final historical `foundKey`.
3. Exact-name candidates are not aliases and must not be used to migrate discoveries or award XP.
4. The four rounded-coordinate collisions remain ambiguous legacy identities. Do not copy one old discovered flag to both modern records.
5. The CSV is an audit artifact only. It has not been wired into runtime code, API writes, migrations, or XP awarding.

### Go/no-go for implementation

**Go:** use the Atlas stable `L<number>` and `region:<slug>` IDs for new Atlas-native features after validating the runtime catalogue. Keep legacy discovery keys intact and resolve legacy references in a read-only compatibility layer.

**No-go:** bulk migration, automatic name-based aliases, changing legacy `pinKey()`, awarding XP from Atlas favorites, or merging Atlas local data with account-wide discovery until the runtime wiki-entry inventory, resolver output, and a reviewed alias allowlist are available.


## Full runtime map inventory — verified against the v0.4.0 loader

The runtime loader was audited in `src/content.rs` and `data/wiki/README.md`:
- It starts from `data/wiki.json`.
- It reads every JSON file in `data/wiki/` in filename order.
- Numbered section files append entries to their section.
- `map.*.json` arrays append to `map.markers`.
- The browser map's `mapPins()` combines valid markers with positioned wiki entries not already represented by a resolved marker reference.

### Runtime counts

| Component | Count | Interpretation |
|---|---:|---|
| Raw marker records from both map files | 6,629 | 1,081 hand-placed + 5,548 GTABase |
| Valid-position marker records | 6,629 | All pass the runtime x/y bounds check |
| Unique marker target references | 658 | From 709 marker records with an entry/location reference |
| Unique target references found in the complete wiki sections | 656 | Resolve to an existing section/slug |
| Unresolved unique target references | 2 | Must not be treated as resolved encyclopedia IDs |
| Positioned wiki entries across all sections | 164 | Six in base wiki + 158 in split section files |
| Positioned wiki entries already represented by a marker reference | 154 | Do not add a second pin |
| Additional positioned wiki entries not represented by markers | 10 | All ten are spoiler entries |
| Default visible runtime pins | 6,629 | Extra ten are hidden while their spoilers remain closed |
| Runtime pins with all ten extra spoiler entries revealed | 6,639 | Upper bound for this pinned source snapshot |

The ten additional entries are:
- `locations/belpoint`
- `locations/tequesta-retreat`
- `locations/salton`
- `locations/bayside`
- `locations/balsero`
- `locations/decor-district`
- `locations/waxman-island`
- `locations/future-leonida-art-museum`
- `locations/red-apple-orchard`
- `locations/tallaloko-lakeside-resort`

All ten have coordinates, are published, and have `spoiler: true`. The UI's `isHidden(section, entry)` hides them until spoilers are enabled or the individual entry is revealed. They must not be added as ordinary visible pins or award XP merely because they are present in the JSON.

### Reference-resolution breakdown

Unique marker references found in the wiki by section:
- collectibles: 494
- locations and missions: 60
- activities and businesses: 53
- characters and weapons: 11
- vehicles: 9
- gameplay: 17 (3 in the initial files and 14 in later gameplay files)
- wildlife: 2
- base wiki entries: 10

**Total: 656 resolved references; 2 unresolved references.** This is a static source comparison at `v0.4.0`, not a live runtime/database read. The two unresolved references remain legacy candidates only. Until they are individually identified and checked, their effective runtime identity must be treated as the map's fallback pin key, not as a valid `section/slug`.

### Correct interpretation of the generated crosswalk

The CSV column `legacy_discovery_key_candidate` records the source's reference/key candidate. It is not a guarantee that every raw `entry` or `location` value resolves. For resolved references, the actual `foundKey(pin)` is the canonical `section/slug`; when resolution fails, `pin.ref` is null and `foundKey(pin)` falls back to `pinKey(pin)`. Therefore:
- Do not use the CSV as a migration script.
- Do not award XP from the raw `entry` or `location` property alone.
- Keep the two unresolved references and all generated fallback keys in a compatibility/exception queue until individually reconciled.
- Recheck whether either unresolved pin's generated fallback key collides with another pin before authorizing any migration.

### Implementation gate

The full map count is now understood for the pinned upstream snapshot. The next safe code task is a deterministic resolver-compatibility test fixture that asserts:
1. 6,629 valid marker records are retained.
2. 656 distinct marker references resolve to the expected section/slug.
3. Two unresolved references do not masquerade as encyclopedia identities.
4. The ten extra positioned wiki entries remain hidden until spoiler visibility permits them.
5. The four known rounded fallback-key collisions are reported as ambiguous, never silently mapped to two discoveries.

## Scoped XP identity contract — implementation foundation

The integration branch now includes a pure helper, `buildScopedDiscoveryXpIdentity()`, with regression coverage.

- Accepted scopes are exactly `story_mode` and `gta_online`.
- The canonical map identity is retained inside the XP event identity.
- Character identity is deliberately excluded. Jason, Lucia and Shared therefore converge on the same account-wide discovery event within one game scope.
- Story Mode and GTA Online produce different event identities for the same canonical place.
- Empty/oversized canonical IDs and unknown scopes are rejected.

This helper is a contract/test foundation only. It is not yet called by the progress API, does not alter the existing flat `discovered` payload, and does not award XP for Atlas catalogue items. Runtime integration remains blocked until the existing Player Hub discovery payload is mapped without losing per-character state or existing discoveries.

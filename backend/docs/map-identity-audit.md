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

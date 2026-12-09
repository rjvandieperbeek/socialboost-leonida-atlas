# Player Hub progression v2 — code-audit bevindingen

Auditdatum: 9 december 2026  
Gecontroleerde basis: `player-hub/backend-staging`  
Doel: concrete implementatiegrenzen vastleggen vóór wijzigingen aan API, opslag of database.

## 1. Gecontroleerde bestanden

- `player-hub/players.js` op `player-hub/backend-staging` — een oudere snapshot van 15 KB; niet de actieve Player Hub-versie.
- `player-hub/players.js` op `player-hub/staging-foundation` — de actuele staging-UI (138 KB, SHA `d04362962f6d8c15bbad5c551a81cc2d56caf7f9`), afzonderlijk gecontroleerd voor de gebruikersinterface.
- `backend/public/api/v1/index.php` — progress-validatie, merge, XP-ledger en toekenning.
- `backend/database/migrations/003_progression_ledger.sql` — huidige XP-ledger en missietabellen.
- `backend/tests/progression.test.php` — XP-levels en progressiehelpers.
- `backend/tests/progress-merge.test.php` — mergegedrag voor meerdere apparaten.
- `src/data/catalogue.ts`, `src/stores/atlas.ts`, `src/domain/types.ts` — de afzonderlijke Atlas-appdatalaag en kaartcatalogus.

Let op: de Player Hub is in deze repository een aparte module onder `player-hub/`; de Atlas-app gebruikt daarnaast `src/`. De eerder genoemde upstream-paden `ui/core.js` en `data/wiki/*` zijn niet de paden van deze repository. De upstream GTA6-HQ broninventaris moet daarom apart worden gekoppeld aan de daadwerkelijke lokale Player Hub-build en mag niet als lokale bestandsstructuur worden behandeld.

## 2. Bestaande Player Hub-voortgangsidentiteiten

In de actuele `player-hub/staging-foundation` Player Hub worden de volgende onderdelen rechtstreeks uit `UserStore.get(key, fallback)` gelezen:

| Onderdeel | Huidige sleutel | Huidige ID-vorm in Player Hub |
|---|---|---|
| Ontdekkingen | `discovered` | `<category.key>/<entry.slug>` |
| Collectibles | `collectible-ticks` | `entry.slug` |
| Gidsstappen | `guide-checks` | objectkeys |
| Trophies | `trophies-earned` | `entry.slug` |
| Challenges | `challenges-done` | objectkeys |
| Favorieten | `favourites` | bestaande UserStore-waarde |
| Collecties | `collections` | bestaande UserStore-waarde |
| Garage | `garage` | bestaande UserStore-waarde |

De Player Hub filtert ontdekkingen tegen de huidige wiki-categorieën en -slugs. Een hernoemde slug kan daardoor een bestaande ontdekking onzichtbaar maken, zelfs als de ruwe opslagwaarde nog aanwezig is. Collectibles en trophies gebruiken eveneens slugs. Deze waarden mogen niet zonder expliciete aliasmapping worden omgezet.

De upstream UserStore is nu rechtstreeks gecontroleerd in GTA6-HQ v0.4.0 (`ui/core.js`, SHA `5abe0c744a6a39733cb3079d23dcb6328b4a3977`). `UserStore.profile()` leest `prefs.get('profile')`: `jason` en `lucia` krijgen eigen prefixes; `Shared` houdt de bestaande platte sleutels. De profielgevoelige set bevat 16 onderdelen, waaronder `map-views` en `street-starts`. De aparte gamekeuze wordt in `ui/online.js` opgeslagen als `prefs.get('game')` (`story` of `online`), maar `UserStore.key(part)` gebruikt die gamekeuze niet. **Dus de upstream opslag scheidt momenteel Jason/Lucia/Shared, maar niet Story Mode en GTA Online.** Dat is een concreet integratiegat dat we eerst additief moeten oplossen; we mogen de bestaande `jason-*`, `lucia-*` en platte Shared-sleutels niet hernoemen of overschrijven. De actuele Player Hub `syncableParts` bevat 14 onderdelen en mist de twee upstream-profielonderdelen `map-views` en `street-starts`; de backend-allowlist mist die eveneens.

## 3. Backend-allowlist en synchronisatie

De huidige API staat exact deze 14 progressieonderdelen toe:

`favourites`, `favourite-pins`, `collections`, `discovered`, `collectible-ticks`, `guide-checks`, `routes`, `journal`, `weapon-locker`, `garage`, `trophies-earned`, `cheats-done`, `challenges-done`, `map-markers`.

Per onderdeel geldt nu:
- JSON-array/object vereist;
- maximaal 65.536 bytes per onderdeel;
- maximaal 5.000 top-level records;
- lege totale payload wordt geweigerd.

De API bevat momenteel geen expliciete opslagonderdelen voor `map-views`, `street-starts` of `hundred-counts`. Deze mogen niet zomaar worden toegevoegd: eerst moeten we aantonen dat de actieve UserStore ze daadwerkelijk gebruikt, vaststellen wat de waarde-/ID-vorm is en bepalen of ze persoonlijke instellingen, tellers of XP-relevante progressie zijn.

## 4. XP-ledger: bevestigde foutconditie

De huidige `progressionAwardNewProgress()` leidt XP-kandidaten af uit het verschil tussen de oude en nieuwe payload. `progressionAwardEvent()` controleert daarna de dagelijkse limiet.

Als de dagelijkse limiet vol is, wordt geen ledger-event geschreven. De progressiepayload is echter al de nieuwe opgeslagen toestand. Bij een volgende synchronisatie is de activiteit dus niet langer nieuw en wordt zij niet opnieuw als kandidaat aangeboden.

Gevolg: een geldige activiteit kan permanent zonder XP blijven terwijl de checklist als voltooid staat. Dit is reproduceerbaar op basis van de huidige functiestructuur en moet met een gerichte regressietest worden afgedekt vóór de claim-/pending-oplossing wordt ingebouwd.

De bestaande ledger heeft twee unieke waarborgen:
- `(user_id, idempotency_key)`;
- `(user_id, event_type, entity_type, entity_id)`.

De huidige idempotency-key bevat eventtype, entiteitstype en entiteits-ID, maar geen game-mode. Een toekomstige Story Mode / GTA Online-scheiding moet daarom ook de database-unieke identiteit en bestaande ledgercompatibiliteit zorgvuldig ontwerpen; alleen een extra JSON-veld is onvoldoende.

## 5. XP-regels die ongewijzigd moeten blijven tijdens de eerste technische uitbreiding

| Event | XP | Huidige daglimiet |
|---|---:|---:|
| Ontdekking | 10 | 5 |
| Collectible | 5 | 10 |
| Gidsstap | 5 | 6 |
| Trophy | 20 | Geen |
| Challenge | 10 | 5 |

De bestaande levels, missies, streakregels en rewards zijn buiten scope voor een eerste additieve opslagmigratie. Wijzigingen daaraan vragen afzonderlijke tests en een apart akkoord.

## 6. Testsituatie

- `backend/tests/progression.test.php` test mergehelpers, levelgrenzen en kandidaatselectie.
- `backend/tests/progress-merge.test.php` test onder meer additive merges, lijstduplicaten en conflicten.
- De huidige tests bewijzen nog niet het gedrag van een activiteit die door een volle daglimiet geen XP krijgt en later opnieuw wordt verwerkt.
- Er zijn nog geen regressietests voor accountbrede unieke XP over Jason/Lucia/Shared of voor Story Mode versus GTA Online.
- De daadwerkelijke stagingdatabase en browseropslag zijn vanuit deze repository-audit niet uitgelezen. Er worden geen aantallen gebruikers, records of live opgeslagen IDs verondersteld.

## 7. Implementatievolgorde op basis van deze audit

1. **UserStore-scope exact vaststellen**: vind de daadwerkelijk geladen upstream-versie, de character/game-mode-selectie en de persistente keys per profiel.
2. **Volledige upstream-ID-inventaris**: exporteer alle actieve wiki-/kaart-/tracker-/guide-/challenge-identiteiten en maak een aliasbestand; wijzig nog geen bestaande ID.
3. **Pure PHP claim-engine**: bouw en test een database-onafhankelijke claimplanner die account + mode + canonical activity ID dedupliceert, characterstatus apart houdt en pending claims deterministisch verwerkt.
4. **SQL-ontwerp en compatibiliteit**: pas na stap 1–3 een additieve migratie ontwerpen voor de feitelijke MySQL/MariaDB-versie.
5. **API-integratie in staging**: pas na regressietests en een read-only staginginventarisatie.

## 8. Harde veiligheidsgrenzen

- Geen bestaande voortgangsrijen herschrijven of opschonen.
- Geen XP met terugwerkende kracht uitkeren zonder gecontroleerde reconciliatie en expliciet besluit.
- Geen bestaande allowlistonderdelen verwijderen of hernoemen.
- Geen upstream-slugs automatisch als permanente SocialBoost-ID behandelen.
- Geen SQL uitvoeren in deze fase.
- Geen wijzigingen op productie of in de actieve stagingbranch.


## 9. Nieuwe geïsoleerde claimplanner — eerste technische stap

Er is een database-onafhankelijke planner toegevoegd in `backend/lib/ProgressionClaims.php`, met regressietests in `backend/tests/progression-claims.test.php`.

De planner:
- maakt de claimidentiteit accountbreed op basis van game mode + event type + entity type + canonieke activiteit-ID;
- herkent voor Story Mode ook de bestaande v1-idempotencyhash (`event_type|entity_type|entity_id`), zodat reeds verdiende XP niet opnieuw kan worden uitgekeerd na de mode-splitsing;
- bewaart Jason/Lucia/Shared als karaktercontext, maar neemt karakter niet op in de Story Mode XP-deduplicatiesleutel;
- houdt Story Mode en GTA Online juist wel uit elkaar;
- verwerkt bestaande pending claims vóór nieuwe kandidaten;
- bewaart claims die door de daglimiet niet kunnen worden toegekend als pending resultaat;
- weigert ongeldige game-mode/character-combinaties.

Dit is nadrukkelijk een pure planner: nog geen databasepersistency, geen API-route en geen XP-ledgerwrite. De volgende stap is de planner testen in CI en daarna een additieve opslaglaag ontwerpen. De daadwerkelijke actieve UserStore-bron en de upstream-canonieke IDs blijven een harde voorwaarde vóór API-integratie.


## 10. Upstream v0.4.0 — geverifieerde opslagstructuur

- `ui/core.js` commit SHA: `5abe0c744a6a39733cb3079d23dcb6328b4a3977`.
- `PROFILE_PARTS` bevat 16 sleutels: `favourites`, `favourite-pins`, `collections`, `discovered`, `collectible-ticks`, `guide-checks`, `routes`, `map-views`, `street-starts`, `journal`, `weapon-locker`, `garage`, `trophies-earned`, `cheats-done`, `challenges-done`, `map-markers`.
- Profielkeying: Shared gebruikt de bestaande platte sleutel; Jason en Lucia krijgen `jason-<part>` en `lucia-<part>`.
- Gamekeuze: `prefs.get('game')` kiest `story` of `online`, maar is niet opgenomen in `UserStore.key(part)`.
- De huidige Player Hub sync en backend allowlist ondersteunen 14 van de 16 upstream-onderdelen. `map-views` en `street-starts` ontbreken.
- `hundred-counts` is geen onderdeel van de gecontroleerde `PROFILE_PARTS`-set; de bestaande honderd-checklist moet apart worden onderzocht voordat we er een XP-event of synchronisatiesleutel aan koppelen.

Dit betekent dat de eerder vastgelegde scheiding Story Mode / GTA Online nog niet door de upstream UserStore wordt afgedwongen. De volgende architectuurstap moet dit oplossen zonder legacy-sleutels te migreren of te verwijderen, en moet de 16 upstream-onderdelen inventariseren vóór uitbreiding van de API-allowlist.

# Progression v2 — additief opslagontwerp (review, geen migratie)

Datum: 9 december 2026
Status: ontwerp ter technische review; niet uitvoerbaar SQL.
Scope: uitsluitend geïsoleerde Player Hub-stagingarchitectuur. Geen database-, API-, staging- of productieaanpassing.

## 1. Doel en invarianten

1. XP is accountbreed.
2. Story Mode en GTA Online zijn afzonderlijke XP-scopes.
3. Jason, Lucia en Shared behouden afzonderlijke ontdekkingsstatussen en karaktercontext.
4. Dezelfde canonieke Story Mode-activiteit levert per SocialBoost-account maximaal één keer XP op, ongeacht Jason, Lucia of Shared.
5. Activiteiten die door een daglimiet niet direct XP krijgen, blijven duurzaam pending en worden later opnieuw beoordeeld.
6. Bestaande Story Mode-ledgerregels blijven geldig; de mode-splitsing mag geen dubbele uitbetaling veroorzaken.
7. Bestaande levels, missies, streaks, rewards, XP-bedragen en daglimieten blijven in deze eerste uitbreiding ongewijzigd.

## 2. Bestaande schema-beperkingen

Migratie 003 definieert player_xp_events met een unieke idempotency_key per account en daarnaast een unieke sleutel op (user_id, event_type, entity_type, entity_id). De huidige idempotency-hash bevat geen game mode. Alleen een modeveld toevoegen is onvoldoende: de bestaande unieke entiteitsconstraint zou Story Mode en GTA Online met dezelfde event/entity/ID-combinatie nog steeds blokkeren.

De API lockt player_progression met SELECT FOR UPDATE. De exacte transactieranden rond progress-merge en XP-toekenning moeten vóór integratie volledig worden nagelopen. De huidige pure claimplanner voert geen SQL uit en bewaart pending claims niet.

## 3. Voorgestelde opslagverantwoordelijkheden

### A. XP-ledger blijft de bron voor daadwerkelijk toegekende XP

player_xp_events blijft append-only en bepaalt totaal-XP, level/rang, XP-logboek, dagelijkse limieten en bestaande streakberekeningen.

Voor mode-scoping moet het schema conceptueel een expliciete game_mode kennen. Bestaande rijen worden bij migratie als story_mode geïnterpreteerd. De unieke entiteitsconstraint moet modebewust worden, zodat dezelfde canonieke ID in Story Mode en GTA Online naast elkaar kan bestaan. Oude v1-idempotencyhashes moeten herkenbaar blijven voor Story Mode-compatibiliteit.

Niet doen: bestaande hashes herschrijven of historische events opnieuw invoeren.

### B. Duurzame claimadministratie

Voeg conceptueel een afzonderlijke claimadministratie toe, bijvoorbeeld player_xp_claims. Dit is niet het XP-totaal; het registreert de lifecycle van een XP-aanspraak.

Benodigde gegevens: account-ID; game mode; event type; entity type; canonieke activiteit-ID; karaktercontext; vastgestelde XP-waarde; status pending/awarded; eerste waarnemingsdatum; laatste beoordelingsdatum; verwijzing naar het ledger-event na toekenning; timestamps.

Unieke claimidentiteit: account + game mode + event type + entity type + canonieke activiteit-ID. Karakter hoort niet in die unieke identiteit voor Story Mode. Karakter blijft metadata zodat de ontdekking aan het juiste profiel gekoppeld blijft.

Een claim wordt pas awarded wanneer het bijbehorende XP-ledger-event in dezelfde database-transactie is vastgelegd. Pending claims blijven bestaan wanneer een volgende sync de activiteit niet meer als nieuw detecteert.

### C. Daglimieten

De bestaande limieten blijven per eventtype en account gelden. Mode-splitsing mag niet ongemerkt extra dagelijkse XP opleveren. De planner ontvangt bestaande aantallen per eventtype, beoordeelt oudste pending claims eerst en daarna nieuwe kandidaten. Niet-toekenbare claims blijven pending.

## 4. Transactie- en concurrencyregels

De uiteindelijke API-integratie moet één atomair transactiepad gebruiken:

1. Start transactie.
2. Maak zo nodig de account-progressierij aan en lock deze met FOR UPDATE.
3. Lees ledgeridentiteiten, legacy Story Mode-identiteiten, pending claims en dagtellingen.
4. Voeg nieuwe geldige kandidaten idempotent toe aan de claimadministratie.
5. Laat de pure planner pending claims vóór nieuwe kandidaten beoordelen.
6. Schrijf toegekende events in player_xp_events en markeer de corresponderende claims awarded.
7. Laat niet-toegekende claims pending.
8. Commit pas wanneer progress-payload, claims en ledger consistent zijn opgeslagen.

Bij iedere fout: rollback van de volledige transactie. Een unieke databaseconstraint blijft de laatste bescherming tegen dubbele claims bij gelijktijdige requests; alleen een voorafgaande SELECT is onvoldoende.

Open controlepunt: verifieer in de actieve API-route dat progress-payloadwrite, claimwrite en ledgerwrite daadwerkelijk binnen dezelfde transactie vallen. Dit wordt nog niet verondersteld.

## 5. Legacy- en ID-compatibiliteit

- Oude XP-ledgerregels zonder mode zijn Story Mode-legacy.
- De planner controleert voor Story Mode ook de oude v1-hash event_type|entity_type|canonical_id.
- Dit werkt alleen als de canonieke ID exact gelijk is aan de oude entity-ID.
- Huidige Player Hub-ID's omvatten category.key/entry.slug voor ontdekkingen en entry.slug voor collectibles/trophies.
- Slugwijzigingen kunnen bestaande voortgang onzichtbaar maken. Een geversioneerde alias-/canonical-ID-manifest is vereist vóór omzetting.
- Geen automatische slug-normalisatie, ID-rewrite of XP-retrobetaling.

## 6. UserStore: apart compatibility-contract vereist

De gecontroleerde upstream UserStore scheidt Jason en Lucia via prefixes en behoudt Shared als legacy platte sleutel. De gamekeuze story/online zit momenteel niet in UserStore.key(part).

Daarom blijven bestaande Shared/Jason/Lucia-sleutels leesbaar als Story Mode-legacy. GTA Online krijgt eigen opslagkeys en namespace. Er wordt niets automatisch van Story Mode naar Online gekopieerd. Alle 16 upstream PROFILE_PARTS moeten worden geïnventariseerd; map-views en street-starts ontbreken momenteel in de sync-allowlist. hundred-counts blijft buiten scope totdat trackerbron en ID-vorm zijn bevestigd.

Dit contract moet eerst in een aparte frontend/backend compatibility-test worden bewezen, vóór uitbreiding van de API-allowlist.

## 7. Vereiste tests vóór API-integratie

1. Jason ontdekt Story Mode-item: één accountclaim en één XP-event.
2. Lucia ontdekt daarna hetzelfde canonieke item: eigen ontdekking opgeslagen, nul extra XP.
3. Shared ontdekt daarna hetzelfde item: nul extra XP.
4. GTA Online ontdekt dezelfde event/entity/ID-combinatie: afzonderlijke claim en XP-event.
5. Daglimiet bereikt: claim blijft duurzaam pending.
6. Volgende UTC-dag: pending claim wordt vóór nieuwe kandidaten verwerkt.
7. Herhaalde of gelijktijdige sync: nooit dubbel XP.
8. Legacy Story Mode-event met oude hash: geen dubbele XP.
9. Oude slug en nieuwe canonical ID: geen automatische match zonder expliciete alias.
10. Fout halverwege opslag: volledige rollback, geen gedeeltelijke claim/XP-toekenning.
11. Bestaande progress-merge-, level-, missie-, streak- en rewardtests blijven groen.
12. Story Mode/Online opslagkeys blijven gescheiden en legacy keys intact.

## 8. Go/no-go voorwaarden

Voordat uitvoerbare SQL of API-integratie wordt gemaakt:
- lees de volledige actuele API-route en bepaal exacte transactiegrenzen;
- controleer read-only de stagingdatabase: serverproduct/-versie, migratiestatus, tabellen, indexes en ledgerkolommen;
- bevestig dat alleen de geïsoleerde stagingdatabase wordt benaderd;
- voltooi de upstream-ID- en aliasinventaris;
- maak een rollback-/backupplan en test migratie op een disposable kopie;
- laat het ontwerp expliciet reviewen.

Tot die voorwaarden zijn afgevinkt: geen SQL uitvoeren, geen stagingdatabase muteren, geen productie aanraken en PR #53 draft laten.

## 9. Verificatie van de huidige synchronisatietransactie

De actuele PUT-route voor /api/v1/progress is inmiddels regel voor regel gecontroleerd. De route start een PDO-transactie, lockt de bestaande player_progress-rij met FOR UPDATE, berekent de merge, roept progressionAwardNewProgress aan, schrijft daarna de samengevoegde payload en commit. Bij een exception volgt rollback. De huidige payloadwrite en bestaande XP-ledgerwrite vallen dus al binnen dezelfde transactie.

Dit is een gunstige basis voor de claimintegratie: de duurzame claimwrite en pending-verwerking kunnen in dit bestaande transactiepad worden opgenomen. De accountbrede progressionLock gebruikt daarnaast player_progression FOR UPDATE. De integratie moet dezelfde lockvolgorde consequent aanhouden en tests voor gelijktijdige syncs toevoegen.

Deze controle bevestigt alleen de broncode op deze GitHub-branch; de actieve stagingdatabase, migratiestatus en runtime blijven nog niet read-only geverifieerd.


## 10. Read-only stagingdatabasepreflight — uitgevoerd 9 december 2026

De preflight is uitgevoerd via de dedicated player-test.socialboost.nl host. Het script controleerde expliciet dat de configuratie naar uitsluitend sb_playerhub_test wees, opende een read-only transactie en las alleen metadata uit information_schema. Geen gebruikerspayloads zijn gelezen en er zijn geen writes of DDL uitgevoerd.

Bevestigde runtime:
- Database: sb_playerhub_test.
- Server: MariaDB 11.4.13-MariaDB-cll-lve.
- De tabellen users, player_progress, player_progression, player_xp_events en player_missions bestaan en gebruiken InnoDB met utf8mb4_unicode_ci.
- De XP-ledger heeft de bestaande kolommen id, user_id, event_type, entity_type, entity_id, xp_awarded, period_date, idempotency_key, metadata en created_at.
- De huidige unieke ledgerindexen zijn (user_id,idempotency_key) en (user_id,event_type,entity_type,entity_id). Geen van beide bevat een game-mode.
- De voortgangspayload staat in player_progress.payload; de bestaande accountlock staat in player_progression.

De preflight vroeg geen migratiehistorietabel op en las geen gebruikers- of XP-records. Daarom is alleen het aanwezige schema bevestigd; niet welke migratiebestanden historisch op welk moment zijn uitgevoerd.

## 11. Belangrijke branch-reconciliatie vóór implementatie

De actuele branch player-hub/staging-foundation bevat inmiddels de map-specifieke voortgangsuitbreiding:
- discovered-scoped is toegestaan en gevalideerd als story_mode/gta_online plus jason/lucia/shared.
- progressionScopedDiscoveryKeys() verwerkt de scoped kaartontdekkingen en gebruikt de gedeelde map-identity adapter.
- De actuele Player Hub frontend synchroniseert discovered-scoped.

De oudere basisbranch player-hub/backend-staging waarop deze voorbereiding oorspronkelijk is gebaseerd, mist deze uitbreiding. PR #53 mag daarom niet blind als backend-snapshot over de huidige staging-foundation worden gezet. De claimintegratie moet worden gebouwd tegen de actuele staging-foundation-API en de bestaande scoped-map XP-route behouden.

## 12. Consequenties voor het migratieontwerp

MariaDB 11.4 en InnoDB ondersteunen de benodigde additieve claimtabel en unieke samengestelde index. De bestaande ledger-unieke index is echter aantoonbaar mode-onafhankelijk. Alleen een game_mode-kolom toevoegen lost de bestaande unieke entiteitsconstraint niet op.

Vóór een uitvoerbare migratie moet één van deze strategieën expliciet worden gekozen en getest:
1. de ledger-index gecontroleerd modebewust vervangen, met een bewezen Story Mode-legacycompatibiliteitspad; of
2. de bestaande ledger-identiteit behouden voor legacy Story Mode en voor nieuwe Online-events een expliciet namespaced ledger-ID gebruiken, terwijl de aparte claimtabel de canonieke mode + activiteit-identiteit bewaart.

Geen van beide strategieën is al geïmplementeerd. De bestaande XP-events, idempotency-hashes en unieke indexen blijven onaangeroerd. De volgende implementatiestap is een geïsoleerde migratieproef op een disposable kopie van het staging-schema, gevolgd door rollbacktest; niet uitvoeren op de actieve stagingdatabase.

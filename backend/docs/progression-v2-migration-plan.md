# Player Hub — Progression v2 voorbereiding

Status: ontwerp en implementatievoorbereiding  
Doelbranch: `player-hub/progression-v2-prep`  
Basis: `player-hub/backend-staging`  
Databasewijzigingen: **niet uitgevoerd**  
Productie: **niet aangeraakt**

## 1. Doel en vaste productregels

Deze fase bereidt de accountbrede voortgang voor zonder bestaande spelerdata te herschrijven.

1. Eén SocialBoost-account heeft één accountbreed XP-totaal en één accountniveau.
2. Story Mode en GTA Online zijn afzonderlijke voortgangsscope's.
3. Binnen Story Mode houden Jason, Lucia en Shared hun eigen ontdekkings- en checkliststatus.
4. Hetzelfde canonieke kaartitem kan binnen één account en één game-mode maximaal één keer account-XP opleveren, ongeacht of Jason, Lucia of Shared het item ontdekt.
5. Een ontdekking door Jason wordt niet automatisch als ontdekking van Lucia of Shared gemarkeerd. Alleen de XP-claim is accountbreed uniek.
6. Een item in GTA Online is geen duplicaat van een Story Mode-item: de game-mode hoort bij de identiteit van een XP-claim.
7. Alle bestaande kaartitems, categorieën, IDs, gidsstappen, collectibles, missies, uitdagingen, beloningen en gratis functies moeten behouden blijven.
8. Een upstream kaartupdate mag nooit stilzwijgend bestaande SocialBoost-identiteiten of XP-historie veranderen.

## 2. Wat de huidige backend al doet

De huidige staging-API bewaart voortgang als één JSON-payload per gebruiker in `player_progress`. De XP-ledger `player_xp_events` voorkomt dubbele XP met een unieke sleutel op gebruiker + event-idempotency-key en op gebruiker + eventtype + entiteitstype + entiteits-ID.

De bestaande XP-regels zijn:
- ontdekking: 10 XP, maximaal 5 per UTC-dag;
- collectible: 5 XP, maximaal 10 per UTC-dag;
- gidsstap: 5 XP, maximaal 6 per UTC-dag;
- trophy: 20 XP, geen daglimiet;
- challenge: 10 XP, maximaal 5 per UTC-dag.

De bestaande synchronisatie berekent XP-kandidaten door de oude en nieuwe JSON-payload te vergelijken. Dat is veilig voor gewone incrementele synchronisatie, maar heeft een belangrijk randgeval: wanneer een nieuwe activiteit al in de opgeslagen voortgang staat en de daglimiet op dat moment is bereikt, wordt de activiteit wel bewaard maar krijgt zij later geen nieuwe XP-kans. Bij de volgende synchronisatie is het item immers niet langer nieuw.

## 3. Voorgestelde datalaag

Dit is een doelmodel; nog geen uitvoerbare SQL-migratie.

### 3.1 Accountbrede XP-claims

Voeg een duurzame claim-/wachtrijlaag toe naast de bestaande ledger. Conceptueel bevat iedere claim:

- interne claim-ID;
- account-ID;
- game-mode (`story` of `online`);
- eventtype en entiteitstype;
- canonieke SocialBoost-activiteit-ID;
- XP-waarde op het moment van claim;
- status (`pending`, `awarded`, eventueel `rejected`);
- aangemaakt-op en toegekend-op;
- verwijzing naar het ledger-event zodra toegekend.

Unieke identiteit: account + game-mode + canonieke activiteit-ID + XP-eventtype. De gekozen sleutel moet bij implementatie ook samengestelde eventtypen veilig onderscheiden.

Gedrag:
1. Een nieuwe geldige activiteit maakt één claim aan.
2. Als de daglimiet ruimte heeft, wordt de claim direct als ledger-event toegekend.
3. Als de daglimiet vol is, blijft de claim pending; de activiteit zelf blijft gewoon opgeslagen.
4. Een latere verwerking kent pending claims toe zodra de relevante daglimiet weer ruimte heeft.
5. Een claim kan nooit twee keer worden toegekend, ook niet bij gelijktijdige synchronisaties of retries.
6. Pending claims worden deterministisch verwerkt (oudste eerst) en onder dezelfde accountlock als XP-toekenning.
7. De bestaande ledger blijft de bron voor het daadwerkelijk toegekende XP-totaal. Pending claims tellen niet mee in XP, levels, streaks of beloningen.

Belangrijk: bestaande oude voortgang bevat niet noodzakelijk genoeg historische informatie om te bewijzen wanneer een item voor het eerst is ontdekt of of het eerder door de daglimiet is tegengehouden. Daarom mag een migratie niet automatisch alle bestaande ontdekkingen met terugwerkende kracht belonen. Eerst een read-only reconciliatierapport en een expliciet besluit over eventuele compensatie.

### 3.2 Gescheiden spel- en personagevoortgang

De voortgangsidentiteit moet minimaal bestaan uit:
- account;
- game-mode;
- character-scope.

Voor Story Mode zijn de character-scopes `jason`, `lucia` en `shared`. Voor GTA Online gebruiken we een eigen Online-scope, zonder Jason/Lucia-voortgang te vermengen.

De accountbrede XP-claim gebruikt bewust niet de character-scope voor de unieke sleutel. De opgeslagen ontdekking/checkliststatus gebruikt die scope juist wél. Zo kunnen Jason en Lucia ieder hun eigen kaartvoortgang hebben zonder dubbele account-XP.

De bestaande `player_progress`-payload blijft tijdens een overgang intact. Nieuwe opslag wordt pas leidend nadat:
- alle bestaande onderdelen expliciet zijn gemapt;
- oude en nieuwe payloads gecontroleerd gelijkwaardig kunnen worden gelezen;
- een back-up en rollbackpad bestaan;
- tests aantonen dat geen bestaand onderdeel verloren gaat.

### 3.3 Canonieke SocialBoost-ID's en upstream-aliases

Upstream kaart-ID's en fallback-sleutels mogen niet rechtstreeks de permanente SocialBoost-identiteit bepalen.

Voorgesteld register:
- immutable SocialBoost-ID;
- huidige upstream bron en bron-ID;
- eventuele oude upstream-ID's/aliassen;
- itemtype/categorie;
- status (actief, samengevoegd, ingetrokken);
- expliciete alias-relatie naar de canonieke ID.

Bij een upstream update wordt eerst een diff/reconciliatie gemaakt. Een wijziging van naam, coördinaten, slug of categorie mag niet automatisch een nieuw XP-item opleveren. Ambigue matches worden ter beoordeling aangeboden; nooit automatisch samengevoegd op alleen een vergelijkbare naam.

## 4. Veilige migratievolgorde

1. **Inventarisatie en nulmeting** — schema, aantallen gebruikers, voortgangspayloads, XP-events, missies en bestaande ID-formaten read-only vastleggen.
2. **Back-up en hersteltest** — volledige stagingdatabaseback-up maken en aantonen dat herstel mogelijk is.
3. **ID-reconciliatie** — alle bestaande kaart- en checklist-ID's naar canonieke IDs mappen; onzekere matches apart houden.
4. **XP-reconciliatie** — bestaande ledger-events als reeds toegekend markeren; ontbrekende claims alleen rapporteren, niet automatisch belonen.
5. **Additieve schema-uitbreiding** — nieuwe tabellen/indexen toevoegen zonder bestaande tabellen of kolommen te verwijderen.
6. **Dual-read/dual-write in staging** — oude data blijven lezen; nieuwe scope-opslag gecontroleerd vullen en vergelijken.
7. **Regressie- en integratietests** — bestaande functionaliteit en nieuwe scope-/claimregels testen.
8. **Stagingvalidatie** — handmatige browser- en API-tests met testaccounts, inclusief twee apparaten en meerdere personages.
9. **Go/no-go** — pas na expliciet akkoord een afzonderlijk productieplan, back-up, migratievenster en rollbackprocedure opstellen.

Geen enkele stap in dit document voert een databasewijziging uit.

## 5. Verplichte regressietests

### XP en karaktervoortgang
- Jason ontdekt item X: Jason-status wordt opgeslagen en account krijgt de toepasselijke XP.
- Lucia ontdekt daarna item X: Lucia-status wordt opgeslagen, maar account krijgt geen tweede XP.
- Shared ontdekt daarna item X: Shared-status wordt opgeslagen, maar account krijgt geen tweede XP.
- Een ander item Y kan wel afzonderlijk XP opleveren.
- Hetzelfde canonieke item in GTA Online heeft een aparte scope en wordt niet per ongeluk als Story Mode-duplicaat behandeld.
- XP, level en beloningen blijven accountbreed; karakterstatus blijft gescheiden.

### Daglimiet en pending claims
- Activiteiten onder de daglimiet worden direct toegekend.
- Activiteiten boven de daglimiet blijven pending en blijven zichtbaar in de voortgang.
- Een volgende verwerkingsronde kent pending claims maximaal één keer toe zodra er ruimte is.
- Herhaalde of gelijktijdige syncs maken geen dubbele claims of ledger-events.
- Pending claims tellen niet mee in XP, level, streak of missies voordat ze zijn toegekend.
- Een crash tussen claimaanmaak en ledger-toekenning laat een herstelbare claim achter.

### Bestaande functionaliteit en upstream
- Alle bestaande kaartitems en categorieën blijven bereikbaar en afvinkbaar.
- Alle vijf bestaande XP-eventtypen behouden hun huidige waarden en limieten, tenzij een apart goedgekeurd productbesluit dat wijzigt.
- Gidsen, collectibles, trophies, challenges, dagelijkse/wekelijkse missies, streaks, profielstatistieken en rewards blijven werken.
- Upstream-ID-wijzigingen veroorzaken geen dubbele ontdekkingen of dubbele XP.
- Onbekende of ambigue ID's worden niet stilzwijgend verwijderd of samengevoegd.
- Verificatie-, login-, profiel-, community- en moderatiefuncties blijven ongewijzigd.

## 6. Open technische aandachtspunten vóór uitvoerbare migratie

- De exacte opslagvorm van character/game-mode-progressie moet aansluiten op de huidige frontend UserStore, inclusief de bestaande Jason/Lucia-prefixen en Shared-compatibiliteit.
- De frontend synchroniseert momenteel niet alle upstream UserStore-onderdelen. De complete allowlist en payloadlimieten moeten per onderdeel worden vastgesteld; onder meer `map-views`, `street-starts` en gedeeltelijke `hundred-counts` vragen expliciete behandeling.
- De huidige API-merge is additief, maar niet voldoende om willekeurige JSON-structuren zonder verlies om te zetten naar scoped opslag.
- De dagelijkse limiet is momenteel gebaseerd op UTC en bestaande eventtypes. De nieuwe claimverwerker moet die bestaande productregels respecteren en mag geen limieten omzeilen.
- De huidige XP-ledger is accountbreed maar kent nog geen game-mode-kolom. De exacte compatibele uitbreiding en unieke indexstrategie moeten eerst worden getest op de gebruikte MariaDB-versie.
- De huidige API-export is versie 2. Een volgende exportversie moet scope-data en pending claims veilig exporteren zonder secrets of interne tokens.

## 7. Definition of done voor deze voorbereidingsfase

- Dit ontwerp staat los van de actieve staging- en productiebranches.
- Er zijn geen bestaande bestanden overschreven.
- Er is geen SQL uitgevoerd en geen database gewijzigd.
- De uitvoerbare migratie wordt pas geschreven na afronding van de ID-inventarisatie, schema-/MariaDB-compatibiliteitscontrole en een testbaar rollbackontwerp.

# Player Hub — UX-principes en beschermingsregels

## Doel
Mijn Leonida moet een gamer zonder voorkennis direct laten begrijpen:
1. wat Story Mode op SocialBoost inhoudt;
2. welke concrete actie als eerste zinvol is;
3. hoe ontdekkingen, gidsen, collectibles en missies bijdragen aan SocialBoost-XP;
4. waar voortgang, personages, account en beloningen terug te vinden zijn.

## Taal en begeleiding
- Schrijf op B1-niveau, met korte zinnen en concrete werkwoorden.
- Leg een functie uit vóór de gamer ermee aan de slag gaat.
- Gebruik steeds dezelfde woorden voor dezelfde actie: ontdekken, bijhouden, synchroniseren, claimen.
- Geef één duidelijke aanbevolen volgende stap, gebaseerd op de echte voortgang en beschikbare acties.
- Leg uit wat een actie oplevert en waar de knop naartoe gaat.
- Maak onderscheid tussen SocialBoost-XP en statistieken uit de GTA-game.
- Story Mode is de huidige focus; GTA Online blijft zichtbaar als toekomstig, afzonderlijk onderdeel.

## UX-structuur
- Eerste scherm: doel van Mijn Leonida, spelmodus en een korte uitleg in drie stappen.
- Daarna: startstappen en één aanbevolen actie.
- Missies en kaartvoortgang zijn vindbaar via compacte paginanavigatie.
- Geavanceerde account-, privacy- en beheerfuncties blijven secundair en ingeklapt.
- Lange lijsten met statistieken, prestaties en beloningen blijven progressief ontsloten.

## Toegankelijkheid
- Alle bediening werkt met toetsenbord.
- Focus is altijd zichtbaar; modals sluiten met Escape.
- Touchdoelen zijn minimaal 44px.
- Respecteer prefers-reduced-motion.
- Mobiele kaarten stapelen verticaal en navigatie blijft horizontaal bedienbaar.

## Niet-onderhandelbare behoudsregels
- Nooit bestaande XP-events, levels, streaks, missies, claims, accountflows of voortgangsdata verwijderen of opnieuw modelleren als UX-wijziging.
- Jason, Lucia en Shared behouden hun afzonderlijke ontdekkingsstatus.
- Een canoniek kaartitem levert binnen één SocialBoost-account en dezelfde spelmodus maximaal één keer XP op.
- Story Mode en GTA Online blijven afzonderlijke scopes.
- Bestaande routes, DOM-ID's, data-attributen en API-contracten blijven behouden tenzij een afzonderlijke technische wijziging expliciet is goedgekeurd.
- Geen productie-deployment vanuit deze UX-taak; uitsluitend staging.

# Eindrapport 21 december 2026 (staging, productie niet aangeraakt)

Legenda: **Gebouwd** / **Lokaal** getest / **CI** groen / **Staging** live gezien / **Productie** klaar. "Live gezien" = door Claude in een echte (ingelogde) browser.

| Onderdeel | Gebouwd | Lokaal | CI | Staging | Productie |
|---|---|---|---|---|---|
| Inloggen + foutmelding in het Nederlands | ja | ja | ja | ja (door jou, telefoon en laptop) | nee, backend ontbreekt |
| Accountbalk en spelerchip (levelring, opgeslagen-stip, menu) | ja | ja | ja | ja (ingelogd) | nee |
| Rustige indeling Vandaag/Mijn reis/Profiel (ingeklapte blokken, één actie) | ja | ja | ja | ja (desktop, ingelogd); telefoon niet gezien | nee |
| Intel afvinken (+5 XP, max. 6/dag = 30 XP, gedeeld met Field Manual) | ja | ja | ja | ja, door jou bevestigd met je echte account | nee |
| Links in Mijn Leonida naar XP-pagina's + missiebalk | ja | ja | ja | ja (links bevestigd) | nee |
| Weekranglijst (alleen openbare profielen) | ja | ja (voorbeelddata) | ja | ja, laadt; lijst nu leeg (4 accounts) | nee |
| Aanmeldmail naar eigenaar | ja | php -l | ja | **niet getest**, mailconfig staat op server | nee |
| Levelnamen uit één bron + CI-check | ja | ja | ja | n.v.t. | ja |
| Start Guide, Ontdek Leonida, `?utm_source=` fix | ja | ja | ja | ja | nee |
| Clips-feed (80 items, dagelijks) en Content-hub sync-fix | ja | ja | ja | ja | nee |
| robots.txt en sitemap (staging) | ja | ja | ja | ja | nee, productie krijgt andere robots |
| Anti-dubbele-XP test (30 XP/dag, nooit dubbel) | ja | php -l | ja | n.v.t. | ja |
| Moderatie | bestaand | n.v.t. | gedekt door community-e2e | handmatige test niet gedaan | nee |

## Niet getest of open
Aanmeldmail, echte telefoon op de rustige indeling, handmatige moderatietest, ranglijst met echte data, Elite-afstand als aparte regel in de masterprompt-vergelijking, oud GitHub-token nog niet ingetrokken.

## Links
Commits op `player-hub/progress-premium-polish`: `b55af99` (routefix), `f8753ad`/`1bba991` (Intel), `5a35160` (menu-links ongewijzigd), `68eab61` (welkom/daglimiet/levelnamen), `ab94b6c` en `33f97f5` (rustige indeling), `0261f59` (ranglijst, aanmeldmail, inklappen), `f2eb72a` (productieplan). PR's #105 t/m #107 (SEO-bestanden, clips-feed, Content-hub). Nulmeting: `docs/BASELINE-2026-12-21.md`. Plan: `docs/PRODUCTIEPLAN-2026-12-21.md`.

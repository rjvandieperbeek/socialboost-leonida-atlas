# Productieplan socialboost.nl (alleen plan, niets uitgevoerd)

Status (21 dec, 17:00): **opdracht gegeven door eigenaar, uitrol klaargezet, wacht op lege database in Plesk**. `https://player-test.socialboost.nl/` blijft de testomgeving: elke nieuwe update gaat eerst daarheen, pas na goedkeuring naar `https://socialboost.nl/`.

## 1. Wat er nu op productie staat (alleen gelezen, 21 dec)
- Oudere GTA 6 HQ-site met titel "SocialBoost Leonida | GTA VI kaart, database & gidsen" en beschrijving.
- `/players`, `/api/v1/session`, `/robots.txt` en `/sitemap.xml` geven **404**: Mijn Leonida, accounts, XP en de backend bestaan daar nog niet.
- Canonical wijst naar `https://www.socialboost.nl/`, `<html lang="en">`, geen `og:image`, geen `<h1>` in de eerste HTML.

## 2. Belangrijkste bevinding: dit is meer dan kopiëren
1. **Backend en database ontbreken op productie.** Mijn Leonida heeft PHP-API, MariaDB, migraties 003 t/m 005, een privé-configbestand (database, mail, eigenaar-adressen, Google-client) en mail-instellingen nodig. Die maak jij in Plesk aan; ik vraag nooit om wachtwoorden of sleutels in de chat.
2. **De backend is nu hard gekoppeld aan staging**: `SB_ALLOWED_ORIGIN`, de controle op de mapnaam `player-test.socialboost.nl` en nog een mapcontrole in `backend/public/api/v1/index.php`. Dat moet per omgeving instelbaar worden voordat het op productie kan. Dat bouw ik eerst en test ik op staging.
3. **De bestaande productie-workflow gebruikt `rsync --delete` op de hele map.** Dat zou `api/`, configuratie en alles wat niet in de build zit wissen. Ik vervang dat door: bouwen in een tijdelijke map, controleren, dan wisselen, met de vorige versie als terugdraaipunt.

## 3. Gaat mee / gaat niet mee
Gaat mee: Mijn Leonida (rustige indeling, spelerchip, XP, levels, rewards, Elite op level 35, Insider als level 31), SocialBoost Intel met afvinken (+5 XP, max. 30 XP per dag), eigen clips, Start Guide, weekranglijst, Community, schone links zonder `#`, alle reparaties.
Gaat niet mee of anders: staging-robots (`Disallow: /`), testaccounts en testdata, staging-hostnamen, diagnose-workflows, geheimen.

## 4. Uitrol in stappen (na elke stap een stopmoment)
0. Jouw akkoord op dit plan.
1. Read-only inventaris van productie (bestaande workflow `production-inventory`).
2. Back-up: complete docroot als archief + controle; database bestaat nog niet, dus daar is niets te verliezen.
3. Jij maakt in Plesk de database en het privé-configbestand aan (buiten de webroot). Ik geef de lijst met veldnamen, jij vult de waarden in.
4. Ik maak de backend omgevingsonafhankelijk, test dat op staging, daarna op een tijdelijke productie-submap zonder verkeer.
5. Migraties 003 t/m 005 draaien nadat de back-up en een droge controle (preflight) zijn geslaagd.
6. Frontend uitrollen met wisselmethode (geen `--delete` op de live map), met schone URL's en `.htaccess`.
7. Rooktest: home, kaart, `/players` (uitgelogd en ingelogd), inloggen, Intel afvinken, sitemap, robots, 404-pagina, mobiel 320 tot 430 px.
8. SEO inschakelen (zie 5) en pas daarna Search Console.
9. Terugdraaien: vorige map terugzetten (minuten). Database-terugdraaien via de verified back-up en rollback-scripts.

## 5. SEO voor socialboost.nl
- **robots.txt**: crawlers toestaan; blokkeer `/api/`, account-/Community-routes en `?`-staten; verwijs naar de sitemap.
- **sitemap.xml**: alleen publieke pagina's (home, kaart, wiki, Field Manual, Start Guide, Intel, Glitches, Clips, trophies, challenges), met schone URL's.
- **Niet indexeren** (`noindex`): `/players`, `/premium`, Community en profielen (privé of persoonlijk).
- **Per pagina**: unieke `<title>` en beschrijving, canonical, `og:image` en Twitter-kaart (eigen afbeelding, geen Rockstar-media), `lang="nl"`.
- **Eerste HTML voor crawlers**: een `<h1>` en korte tekst in de statische HTML, en echte 404's voor onbekende paden (nu geeft een SPA vaak een zachte 404).
- **Gestructureerde data**: `WebSite` en `Organization`.
- **Onofficieel fanproject**: disclaimer en bronvermelding blijven zichtbaar.
- Na uitrol: Search Console en Bing-tools koppelen, sitemap indienen (door jou, ik help met de stappen).

## 6. Wat ik van jou nodig heb
1. www of niet-www als hoofdadres (nu wijst de canonical naar www).
2. Akkoord dat `/players`, Premium en Community niet in Google komen.
3. Plesk-acties: database, privé-config, SMTP en Google-client op productie.
4. Een moment (bij voorkeur buiten piektijd) en jouw "akkoord op productie" per stap.

## 7. Risico's
Verkeerde robots (site verdwijnt uit Google), `--delete` op de live map, backend nog aan staging gekoppeld, ontbrekende mailconfig (geen verificatiemails), migratie zonder back-up. Elk risico heeft hierboven een stap of een stopmoment.

## 8. Besluiten van de eigenaar (21 dec)
- Hoofdadres: `https://socialboost.nl` (www en http sturen al door; canonical wordt het hoofdadres).
- `/players`, Premium en Community **wel** in Google (geen noindex).
- Alles van player-test gaat naar productie; Claude voert het uit.

## 9. Stand van de uitrol
- Backend is omgevingsonafhankelijk (staging en productie gescheiden config, database en origin). Staging getest en groen.
- Workflow `production-release.yml` (branch `production/release`): bouwen, lokale browsertest, databasecontrole, back-up docroot en database, schema aanmaken, uitrollen zonder wissen (Google-verificatiebestand blijft), rooktest, automatisch terugdraaien.
- Gestopt bij de databasecontrole: database `sb_playerhub_prod` bestaat nog niet. Op socialboost.nl is niets gewijzigd.
- Eigenaar: database `sb_playerhub_prod` aanmaken in Plesk met de bestaande staging-gebruiker. Daarna draait Claude de uitrol opnieuw.

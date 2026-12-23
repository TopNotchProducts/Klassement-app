# Voortgang

## Fase 0 — infrastructuur
- [x] `.claude/settings.json` staat op de juiste plek (gecontroleerd 2026-11-20)
- [x] Stap 1 logins: Supabase CLI 3.2.0 ingelogd; Vercel ingelogd als `topnotchproducts`
- [x] Stap 2 projectlimiet: org "Top-Notch Products" (`ksahscqmdemfnvcqakhh`); na aanmaak 2/2 actief
  (wac-gemert, klassement-dev). Er is geen ruimte meer voor een derde actief project in deze org.
- [x] Stap 3 `klassement-dev` aangemaakt en gelinkt door Bart. Ref `vwvwjtlxjgycvxrhmvgn`,
  eu-central-1, ACTIVE_HEALTHY
- [x] Stap 4 `supabase init` (config.toml, migrations/); `.env*` en `supabase/.temp` in .gitignore
  - [x] `.env.local`: URL, ANON_KEY en SERVICE_ROLE_KEY gevuld; `tests/supabase-verbinding.test.ts`
    draait en slaagt (2026-11-20)
- [x] Scaffold Next.js 16.4.6 (TS, Tailwind 4, ESLint, App Router, geen src/), Vitest 5.1.1, CI
  (.github/workflows/ci.yml)
  - `@types/node` ^24 (dat is nodig voor de peer-dep van Vitest 5; Node 24 lokaal)
  - `tests/supabase-verbinding.test.ts` wordt overgeslagen zonder env-vars (bijv. in CI)
- [x] build/lint/test groen (2026-11-20)
- [x] git init, eerste commit `b8f2acc`
- [x] Vercel-project `top-notch-products-projects/klassement` aangemaakt + gelinkt
  (`.vercel/` is ignored). `vercel link` voegde `VERCEL_OIDC_TOKEN` toe aan `.env.local`.
- [x] GitHub-repo `TopNotchProducts/Klassement-app`, remote `origin` toegevoegd
- [x] Push gelukt (2026-11-20). gh 2.105.0 staat in `/usr/local/bin` (er is geen Homebrew), en
  Bart is ingelogd met de scope `workflow`. CI is groen.
- [x] CI-actions naar checkout@v7 / setup-node@v7 (de Node 20-deprecatie-annotatie)
- [x] Vercel aan GitHub gekoppeld (`vercel git connect`). **Let op:** elke push naar `main` deployt
  nu automatisch naar Vercel-productie.
- [x] Vercel env-vars (dev-waarden) door Bart, voor Production + Preview. SERVICE_ROLE_KEY als
  Secret, de twee NEXT_PUBLIC_* als Config.
- [x] Permissietest `git push --force --dry-run`: eerste poging mislukt (sessie gestart in `~`).
  Herhaald 2026-11-20 vanuit de projectmap: Bart kreeg de vraag. Geslaagd.
- [x] Keys opgehaald door Bart.
- [x] `vitest.config.ts` → `.mts` (de Vite-waarschuwing over de CJS-config is weg)
- [x] `.env.example` (wordt meegecommit) + README, commit `1340e19`
- [x] Deploy van de lege app + de verbinding geverifieerd (2026-11-20): `/api/health` op
  `klassement-d4vrmpsce-…vercel.app` geeft `{"ok":true,"supabase":"bereikbaar"}`.
  - Vercel maakte deze eerste deploy automatisch **production** (de eerste deploy van een
    project wordt altijd production), ook zonder `--prod`. Bart is geïnformeerd.
  - Deployment protection staat aan. Controleren gaat met `npx vercel curl … --deployment <url>`.
- [x] Afsluiting: build/lint/test groen en gepusht. Bart koos (2026-11-20): pushen naar `main` mag tot
  Fase 5 (vastgelegd in CLAUDE.md, chokepoint 3, en in docs/beslissingen.md).

**Fase 0 afgerond.** Volgende: Fase 1 (stamdata, fasemodel, `organisatie_lid` + `is_lid()`, RLS).

## Fase 1 — stamdata, fasemodel, RLS, triggers
- [x] Migraties geschreven (2026-11-20), syntax gecontroleerd met libpg-query:
  - `20261120120000_schema_stamdata_fasemodel.sql`: alle tabellen, samengestelde FK's
    (x_id, organisatie_id), zodat er geen verwijzingen tussen organisaties mogelijk zijn
  - `20261120120100_is_lid_en_rls.sql`: is_lid(), is_platform_beheerder(), RLS + policies
  - `20261120120200_triggers_score_audit.sql`: score, strafschoppen, bevestigen,
    scheidsrechtergrenzen, audit
- [x] Akkoord van Bart op de RLS en is_lid() (2026-11-20), inclusief de 3 afwijkingen
- [x] `on delete restrict` → `no action` (restrict brak het cascade-verwijderen van een organisatie)
- [x] `supabase db push` door Bart (2026-11-20): `npx supabase db push --remote=vwvwjtlxjgycvxrhmvgn`.
  Er werd geen wachtwoord gevraagd in zijn terminal. Met alleen `--remote` vindt CLI 3.2 de link niet;
  vanuit Claude Code bleef het commando hangen.
- [x] `@supabase/supabase-js` geïnstalleerd; `tests/helpers/supabase.ts`, `tests/isolatie.test.ts`
  (alle tenant-tabellen × rollen), `tests/triggers.test.ts` geschreven; tsc + lint schoon
- [x] Tests groen: 4 bestanden, 183 tests (2026-11-20). Na afloop geen `test-`-organisaties of
  testgebruikers over in klassement-dev.
- [x] CLAUDE.md + beslissingen.md bijgewerkt (wedstrijd_token, platform_beheerder,
  startdatum/einddatum, samengestelde FK's)
- [x] Afsluiting: build → lint → test → commit → push

**Fase 1 afgerond.** Volgende: Fase 2 (beheer: organisatie, seizoenswizard, locaties/velden/
speelmomenten, teams, spelers, CSV-import, huisstijl).

## Fase 2 — beheer
- [x] Auth: `@supabase/ssr`, `lib/supabase/{client,server,admin}.ts`, `proxy.ts` (getClaims),
  `/login` (magic link, geen self-signup), `/auth/callback` (PKCE), `/uitloggen`
- [x] Typed DB-client: `lib/supabase/database.types.ts` (`npm run types` na elke migratie)
- [x] `/platform`: organisatie aanmaken (slug-check, gereserveerde slugs) + beheerder toevoegen
- [x] `/[org]/beheer`: layout met huisstijlkleuren, tabs, overzicht met stappenlijst
- [x] Locaties en velden, Teams (bulk toevoegen), Seizoenen (wizard + detail + indelen),
  speelmomenten, Spelers (selectie per seizoen, overschrijven), CSV-import (controleren →
  importeren), Leden (rollen), Huisstijl (naam, kleuren, logo-upload)
- [x] Migraties `20261120150000_seizoenswizard.sql` (maak_seizoen, deel_klassen_in; security
  invoker, geen policy-wijziging) en `20261120150100_storage_logo.sql` (publieke bucket `logo`,
  upload alleen server-side met de service role)
- [x] Unit-tests csv/slug; `tests/seizoenswizard.test.ts` geschreven
- [x] Bart: db push (3 migraties, incl. `20261120160000_maak_seizoen_optionele_datums.sql`: datums
  optioneel; zonder default vond PostgREST de functie niet)
- [x] Bart: Supabase Auth → URL Configuration (localhost:3000 + *.vercel.app)
- [x] Bart is platformbeheerder in klassement-dev (`scripts/maak-platformbeheerder.mts`)
- [x] `/auth/confirm` (verifyOtp met token_hash), nodig voor Resend-template en voor de e2e-login
- [x] build/lint/test groen (7 bestanden, 195 tests)
- [x] E2E-doorloop via de UI (Playwright, scratchpad-script): platform maakt org + beheerder;
  beheerder zet locatie/velden, 6 teams, seizoen met 2 klassen + beker, indeling 3/3,
  speelmoment, spelers + CSV-import, huisstijl op. DB-controle klopt; daarna opgeruimd.
  Geen horizontaal scrollen op 360 px. Screenshots: `docs/screenshots/fase-2/`
- [ ] Klaar-criterium "zonder hulp": geautomatiseerd aangetoond; **Bart (en bij voorkeur
  iemand van het bestuur) loopt het zelf door** ← HIER

## Fase 3 — programma, ranglijsten, toernooien
- Fase 2 handmatige doorloop door Bart/bestuur: Bart koos om door te gaan naar Fase 3 (2026-11-20);
  blijft open als controle.
- [x] **WAC-fixture** (2026-12-02): `tests/fixtures/wac-beker-2026-27.csv` (50 bevestigde
  groepswedstrijden) en `wac-bekerstand-2026-27.csv` (35 teams). `tests/wac-regressie.test.ts`:
  **ranglijst regel voor regel gelijk aan v_bekerstand**, controlegeval en doorstroming 16/16/3 groen.
  (Nog toe te voegen: dezelfde check via de echte handmatige fase in de database, na de UI.)
- [x] `lib/regelset.ts` (zod; loting in regelset.loting, geen aparte tabel) en `lib/ranglijst.ts`
  (totaal/gemiddelde, tiebreakers incl. onderling-mini-stand, kaartpunten groen 1/geel 1/rood 3,
  correcties, waarschuwingen). WAC-controlegeval als unit-test groen.
- [x] `lib/roundrobin.ts` (cirkelmethode, heen/terug, planning over speelmomenten: 1× per avond,
  rondevolgorde) en `lib/knockout.ts` (seeding, byes, winnaar_naar). 20 tests groen.
- [x] Migraties geschreven: `20261121100000_wedstrijd_status_concept.sql`,
  `20261121100100_knockout_doorstroming.sql` (winnaar door, bevestigen vereist winnaar, gespeelde
  vervolgwedstrijd beschermd); `tests/knockout-db.test.ts`
- [x] Bart: db push van deze 2 migraties
- [x] klassement-dev was gepauzeerd (gratis project, inactiviteit); Bart herstelde het en pushte
  de migraties opnieuw (2026-12-03). `tests/knockout-db.test.ts` groen; volledige suite 237 groen.
- [ ] `npm run types` hangt na het herstel aan Supabase-kant (CLI 3.2 én 3.5) → later opnieuw;
  de types missen tot dan alleen `concept` in `wedstrijd_status`.
  (`npm run types` schrijft nu via een .tmp-bestand, zodat een mislukte run het typesbestand niet leegt.)
- [x] Logica + databaselaag: `lib/sjabloon.ts` (4 sjablonen → structuur), `lib/doorstroming.ts`,
  `lib/wedstrijdcsv.ts` (import + waarschuwingen), `lib/stand.ts` (stand uit de database),
  `lib/programma.ts` (maakToernooi, genereerProgramma, zetBoom, voerDoorstromingUit).
  `tests/toernooi.test.ts` + `tests/programma-db.test.ts`: **WAC end-to-end via een echte handmatige
  fase in de database = v_bekerstand, doorstroming 1–16/17–32 naar twee bekers** groen.
- [x] UI (2026-12-03): toernooipagina met sjabloonkeuze (`/beheer/onderdelen/[id]`), fasepagina's
  (`/beheer/fasen/[id]`: programma/schema, stand, teams, regels, import). Genereren → concept → schuiven →
  publiceren; handmatige invoer + CSV-import met waarschuwingen; stand met tiebreaker-uitleg en loting;
  doorstroming bevestigen → knockouts; boom bewerkbaar (teams, datum, veld) en zelf seeden.
- [x] E2E via de UI (Playwright, testorganisatie, opgeruimd): competitie 2 klassen genereren/schuiven/
  publiceren; Beker volgens sjabloon 4 met WAC-regels, import van de fixture, stand = v_bekerstand,
  doorstroming → Grote/Kleine beker; Supercup met byes en boom bewerken. Geen overloop op 360 px.
  Screenshots: `docs/screenshots/fase-3/`.
- [x] UX-feedback Bart (2026-12-03) verwerkt: vast toevoegen/wijzigen-patroon (`Toevoegen`,
  `Bewerkbaar`) in alle beheerschermen; programma compact per datum → per veld → tijden; eigen
  bewerkpagina per wedstrijd (`/fasen/[id]/wedstrijd/[id]`); stand G, P eerst; doorstroming als
  samenvatting; knockout als lijst per ronde op mobiel, boom op desktop; knockoutrondes inplannen
  (halve finale + finale op één avond); loting voor de handmatige fase (`lib/loting.ts`, scope in
  CLAUDE.md bijgewerkt); sjabloon "Eén wedstrijd" (supercup); "Alle teams doen mee". 260 tests groen,
  e2e opnieuw, screenshots vervangen.
- [x] UX-feedback Bart ronde 2 (2026-12-03) verwerkt:
  - competitie en toernooien in één lijst bij het seizoen; sjablonen Competitie (klassen, x keer,
    optioneel play-offs) / Poules → knockout / Losse wedstrijden → knockout / Alleen knockout
    (supercup = knockout met 2 teams; sjabloon "Eén wedstrijd" weer weg). Klassen beheer je op het
    tabblad Teams van de competitie; `/seizoenen/[id]/indelen` stuurt daarheen door.
  - loting met klassen (`lib/loting.ts`: willekeurig / niet eigen klasse / één uit elke andere klasse,
    met verslag waar het niet opgaat).
  - planning: alleen eerste speeldag + datums zonder wedstrijden (in `regelset.planning`); competitie
    slaat toernooiavonden over; vroeg/laat eerlijk verdeeld (`plan()` in `lib/roundrobin.ts`).
  - verplaatsen: tijdslot kiezen op de bewerkpagina of slepen op desktop; bezet = ruilen; nooit 2×
    per avond (`lib/verplaatsen.ts`, gedeeld door client en server).
  - programma: klasse onder de tijd (mobiel) of als kolom (desktop), teams op eigen regel;
    "+ toevoegen" overal onder de lijst; tiebreakernotitie per team weg uit de stand;
    knockout: alleen de winnaar vet, "Zestiende finale".
  - 265+ tests groen, e2e opnieuw (WAC-stand nog steeds gelijk), screenshots vervangen.
- [x] Ronde 3 (verplaatsen, 2026-12-04): "Ruilen met een andere speelronde" op de bewerkpagina (alleen
    toegestane ruilen; A–B ↔ A–C als B en C vrij zijn), "Avond verplaatsen" per speeldag (in één keer
    naar een ingestelde vrije datum of de eerste speelavond na de laatste ronde; uitgesteld → gepland).
    273 tests groen, e2e `scratchpad/e2e/avond.mjs`, screenshots 19–21. Bevinding: bij een zuivere
    round-robin met precies één vrij team per avond is ruilen tussen rondes nooit mogelijk.
- [x] Ronde 4 (2026-12-04): opzet met aantal klassen en play-offs ja/nee; loting "alleen uit eigen
    klasse"; speelschema per fase (wekelijks of gekozen speeldagen, competitie slaat toernooidagen
    over, supercup niet, conflicten getoond); loting plant meteen in, "Inplannen" met dezelfde
    paringen, publiceren pas met datums; slepen weg, verplaatsen in twee stappen (zelfde dag →
    andere datum), "Speeldag verplaatsen". e2e opnieuw (WAC-stand gelijk), screenshots 01–21 vervangen.
- [x] Ronde 5 (2026-12-04): ruilen met alle toegestane wedstrijden + schakelaars (deze teams, klasse,
    tijd, veld); knoppen/keuzes nooit verbergen maar uitschakelen met reden (regel in CLAUDE.md).
- [x] **Chokepoint 5: UX-akkoord van Bart op de toernooiconfiguratie** — akkoord gegeven op 2026-12-04
    (screenshots `docs/screenshots/fase-3/`, commit f60f842).
- [x] ~~STOP: demo aan externe organisatoren~~ — vervallen (2026-12-22): Bart bouwt eerst Fase 4 (incl. demo-organisatie).
- Open punten voor later:
  - [x] Knockout verplaatsen alleen tussen vorige en volgende ronde (2026-12-04).
  - [x] `npm run types` hing op een bevestigingsvraag van de Supabase CLI; opgelost met `--yes`, types opnieuw gegenereerd.
  - Barts eigen doorloop van Fase 2 staat nog open.
  - CLAUDE.md is ~355 regels (richtlijn ~300): eventueel functionele specificatie naar docs/ verplaatsen.

## Fase 3b — Huisstijl doorvoeren (2026-12-04)
- [x] Tokens uit `docs/huisstijl.md` in `app/globals.css` + Tailwind-theme; Inter + Barlow Semi Condensed via `next/font` (Geist weg).
- [x] `lib/clubkleur.ts` (luminantie, contrast, tekst wit/inkt, tint 12 %, te-licht-terugval) + `tests/clubkleur.test.ts` (testgevallen uit huisstijl.md).
- [x] Merk: `components/merk.tsx` (beeldmerk, woordmerk, via klassement, clubchip, Klassement-kop); `app/icon.svg`, `app/apple-icon.png`, `app/manifest.ts`, PWA-iconen in `public/icons/` (gemaakt uit `docs/huisstijl/app-icoon.svg`).
- [x] Beheer in Klassement-stijl: nachtblauwe kop met chip van de club, kalklijn-knoppen, oude merkkleur/zinc vervangen door tokens.
- [x] Start, inloggen en platform in Klassement-stijl; nieuwe organisatie krijgt standaard nachtblauw.
- [x] Publiek: `/[org]` (route group `(publiek)`) in clubkleur: kop met logo, tabs Programma/Stand, LIVE-pil, eigen-teamrij (tint + streep), "via klassement". Volledige publieke pagina's volgen in Fase 4.
- [x] Huisstijlpagina: clubkleur verplicht (kiezer of code), tweede kleur optioneel, voorbeeld + waarschuwing bij te lichte kleur.
- [x] Screenshots `docs/screenshots/fase-3b/` (rood, geel, wit, wit + groen; 360 en desktop), geen overloop. Script: `scratchpad/e2e/huisstijl.mjs`.
- [x] ~~UX-akkoord op model "clubkleur"~~ — vervangen (2026-12-22): Bart koos model 2 "volledig Klassement"; ombouw in Fase 4a.
- Bevinding voor Fase 4: conceptwedstrijden zijn via RLS publiek leesbaar (`using (true)`); de publieke pagina filtert ze nu weg. Een RLS-aanpassing is chokepoint 2 (diff tonen, akkoord vragen).


## Fase 4 — gestart 2026-12-22 (volgorde 4a → 4b → 4c)
- [x] 4a Ombouw huisstijl naar model 2 (2026-12-22): publieke kop nachtblauw (klein Klassement-merk, clublogo of
    initialen in nachtblauw-2, naam max. 2 regels, seizoen), tabs wit/70 % met kalklijn-streep 3 px; primaire knop
    nachtblauw met wit; `Pillen` (actief nachtblauw); favoriet = kalk-tint + nachtblauwe streep; beheerchip met logo/
    initialen; huisstijlpagina: naam, logo, optionele clubkleur (schakelaar), tweede kleur weg (wordt bij opslaan
    geleegd); `--club*`-tokens, `ClubKleuren`, `ClubVoet`, `ViaKlassement`, `clubVariabelen` weg; `lib/clubkleur.ts` +
    tests blijven. Nieuwe organisatie zonder kleur. Screenshots `docs/screenshots/fase-4a/` (16, geen overloop),
    script `scratchpad/e2e/fase4a.mjs`. Build/lint/287 tests groen.
- [x] **UX-akkoord van Bart op 4a** — gegeven op 2026-12-22 (correctie: kleurkiezer weg, uitgevoerd in 4b).
- [x] 4b (2026-12-22): correctie 4a: kleurkiezer weg, `beheer/huisstijl` → `beheer/clubgegevens` (naam + logo); clublogo-
    opruimen raakt alleen `logo-*` (teamlogo's in dezelfde map blijven). Demo: `scripts/seed-demo.ts` (tsx; weigert
    alles behalve klassement-dev; idempotent, `--opnieuw` bouwt opnieuw op; vaste willekeur). Gebruikt de echte
    generatoren uit lib/. Inhoud: "Zaalvoetbal Demostad" (`/demo`), 16 fictieve teams met gegenereerde logo's
    (PNG in `team.foto_url`), 128 spelers, Sporthal Het Middelpunt (2 velden, di 19:00–21:30), competitie 2 klassen
    heen en terug (112), beker 4 poules → knockout (24 + 7), 87 bevestigd, 1 uitgesteld, kaarten, nieuws, historie.
    Vandaag (22-12) 8 wedstrijden gepland (om de scheidsrechter te testen). Bart logt in als platformbeheerder.
    Controleshots `docs/screenshots/fase-4b/`.
- [x] 4c (2026-12-22), behalve de aanvoerder:
  - Publiek (`app/[org]/(publiek)/`, `lib/publiek.ts`, `components/publiek*.tsx`): overzicht, programma, uitslagen
    (filter per onderdeel), stand per klasse (pillen, tiebreakers in gewone taal), topscorers, toernooipagina
    (poules/ranglijst + knockoutboom met placeholders), teams, teampagina (logo, klasse en positie, programma,
    uitslagen, selectie zonder verborgen spelers), nieuws, historie. Nooit concept, nooit verborgen spelers (ook
    niet voor ingelogde leden). Live: verversen elke 30 s zolang er een wedstrijd bezig is.
  - Favoriet team: cookie `k_fav_<slug>` (server action op de teampagina), alleen markering in de stand (ook
    toernooiranglijst). Bezoeken per kalenderdag geteld in `proxy.ts` (`k_bezoek_<slug>`), popover bij het 3e
    bezoek, één keer (`k_vraag_<slug>`, gezet bij tonen). Regels in `lib/bezoek.ts` + `tests/bezoek.test.ts`.
  - Scheidsrechter: alleen ingelogd `/[org]/scheidsrechter` (vandaag / alle, RLS + triggers). De token-link
    `/s/<token>` is op verzoek van Bart weer verwijderd (2026-12-22); `wedstrijd_token` blijft ongebruikt staan.
    Invoerscherm: start, doelpunt (speler / eigen doelpunt / later invullen), kaarten, bevestigen (knockout
    gelijk → winnaar na strafschoppen), achteraf aanpassen. Beheer: kaart "Uitslag" op de wedstrijdpagina
    ("Uitslag invoeren"). Startpagina stuurt een scheidsrechter naar zijn overzicht.
  - Puntenaftrek (2026-12-22, op verzoek): kaart op de standpagina in het beheer (team, punten, reden;
    verwijderen). Publieke stand toont een sterretje. Demo heeft één voorbeeld; geen "uitgesteld" meer in de
    demo (uitstellen = verplaatsen of speeldag verplaatsen, zoals in Fase 3 afgesproken). e2e
    `scratchpad/e2e/puntaftrek.mjs` groen, screenshots 25–26.
  - e2e `scratchpad/e2e/fase4c.mjs` op de demo (daarna demo opnieuw opgebouwd): alle checks groen, o.a. stand
    direct bijgewerkt, winnaar na strafschoppen in de halve finale, favoriet over sessies heen, popover één
    keer, scheidsrechter niet in het beheer. Screenshots `docs/screenshots/fase-4c/` (25, geen overloop).
- [x] Ronde 2 UX 4c (2026-12-22, feedback Bart): geen teamlogo's (teams hebben geen logo, alleen de club; ook uit
    de demo), wedstrijd op één regel zoals in de WAC-app (tijd · thuis · score/vs · uit, afgekapt) per datum en
    veld; publieke stand toont de aftrek als getal (-3) i.p.v. *; popover in nachtblauw met kalklijn-accenten.
    RLS-voorstel herzien: aanvoerder gekoppeld aan zijn speler (team volgt uit de selectie, die al uniek is per
    seizoen), spelerslijst niet publiek (wel bewaard voor statistieken). e2e opnieuw groen, screenshots vervangen.
- [x] Ronde 3 (2026-12-23, feedback Bart):
  - Publiek: tijd (of LIVE/status) gecentreerd boven de wedstrijd, namen over de volle breedte tegen het midden,
    smallere middenkolom; teampagina: datum · tijd · klasse · veld boven de wedstrijd. Stand: G, P, +/-, W, GL, V,
    doelpunten. Favorietknop altijd nachtblauw met kalklijn-ster (vol = favoriet), zonder "(tik om weg te halen)".
    LIVE-pil gecentreerd. e2e: twee velden tegelijk live.
  - Scheidsrechter: scorebord nachtblauw met kalklijn-score en de "+ Doelpunt"-knoppen (kalklijn) erin; Start
    wedstrijd en Bevestigen nachtblauw; knockout + gelijk → knop "Strafschoppen" met uitleg; bevestigpaneel met de
    uitslag apart uitgelicht, winnaar kiezen in kalklijn, "Nee, terug" / "Ja, bevestigen". Overzicht: tabs Komend
    (eerstvolgende speeldag, knop voor latere) en Gespeeld (met "Nog invullen").
  - Reservelink `/s/<token>` terug (beheer: kaart "Reserve: link voor de scheidsrechter" met instructie).
  - Aanvoerder (akkoord chokepoint 2): migratie `20261223100000_aanvoerder_spelerslijst_concept.sql`
    (organisatie_lid.speler_id, is_aanvoerder_van, spelerslijst + trigger, wedstrijd_select zonder concept),
    isolatietests uitgebreid, Leden: speler koppelen, `/[org]/aanvoerder` (+ per wedstrijd schakelaars), scheidsrechter
    kiest eerst uit de spelerslijst. Types tijdelijk met de hand toegevoegd.
- [x] Ronde 4 (2026-12-23): namen links uitgelijnd; stand op mobiel volledig (vegen, # en team vast); scheidsrechter:
    vóór de start alleen "Start wedstrijd" (kalklijn, in het scorebord), doelpunt/kaart/bevestigen uitgeschakeld met
    reden; knockout gelijk → "Bevestigen" met subtekst "Door naar strafschoppen". Screenshots 04b, 25b erbij.
- [x] Ronde 5 (2026-12-23): scorebord per team een kolom (naam, cijfer, daaronder ⚽ Doelpunt in kalklijn en Kaart in
    nachtblauw-2 met kaarticoon), kaartknoppen weg uit de lijst eronder. Secundaire knop overal tonaal (nacht 10 %)
    i.p.v. omlijnd (`components/ui.tsx`, `docs/huisstijl.md`); "Opslaan" in formulieren primair.
- [x] Bart: db push van `20261223100000` (2026-12-23, `--remote=vwvwjtlxjgycvxrhmvgn`); `npm run types`; 310 tests groen.
- [x] Ronde 6 (2026-12-23): knoppen per functie: elke sectie één primaire knop (Uitslag invoeren, Link maken, Ruilen,
    Inplannen, Loting vastleggen); secundair = wit met nachtblauwe rand (nooit transparant); uitgeschakeld = grijs vlak
    zonder rand (`components/ui.tsx`, `docs/huisstijl.md`). Kalklijn-rand op licht kan niet (huisstijl, 1,3:1).
- [x] Demo: spelerslijst (6 spelers) bij de eerste wedstrijd van de eerstvolgende speeldag. e2e
    `scratchpad/e2e/aanvoerder.mjs` groen (screenshots 28–32), `fase4c.mjs` en `puntaftrek.mjs` groen.
- [x] Ronde 7 (2026-12-23, code klaar): migratie `20261223150000_spelerslijst_vast_bij_start.sql` (geen RLS-wijziging):
    lijst vast bij de start, events alleen voor spelers van de lijst, doelpunt zonder speler toegestaan. Scheidsrechter:
    alleen lijstspelers + "Onbekende speler". Leden in tabs (Bestuur/Scheidsrechters/Aanvoerders per team, meerdere
    aanvoerders). Aanvoerder: programma als op de teampagina (beide teams, datum · tijd · onderdeel · veld).
- [x] Bart: db push van `20261223150000` (2026-12-23). 312 tests groen; e2e `aanvoerder.mjs` (screenshots 28–34), `fase4c.mjs`, `puntaftrek.mjs` groen. Types ongewijzigd (alleen constraint en triggers).
- [ ] **UX-akkoord van Bart op 4c** (screenshots 360 px) ← WACHT OP BART. Daarna STOP: Bart test met de demo.
- Bekend: Next logt bij `/`, `/[org]/beheer` en `/[org]/scheidsrechter` "Date.now() while prerendering" vanuit
  supabase-js (sessie laden); de pagina's werken. Bestond al bij `/`.

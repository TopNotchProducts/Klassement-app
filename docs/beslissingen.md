# Beslissingen (decision log)

Kort: wat er besloten is, waarom, en wanneer. Het volledige plan staat in het Claude-project:
`claude/whitelabel-plan.md`.

| Datum | Beslissing | Waarom |
|---|---|---|
| 2026-11-19 | Een nieuwe repo, geen refactor van de WAC-app | Een schoon multi-tenant ontwerp. WAC stapt over op een vast moment. |
| 2026-11-19 | v1 alleen zaalvoetbal, met een sport-agnostisch model | De focus ligt op de eerste klanten. Een andere sport wordt later configuratie. |
| 2026-11-19 | Eén database met `organisatie_id` + RLS via een `organisatie_lid`-tabel (geen JWT-claim, geen project per klant) | Eenvoudiger, altijd actueel, meerdere organisaties per gebruiker, kosten gedeeld |
| 2026-11-19 | Twee vormen voor de beheerder (competitie/toernooi), onder de motorkap één fasemodel | Simpel voor de gebruiker, flexibel in de techniek |
| 2026-11-19 | Geen klasse-tegen-klasse lotingsgenerator; in plaats daarvan een handmatige fase met CSV-import | Een unieke WAC-constructie. Een handmatige fase dekt elke afwijkende opzet. |
| 2026-11-19 | Een totaalranglijst op gemiddelde per wedstrijd, doorstroming naar meerdere brackets en een bewerkbare boom zijn wél generiek | Nodig om WAC zonder WAC-code te kunnen draaien |
| 2026-11-19 | De score afgeleid van events (overgenomen uit WAC live scoring), met een handmatige uitzondering bij staking | Eén bron van waarheid. De beheerder bepaalt de uitslag bij een staking. |
| 2026-11-19 | Standaard tiebreakers: doelsaldo → onderling → doelpunten voor → loting | Gangbaar. De volgorde voor de WAC-competitie moet het bestuur nog bevestigen. |
| 2026-11-19 | Domein in het Nederlands | NL-markt, code uit WAC herbruikbaar |
| 2026-11-19 | Een korte CLAUDE.md (< ~300 regels), het waarom hier | De WAC-CLAUDE.md (846 regels) was te lang, zie playbook Part 3 |
| 2026-11-19 | Permissies in `.claude/settings.json`; force-push-varianten expliciet op ask | In WAC stond de config in de root (niet gelezen) en liet `git push *` ook force-push toe |
| 2026-11-20 | Merknaam **Klassement**, met de ondertitel "competitiebeheer voor clubs" | Een sportwoord dat in elke sport werkt. Spelers zien de naam wekelijks, wat mond-tot-mondreclame oplevert. Als merk is het beschrijvend, dus het krijgt een eigen logo. |
| 2026-11-20 | Geen Docker of lokale Supabase. Tot Fase 5 alleen het gehoste `klassement-dev` (eu-central-1); in Fase 5 een schoon `klassement-prod` erbij, en dev wordt staging. | Er zijn nog geen gebruikers, dus dat is eenvoudiger. Productie start zonder testdata. Echte data betekent: productie-regels. |
| 2026-11-20 | Mail: tot Fase 4 de standaard-SMTP van Supabase (alleen Bart); vanaf Fase 4 Resend met een eigen domein (free: 100 per dag, 3.000 per maand) | De standaard-SMTP mailt alleen naar teamleden, 2 per uur. Het domein kan daardoor tot Fase 4 wachten. |
| 2026-11-19 | Logins en tokens doet Bart zelf in de terminal, nooit via de chat | Beveiliging; Claude Code werkt met de bestaande CLI-sessies |
| 2026-11-20 | Tot Fase 5 mag een push naar `main` automatisch naar Vercel-productie deployen, zonder akkoord per push | Er zijn nog geen echte gebruikers en het is alleen dev-data, dus een akkoord per push zou alleen vertragen. Vanaf Fase 5 is een productiedeploy weer een chokepoint. |
| 2026-11-20 | Samengestelde FK's `(x_id, organisatie_id)` tussen tenant-tabellen | Een tweede slot naast RLS: een verwijzing naar een andere organisatie is onmogelijk, ook via de service role of een bug |
| 2026-11-20 | Het scheidsrechterstoken in een eigen tabel `wedstrijd_token` (alleen beheerder) | `wedstrijd` is publiek leesbaar; een kolom zou het token lekken |
| 2026-11-20 | De platformbeheerder in een eigen tabel; telt in `is_lid()` als lid van elke organisatie | Support en "alles inzien" zonder lidmaatschap per organisatie |
| 2026-11-20 | Conceptseizoenen voorlopig publiek leesbaar | Geen gevoelige data; het publiceren van het programma volgt in Fase 3 |
| 2026-11-20 | Een scheidsrechter wijzigt van een wedstrijd alleen de status (gepland/bezig/bevestigd); alleen de beheerder voert een handmatige uitslag in of verwijdert een uitslag | Kerngegevens blijven bij het bestuur; afgedwongen in triggers |
| 2026-12-04 | Huisstijl richting A "Ranglijst" (nachtblauw + kalklijn, Barlow Semi Condensed + Inter); de publieke app in clubkleur, het beheer in Klassement-stijl. Details in `docs/huisstijl.md` | Het werkt voor elke sport en botst niet met clubkleuren. Kalklijn is alleen een vlak of staat op donker, want op wit is het onleesbaar (1,3:1). |
| 2026-12-22 | **Platform, geen white label: huisstijl model 2 ("volledig Klassement").** De club is herkenbaar aan logo en naam in de nachtblauwe kop; geen clubkleur in de UI; maar één (optionele) clubkleur in de data | Elke mix van club- en Klassement-kleuren oogde onrustig (canvas, tekenvlak "Keuze"). Een sterker merk, minder werk. Later clubkleur toevoegen is makkelijk, eraf halen geeft weerstand bij clubs. |
| 2026-12-22 | Mogelijke latere uitbreiding: de actieve klasse-/subtab-pil in clubkleur (gevuld, tekstkleur berekend). Alleen als clubs erom vragen | Clubkleur werkt alleen als vlak; als tekst of streep op nachtblauw/wit faalt hij bij ongeveer de helft van de kleuren |
| 2026-12-22 | **Favoriet team** zonder account: een cookie, gezet via een knop op de teampagina, plus een popover bij het 3e bezoek (per dag geteld, één keer). In v1 alleen markering in de stand | De meeste bezoekers willen "hoe staan wij en wanneer spelen we". Wat het doet met kop en filters besluit Bart na het testen met de demo-organisatie. |
| 2026-12-22 | Eerst Fase 4 (inclusief demo-organisatie), dan pas de demo aan externe organisatoren | Eerst zelf goed kunnen testen hoe het product ervoor staat |
| 2026-12-22 | De clubkleurkiezer verdwijnt uit het beheer (correctie op 4a, uitgevoerd in 4b). Initialen zonder logo blijven in nachtblauw-2 | Een kleur vragen die nergens zichtbaar wordt, levert vragen en verwarring op. De kolom blijft staan; de kiezer komt terug als de clubkleur-pil er ooit komt. |
| 2026-12-22 | De scheidsrechter voert een uitslag alleen ingelogd in; de token-link zonder login vervalt | Wie een link heeft, kan anders de uitslag invullen; met een login weet het bestuur wie wat invoert. Gevolg: andere scheidsrechters dan Bart kunnen pas na de mailinstelling (Resend) inloggen. |
| 2026-12-22 | Een aanvoerder hoort per seizoen bij één team | Teams en aanvoerders wisselen per seizoen |
| 2026-12-22 | Teams hebben geen logo, alleen de club. In lijsten en standen alleen de teamnaam; een wedstrijd op één regel (thuis · score · uit), zoals in de WAC-app | Clubs hebben geen logo's per team; één regel per wedstrijd is compacter en vertrouwd |
| 2026-12-22 | De aanvoerder is gekoppeld aan zijn speler; het team volgt uit de selectie van het seizoen (een speler zit per seizoen in één team) | Geen aparte regel voor aanvoerders nodig: de bestaande unieke selectie (seizoen, speler) borgt het al |
| 2026-12-22 | Spelerslijst per wedstrijd niet publiek, wel bewaard (later voor statistieken) | Privacy; de data is er voor later gebruik |
| 2026-12-23 | De scheidsrechterslink zonder login komt terug, als **reserve** naast inloggen, met in het beheer de instructie hem alleen privé naar de scheidsrechter te sturen (en vervangen = oude link vervalt) | Achtervang als een scheidsrechter niet kan inloggen (bijv. zolang de mail via Resend nog niet loopt) |
| 2026-12-23 | Scheidsrechter: standaard alleen de eerstvolgende speeldag, latere speeldagen via een knop, gespeelde wedstrijden in een eigen tab. Knockout en gelijk: de knop heet "Strafschoppen" in plaats van "Bevestigen" | Een korte lijst op de avond zelf; strafschoppen horen bij de wedstrijd, niet bij een verrassing na het bevestigen |
| 2026-12-23 | Akkoord op de RLS voor aanvoerder, spelerslijst en conceptwedstrijden (alleen beheerder) — migratie `20261223100000` | Chokepoint 2, akkoord Bart |
| 2026-12-23 | Spelerslijst ligt vast bij de start (daarna alleen de beheerder); de scheidsrechter kiest alleen spelers van de lijst; wie er niet op staat, telt als "onbekende speler" (doelpunt zonder speler: telt voor de uitslag, niet voor de topscorers, blokkeert het bevestigen niet) | Feedback Bart: de lijst is de afspraak; de wedstrijd mag er nooit op vastlopen |
| 2026-12-23 | Leden in tabs: Bestuur, Scheidsrechters, Aanvoerders (per team, met spelernaam en e-mail; meer aanvoerders per team). De platformbeheerder staat er niet bij | Overzichtelijker; vervanger bij ziekte of vakantie |

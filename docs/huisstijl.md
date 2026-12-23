# Huisstijl Klassement

Vastgesteld op 2026-12-22: **model 2, "volledig Klassement"** (zie het ontwerpcanvas
"Klassement huisstijl", tekenvlak "Keuze", rij 2). Logo-bestanden staan in `docs/huisstijl/`.

## Principe
- **Klassement is een platform, geen white label.** De hele app, publiek en beheer, staat in
  de Klassement-huisstijl.
- **De club is herkenbaar aan logo en naam**, groot in de kop. Het clublogo brengt de
  clubkleuren vanzelf in beeld.
- **Geen clubkleur in de UI** (v1), en ook **geen kleurkiezer in het beheer**: een keuze die
  niets doet, verwart het bestuur. De kolom `kleur_primair` blijft in de database staan.
  Mogelijke latere uitbreiding: de actieve klasse-/subtab-pil gevuld in de clubkleur, met de
  tekstkleur berekend (`lib/clubkleur.ts` blijft daarvoor bestaan). **Niet bouwen zonder
  besluit van Bart.**
- Geen sportspecifieke iconen (bal, schoen) in het merk. Het merk is de ranglijst.

## Logo
- Beeldmerk: drie aflopende afgeronde balken (een stand). De bovenste is uitgelicht.
- Woordmerk: `klassement`, in kleine letters, Barlow Semi Condensed 700.

| Bestand | Gebruik |
|---|---|
| `huisstijl/icoon-op-donker.svg` | Op nachtblauw (kop): bovenste balk kalklijn, de rest wit |
| `huisstijl/icoon.svg` | Op licht: alles nachtblauw (kalklijn is op wit onzichtbaar) |
| `huisstijl/app-icoon.svg` | Favicon, PWA-icoon, app-tegel |
| `huisstijl/via-klassement.svg` | Niet meer nodig in de publieke app (het logo staat in de kop) |

## Kleuren

| Token | Hex | Rol | Contrast |
|---|---|---|---|
| `--k-nacht` | `#0F1B2D` | Kop, koppen, primaire knop op licht, focusrand op wit | 17,3:1 op wit |
| `--k-kalk` | `#C6F24E` | **Alleen als vlak of op donker:** actieve tab-streep in de kop, LIVE, knop op donker (met nachtblauwe tekst), uitgelichte waarde in grafieken | 13,3:1 met nachtblauw |
| `--k-kalk-tint` | `#E7F9B8` | Markeerstift op wit (favoriet team), met nachtblauwe tekst | 15,3:1 |
| `--k-kalk-donker` | `#4F7A00` | Accenttekst en links op wit | 5,1:1 op wit |
| `--k-inkt` | `#16181D` | Lopende tekst | — |
| `--k-leisteen` | `#4A505C` | Tweede tekst, labels | 8,1:1 op wit |
| `--k-zaal` | `#F4F6F8` | Pagina-achtergrond | — |
| `--k-lijn` | `#E3E6EB` | Randen, scheidingslijnen | — |
| `--k-nacht-2` | `#1E2C44` | Vlakken op nachtblauw (LIVE-pil, chips) | — |

**Nooit:** kalklijn als tekst-, rand- of focuskleur op een lichte achtergrond (1,3:1).

## Typografie
- **Koppen en cijfers:** Barlow Semi Condensed 600/700.
- **Tekst en UI:** Inter 400/500/600/700.
- **Standen, scores en tabellen:** altijd `font-variant-numeric: tabular-nums`.

## Publieke kop (alle pagina's)
- **Achtergrond:** nachtblauw.
- **Regel 1:** `icoon-op-donker` met het woordmerk `klassement`, klein (ongeveer 16 px).
- **Regel 2:** clublogo (40 px, vierkant of rond, met wit of transparant vlak) + clubnaam
  (Inter 700, 16 px; maximaal 2 regels, daarna afkappen) + seizoen eronder (12 px, 75 %).
  Zonder logo: initialen in een afgerond vlak in nachtblauw-2.
- **Tabs:** wit, inactief op 70 % dekking. Actief: vet, met een streep van 3 px in kalklijn.
- **Het beheer** gebruikt dezelfde nachtblauwe kop, met "beheer" achter het woordmerk en een
  chip met de actieve organisatie.

## Onder de kop
- **Primaire knop op licht:** nachtblauw met witte tekst. Op donker: kalklijn met nachtblauwe
  tekst. Hoogte ≥ 44 px, radius 10 px.
- **Primair en secundair per functie:** elke sectie (kaart) heeft één primaire knop voor de hoofdactie; secundair alleen voor een bijactie ernaast (filter, navigatie, "Nee, terug").
- **Secundaire knop:** wit vlak, rand van 1,5 px in nachtblauw, nachtblauwe tekst (op donker: `--k-nacht-2`-vlak met wit). Nooit transparant. "Opslaan" in een formulier is altijd primair.
- **Uitgeschakeld:** grijs vlak (`--k-lijn`) met leisteen-tekst, zonder rand; zo verschilt het duidelijk van een secundaire knop.
- **Klasse- en filterpillen:** de actieve pil nachtblauw met witte tekst, inactieve met een rand
  in `--k-lijn` en tekst in leisteen.
- **LIVE-pil:** `--k-nacht-2`-vlak, kalklijn-stip en -tekst.
- **Favoriet team** (zie CLAUDE.md, Publiek): de rij in de stand en de eigen wedstrijden in
  `--k-kalk-tint`, met een streep van 3 px links in nachtblauw. Zonder favoriet geen
  markering.
- **Radius:** 10 px voor knoppen en invoervelden, 12–16 px voor kaarten, pil = 999 px.

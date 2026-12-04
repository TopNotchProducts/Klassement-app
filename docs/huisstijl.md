# Huisstijl Klassement

Bron: ontwerpcanvas "Klassement huisstijl" (richting A, Ranglijst), vastgesteld op 2026-12-04.
Logo-bestanden staan in `docs/huisstijl/`.

## Principe
- **De publieke app is van de club.** De clubkleur zet de toon. Klassement zit in de details:
  de LIVE-pil, de standcijfers en "via klassement" onderaan.
- **Het beheer, de website en het platformbeheer zijn van Klassement:** nachtblauw met
  kalklijn, en een chip die laat zien welke club je beheert.
- Geen sportspecifieke iconen (bal, schoen) in het merk. Het merk is de ranglijst.

## Logo
- Beeldmerk: drie aflopende afgeronde balken (een stand). De bovenste is uitgelicht.
- Woordmerk: `klassement`, in kleine letters, Barlow Semi Condensed 700.

| Bestand | Gebruik |
|---|---|
| `huisstijl/icoon-op-donker.svg` | Op nachtblauw: bovenste balk kalklijn, de rest wit |
| `huisstijl/icoon.svg` | Op licht: alles nachtblauw (kalklijn is op wit onzichtbaar) |
| `huisstijl/app-icoon.svg` | Favicon, PWA-icoon, app-tegel (nachtblauwe tegel) |
| `huisstijl/via-klassement.svg` | Kleine "via klassement" onderaan de publieke app (leisteen) |

## Kleuren

| Token | Hex | Rol | Contrast |
|---|---|---|---|
| `--k-nacht` | `#0F1B2D` | Basis, koppen, beheer-achtergrond, focusrand op wit | 17,3:1 op wit |
| `--k-kalk` | `#C6F24E` | **Alleen vlak of op donker:** knop met nachtblauwe tekst, actieve tab op nachtblauw, LIVE, uitgelichte waarde in grafieken | 13,3:1 met nachtblauw |
| `--k-kalk-tint` | `#E7F9B8` | Markeerstift op wit, met nachtblauwe tekst | 15,3:1 |
| `--k-kalk-donker` | `#4F7A00` | Accenttekst en links op wit | 5,1:1 op wit |
| `--k-inkt` | `#16181D` | Lopende tekst | — |
| `--k-leisteen` | `#4A505C` | Tweede tekst, labels | 8,1:1 op wit |
| `--k-zaal` | `#F4F6F8` | Pagina-achtergrond | — |
| `--k-lijn` | `#E3E6EB` | Randen, scheidingslijnen | — |
| `--k-nacht-2` | `#1E2C44` | Vlakken op nachtblauw (LIVE-pil, gedempte balken) | — |

**Nooit:**
- kalklijn als tekstkleur op een lichte achtergrond;
- kalklijn als focusrand of rand op wit (1,3:1).

## Typografie
- **Koppen en cijfers:** Barlow Semi Condensed 600/700.
- **Tekst en UI:** Inter 400/500/600/700.
- **Standen, scores en tabellen:** altijd `font-variant-numeric: tabular-nums`.
- Laden via `next/font/google`. Verifieer de exportnamen in de actuele Next.js-docs (namen met
  spaties krijgen underscores, bijvoorbeeld `Barlow_Semi_Condensed`; een niet-variabel font
  heeft een expliciete `weight` nodig). Dit vervangt Geist.

## Clubkleur (white label)
Een organisatie heeft `kleur_primair` (verplicht in de UI, standaard `--k-nacht`) en optioneel
`kleur_secundair`.

| Element | Kleur |
|---|---|
| Kop van de publieke app, hoofdknop, actieve tab | `kleur_primair` |
| Tekst en iconen op de clubkleur | **Automatisch** wit of `--k-inkt`, wat het hoogste contrast geeft (WCAG-luminantie). Oranje en geel krijgen dus inkt. |
| Eigen-teamrij in de stand | Tint: clubkleur voor 12 % over wit, met tekst in inkt, plus een streep van 3 px links in de clubkleur (ook herkenbaar voor kleurenblinden) |
| Zeer lichte clubkleur (relatieve luminantie > 0,85, bijvoorbeeld wit of lichtgeel) | Kop en knoppen nemen `kleur_secundair`, en zonder secundaire kleur `--k-nacht`. De lichte kleur alleen als tint. |
| LIVE-pil | Altijd Klassement: `--k-nacht-2`-vlak, kalklijn-stip en -tekst |
| Onderaan | `via-klassement.svg` + "via klassement" in leisteen, 12 px |

- De berekening (contrast, tint, licht/donker) staat in één functie in `lib/`, met unit tests.
- **Testgevallen:** `#C8102E` → wit, `#FFD100` → inkt, `#F26B1D` → inkt, `#0B7A3B` → wit,
  `#FFFFFF` → fallback naar secundair of nachtblauw.

## Componenten (minimaal)
- **Knop primair:** in het beheer kalklijn met nachtblauwe tekst; publiek in de clubkleur
  met automatische tekstkleur. Hoogte ≥ 44 px, radius 10 px.
- **Knop secundair:** rand van 1,5 px in nachtblauw (of `--k-lijn` op donker), transparant.
- **Radius:** 10 px voor knoppen en invoervelden, 12–16 px voor kaarten, pil = 999 px.
- **Beheer-kop:** nachtblauw, `icoon-op-donker` + woordmerk + "beheer", met de chip van de
  actieve organisatie (clubkleur-bolletje + naam).

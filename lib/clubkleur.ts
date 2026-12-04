// Clubkleur (white label): welke kleur de kop en knoppen van de publieke app krijgen, welke
// tekstkleur daarop het best leesbaar is, en de tint voor de eigen-teamrij. Eén plek, zodat
// het overal hetzelfde berekend wordt (zie docs/huisstijl.md). Tekstkleur wordt nooit per club
// vastgelegd maar altijd berekend (WCAG-luminantie).

/** Klassement-kleuren die de berekening nodig heeft (dezelfde waarden als --k-* in globals.css). */
export const KLASSEMENT = {
  nacht: "#0F1B2D",
  inkt: "#16181D",
  wit: "#FFFFFF",
} as const;

const HEX = /^#([0-9a-f]{6})$/i;

/** "#c8102e" → "#C8102E"; null bij een ongeldige waarde. */
export function normaliseer(hex: string | null | undefined): string | null {
  const m = hex?.trim().match(HEX);
  return m ? `#${m[1].toUpperCase()}` : null;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Relatieve luminantie volgens WCAG 2.x (0 = zwart, 1 = wit). */
export function luminantie(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrastverhouding tussen twee kleuren (1 tot 21). */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminantie(a), luminantie(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Wit of inkt: wat het hoogste contrast geeft op deze achtergrond. */
export function tekstOp(achtergrond: string): string {
  return contrast(achtergrond, KLASSEMENT.wit) >= contrast(achtergrond, KLASSEMENT.inkt) ? KLASSEMENT.wit : KLASSEMENT.inkt;
}

/** `kleur` voor `aandeel` (0–1) over wit. */
export function mengMetWit(kleur: string, aandeel: number): string {
  const [r, g, b] = rgb(kleur).map((c) => Math.round(255 + (c - 255) * aandeel));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Boven deze luminantie is een kleur te licht voor een kop of knop (wit, lichtgeel). */
export const TE_LICHT = 0.85;

export interface ClubThema {
  /** Kop van de publieke app, hoofdknop, actieve tab. */
  kleur: string;
  /** Tekst en iconen op `kleur`. */
  tekst: string;
  /** Achtergrond van de eigen-teamrij (met tekst in inkt). */
  tint: string;
  /** Streep van 3 px links in de eigen-teamrij. */
  streep: string;
  /** De gekozen hoofdkleur was te licht; kop en knoppen gebruiken de tweede kleur of nachtblauw. */
  teLicht: boolean;
}

/**
 * Het thema van een club uit de hoofdkleur en de (optionele) tweede kleur. Een ontbrekende of
 * ongeldige hoofdkleur wordt nachtblauw. Bij een zeer lichte hoofdkleur nemen kop en knoppen de
 * tweede kleur (of nachtblauw), en blijft de lichte kleur alleen over als tint.
 */
export function clubThema(primair: string | null | undefined, secundair?: string | null): ClubThema {
  const hoofd = normaliseer(primair) ?? KLASSEMENT.nacht;
  const tweede = normaliseer(secundair);
  const teLicht = luminantie(hoofd) > TE_LICHT;
  const kleur = teLicht ? (tweede && luminantie(tweede) <= TE_LICHT ? tweede : KLASSEMENT.nacht) : hoofd;
  // Tint: de clubkleur voor 12 % over wit. Is de clubkleur zelf al heel licht, dan is die kleur de
  // tint; is hij (bijna) wit, dan de tint van de kleur die de kop krijgt.
  const tint = !teLicht ? mengMetWit(hoofd, 0.12) : luminantie(hoofd) < 0.95 ? hoofd : mengMetWit(kleur, 0.12);
  return { kleur, tekst: tekstOp(kleur), tint, streep: kleur, teLicht };
}

/** De CSS-variabelen voor een club (op een wrapper-element zetten). */
export function clubVariabelen(thema: ClubThema): Record<string, string> {
  return {
    "--club": thema.kleur,
    "--club-tekst": thema.tekst,
    "--club-tint": thema.tint,
    "--club-streep": thema.streep,
  };
}

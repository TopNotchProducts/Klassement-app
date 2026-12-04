// Loting voor een fase met losse wedstrijden (bijvoorbeeld een bekergroepsfase): elk team
// krijgt een aantal willekeurige tegenstanders, nooit twee keer dezelfde, eventueel met regels
// over klassen. Puur, zonder database.
import type { Paring } from "./roundrobin";

type Kans = () => number;

function schud<T>(lijst: T[], kans: Kans): T[] {
  const a = [...lijst];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(kans() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sleutel = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Wie tegen wie mag:
 * - `willekeurig`: iedereen;
 * - `eigen_klasse`: alleen tegen teams uit de eigen klasse;
 * - `andere_klasse`: niet tegen een team uit de eigen klasse;
 * - `elke_andere_klasse`: tegen één team uit elke andere klasse (perTeam = aantal klassen − 1).
 */
export const LOTING_MODI = ["willekeurig", "eigen_klasse", "andere_klasse", "elke_andere_klasse"] as const;
export type LotingModus = (typeof LOTING_MODI)[number];

export interface LotingOpties {
  kans?: Kans;
  /** Klasse per team (uit de competitie); nodig voor de modi met klassen. */
  klasse?: Map<string, string>;
  modus?: LotingModus;
}

/**
 * Loot wedstrijden zodat elk team `perTeam` wedstrijden speelt tegen verschillende tegenstanders.
 * Gaat in rondes: per ronde speelt elk team hooguit één keer (handig voor de planning: een ronde
 * past op één avond). Bij een oneven aantal teams heeft per ronde één team vrij; dat team krijgt
 * zo mogelijk in een extra ronde zijn wedstrijd alsnog. Als het totaal oneven is
 * (teams × perTeam), speelt één team er één minder. Thuis/uit wordt zo eerlijk mogelijk verdeeld.
 *
 * Bij `elke_andere_klasse` gaat het niet altijd precies op (klassen van ongelijke grootte): wie
 * dan nog een wedstrijd tekortkomt, krijgt een tegenstander uit een andere klasse die hij al had.
 * `lotingVerslag` zegt waar dat gebeurde.
 */
export function lootWedstrijden(teams: string[], perTeam: number, opties: Kans | LotingOpties = {}): Paring[] {
  const { kans = Math.random, klasse = new Map<string, string>(), modus = "willekeurig" } =
    typeof opties === "function" ? { kans: opties } : opties;
  const n = teams.length;
  if (n < 2 || perTeam < 1) return [];
  const doel = Math.floor((n * Math.min(perTeam, n - 1)) / 2);
  let beste: Paring[] = [];
  let besteScore = -Infinity;

  for (let poging = 0; poging < 200; poging++) {
    const gespeeld = new Map(teams.map((t) => [t, 0]));
    const thuis = new Map(teams.map((t) => [t, 0]));
    const tegenKlasse = new Map(teams.map((t) => [t, new Set<string>()]));
    const gehad = new Set<string>();
    const paringen: Paring[] = [];
    let soepel = 0;

    const mag = (a: string, b: string, strikt: boolean) => {
      if (gehad.has(sleutel(a, b))) return false;
      if (modus === "willekeurig") return true;
      const ka = klasse.get(a);
      const kb = klasse.get(b);
      if (modus === "eigen_klasse") return ka !== undefined && ka === kb;
      if (ka !== undefined && ka === kb) return false;
      if (modus === "elke_andere_klasse" && strikt) {
        return !tegenKlasse.get(a)!.has(kb ?? "") && !tegenKlasse.get(b)!.has(ka ?? "");
      }
      return true;
    };

    // Eerst strikt volgens de modus; daarna (alleen bij elke_andere_klasse) soepeler voor wie tekortkomt.
    for (const strikt of modus === "elke_andere_klasse" ? [true, false] : [true]) {
      for (let ronde = 1; ronde <= perTeam + 3; ronde++) {
        // Wie nog wedstrijden tekort komt; wie het meest tekort komt eerst (krijgt dus geen vrije ronde).
        const kandidaten = schud(
          teams.filter((t) => gespeeld.get(t)! < perTeam),
          kans,
        ).sort((a, b) => gespeeld.get(a)! - gespeeld.get(b)!);
        if (kandidaten.length < 2) break;

        // Een paar keer proberen een zo groot mogelijke koppeling te vinden.
        let besteRonde: [string, string][] = [];
        for (let p = 0; p < 30; p++) {
          const volgorde = p === 0 ? kandidaten : schud(kandidaten, kans).sort((a, b) => gespeeld.get(a)! - gespeeld.get(b)!);
          const vrij = new Set(volgorde);
          const ronde: [string, string][] = [];
          for (const a of volgorde) {
            if (!vrij.has(a)) continue;
            vrij.delete(a);
            const opties = schud([...vrij].filter((b) => mag(a, b, strikt)), kans);
            if (opties.length === 0) continue;
            const b = opties[0];
            vrij.delete(b);
            ronde.push([a, b]);
          }
          if (ronde.length > besteRonde.length) besteRonde = ronde;
          if (besteRonde.length === Math.floor(kandidaten.length / 2)) break;
        }
        if (besteRonde.length === 0) break;

        const rondeNr = Math.max(0, ...paringen.map((x) => x.ronde)) + 1;
        for (const [a, b] of besteRonde) {
          // Thuis is wie tot nu toe het minst thuis speelde (bij gelijkstand: willekeurig).
          const aThuis = thuis.get(a)! < thuis.get(b)! || (thuis.get(a) === thuis.get(b) && kans() < 0.5);
          const [t, u] = aThuis ? [a, b] : [b, a];
          paringen.push({ ronde: rondeNr, thuis: t, uit: u });
          thuis.set(t, thuis.get(t)! + 1);
          gespeeld.set(a, gespeeld.get(a)! + 1);
          gespeeld.set(b, gespeeld.get(b)! + 1);
          gehad.add(sleutel(a, b));
          tegenKlasse.get(a)!.add(klasse.get(b) ?? "");
          tegenKlasse.get(b)!.add(klasse.get(a) ?? "");
          if (!strikt) soepel++;
        }
      }
    }
    // Zoveel mogelijk wedstrijden; bij gelijk aantal zo weinig mogelijk afwijkingen.
    const score = paringen.length * 1000 - soepel;
    if (score > besteScore) {
      beste = paringen;
      besteScore = score;
    }
    if (paringen.length >= doel && soepel === 0) break;
  }
  return beste;
}

/** Waar de loting afwijkt van wat gevraagd is, in gewone taal (voor de beheerder). */
export function lotingVerslag(
  paringen: Paring[],
  teams: string[],
  perTeam: number,
  naam: (id: string) => string,
  klasse?: Map<string, string>,
  modus: LotingModus = "willekeurig",
): string[] {
  const tegen = new Map(teams.map((t) => [t, [] as string[]]));
  for (const p of paringen) {
    tegen.get(p.thuis)?.push(p.uit);
    tegen.get(p.uit)?.push(p.thuis);
  }
  const meldingen: string[] = [];
  const minder = teams.filter((t) => tegen.get(t)!.length < perTeam);
  if (minder.length) {
    meldingen.push(`${minder.map(naam).join(", ")} ${minder.length === 1 ? "speelt" : "spelen"} één wedstrijd minder (het aantal gaat niet precies op).`);
  }
  if (modus === "elke_andere_klasse" && klasse) {
    const dubbel = teams.filter((t) => {
      const ks = tegen.get(t)!.map((x) => klasse.get(x));
      return new Set(ks).size !== ks.length;
    });
    if (dubbel.length) {
      meldingen.push(
        `De klassen zijn niet even groot. Daardoor ${dubbel.length === 1 ? "speelt" : "spelen"} ${dubbel.map(naam).join(", ")} twee keer tegen dezelfde klasse.`,
      );
    }
  }
  return meldingen;
}

/** Eenvoudige voorspelbare toevalsgenerator (voor tests). */
export function vasteKans(zaad: number): Kans {
  let s = zaad >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

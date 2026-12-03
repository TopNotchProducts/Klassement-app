// Loting voor een fase met losse wedstrijden (bijvoorbeeld een bekergroepsfase): elk team
// krijgt een aantal willekeurige tegenstanders, nooit twee keer dezelfde. Puur, zonder database.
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
 * Loot wedstrijden zodat elk team `perTeam` wedstrijden speelt tegen verschillende tegenstanders.
 * Gaat in rondes: per ronde speelt elk team hooguit één keer (handig voor de planning: een ronde
 * past op één avond). Bij een oneven aantal teams heeft per ronde één team vrij; dat team krijgt
 * zo mogelijk in een extra ronde zijn wedstrijd alsnog. Als het totaal oneven is
 * (teams × perTeam), speelt één team er één minder. Thuis/uit wordt zo eerlijk mogelijk verdeeld.
 */
export function lootWedstrijden(teams: string[], perTeam: number, kans: Kans = Math.random): Paring[] {
  const n = teams.length;
  if (n < 2 || perTeam < 1) return [];
  const doel = Math.floor((n * Math.min(perTeam, n - 1)) / 2);
  let beste: Paring[] = [];

  for (let poging = 0; poging < 200 && beste.length < doel; poging++) {
    const gespeeld = new Map(teams.map((t) => [t, 0]));
    const thuis = new Map(teams.map((t) => [t, 0]));
    const gehad = new Set<string>();
    const paringen: Paring[] = [];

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
          const opties = schud([...vrij].filter((b) => !gehad.has(sleutel(a, b))), kans);
          if (opties.length === 0) continue;
          const b = opties[0];
          vrij.delete(b);
          ronde.push([a, b]);
        }
        if (ronde.length > besteRonde.length) besteRonde = ronde;
        if (besteRonde.length === Math.floor(kandidaten.length / 2)) break;
      }
      if (besteRonde.length === 0) break;

      for (const [a, b] of besteRonde) {
        // Thuis is wie tot nu toe het minst thuis speelde (bij gelijkstand: willekeurig).
        const aThuis = thuis.get(a)! < thuis.get(b)! || (thuis.get(a) === thuis.get(b) && kans() < 0.5);
        const [t, u] = aThuis ? [a, b] : [b, a];
        paringen.push({ ronde, thuis: t, uit: u });
        thuis.set(t, thuis.get(t)! + 1);
        gespeeld.set(a, gespeeld.get(a)! + 1);
        gespeeld.set(b, gespeeld.get(b)! + 1);
        gehad.add(sleutel(a, b));
      }
    }
    if (paringen.length > beste.length) beste = paringen;
  }
  return beste;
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

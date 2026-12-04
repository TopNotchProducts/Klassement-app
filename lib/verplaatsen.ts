// Een wedstrijd naar een ander tijdslot verplaatsen. Staat daar al een wedstrijd, dan ruilen
// de twee van plek. Niet toegestaan: een team dat daardoor twee keer op één avond speelt, of
// een plek waar al gespeeld is. Puur, zodat het beheer (slepen) en de server hetzelfde controleren.

export interface PlanWedstrijd {
  id: string;
  datum: string | null;
  starttijd: string | null; // "19:00" (of "19:00:00")
  veld_id: string | null;
  thuis_team_id: string | null;
  uit_team_id: string | null;
  status: string;
}

export interface Doel {
  datum: string;
  starttijd: string;
  veldId: string;
}

const VERPLAATSBAAR = ["concept", "gepland", "uitgesteld"];
const tijd = (t: string | null) => t?.slice(0, 5) ?? null;

export type Verplaatsing = { ok: true; ruilMet: PlanWedstrijd | null } | { ok: false; reden: string };

/**
 * Mag `w` naar `doel`? `alle` zijn alle wedstrijden van het seizoen (alle onderdelen), zodat ook
 * een bekerwedstrijd op dezelfde avond meetelt. `naam` geeft de teamnaam voor de uitleg.
 */
export function controleerVerplaatsing(
  w: PlanWedstrijd,
  doel: Doel,
  alle: PlanWedstrijd[],
  naam: (teamId: string) => string = (t) => t,
): Verplaatsing {
  if (!VERPLAATSBAAR.includes(w.status)) return { ok: false, reden: "Deze wedstrijd is al gespeeld en kan niet meer verplaatst worden." };
  if (w.datum === doel.datum && tijd(w.starttijd) === doel.starttijd && w.veld_id === doel.veldId) {
    return { ok: false, reden: "De wedstrijd staat daar al." };
  }
  const ruilMet =
    alle.find((x) => x.id !== w.id && x.datum === doel.datum && tijd(x.starttijd) === doel.starttijd && x.veld_id === doel.veldId) ?? null;
  if (ruilMet && !VERPLAATSBAAR.includes(ruilMet.status)) {
    return { ok: false, reden: "Op die plek is al gespeeld; daar kan niets naartoe." };
  }

  const teams = (x: PlanWedstrijd) => [x.thuis_team_id, x.uit_team_id].filter((t): t is string => !!t);
  const anderen = alle.filter((x) => x.id !== w.id && x.id !== ruilMet?.id);
  const dubbel = (wie: PlanWedstrijd, datum: string | null) => {
    if (!datum) return null;
    const bezet = new Set(anderen.filter((x) => x.datum === datum).flatMap(teams));
    return teams(wie).find((t) => bezet.has(t)) ?? null;
  };

  // Alleen bij een andere avond kan een team dubbel komen te staan.
  if (w.datum !== doel.datum) {
    const t = dubbel(w, doel.datum);
    if (t) return { ok: false, reden: `${naam(t)} speelt die avond al.` };
    if (ruilMet) {
      const u = dubbel(ruilMet, w.datum);
      if (u) return { ok: false, reden: `Ruilen kan niet: ${naam(u)} speelt op de oude avond al.` };
    }
  }
  return { ok: true, ruilMet };
}

/**
 * Wedstrijden op andere avonden waarmee `w` kan ruilen. Als bijna iedereen elke avond speelt,
 * zijn dat vooral wedstrijden van een van de twee teams waarvan de tegenstander op de avond van
 * `w` vrij is (A–B ruilt met A–C als B op de andere avond en C op de eerste avond vrij is).
 */
export function ruilOpties(w: PlanWedstrijd, alle: PlanWedstrijd[]): PlanWedstrijd[] {
  return alle
    .filter((x) => x.id !== w.id && x.datum && x.datum !== w.datum && x.starttijd && x.veld_id)
    .filter((x) => {
      const u = controleerVerplaatsing(w, { datum: x.datum!, starttijd: tijd(x.starttijd)!, veldId: x.veld_id! }, alle);
      return u.ok && u.ruilMet?.id === x.id;
    })
    .sort((a, b) => a.datum!.localeCompare(b.datum!) || tijd(a.starttijd)!.localeCompare(tijd(b.starttijd)!));
}

/**
 * Vrije avonden om een hele speelavond naartoe te verplaatsen: de ingestelde vrije datums (zonder
 * wedstrijden, vanaf `vanaf`) en de eerste speeldatum na de laatste wedstrijd van het seizoen.
 * `speeldatums` zijn de datums uit de speelmomenten, oplopend.
 */
export function vrijeAvonden(
  zonder: string[],
  speeldatums: string[],
  alle: PlanWedstrijd[],
  vanaf: string,
): { datum: string; soort: "vrij" | "na_laatste" }[] {
  const bezet = new Set(alle.map((x) => x.datum).filter((d): d is string => !!d));
  const laatste = [...bezet].sort().at(-1) ?? vanaf;
  const vrij = [...new Set(zonder)].filter((d) => d >= vanaf && !bezet.has(d)).sort();
  const na = speeldatums.find((d) => d > laatste && d >= vanaf && !bezet.has(d) && !vrij.includes(d));
  return [...vrij.map((datum) => ({ datum, soort: "vrij" as const })), ...(na ? [{ datum: na, soort: "na_laatste" as const }] : [])];
}

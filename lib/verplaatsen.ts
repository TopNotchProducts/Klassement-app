// Een wedstrijd naar een ander tijdslot verplaatsen. Staat daar al een wedstrijd, dan ruilen
// de twee van plek. Niet toegestaan: een team dat daardoor twee keer op één dag speelt, of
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
 * een bekerwedstrijd op dezelfde dag meetelt. `naam` geeft de teamnaam voor de uitleg.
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

  // Alleen bij een andere dag kan een team dubbel komen te staan.
  if (w.datum !== doel.datum) {
    const t = dubbel(w, doel.datum);
    if (t) return { ok: false, reden: `${naam(t)} speelt die dag al.` };
    if (ruilMet) {
      const u = dubbel(ruilMet, w.datum);
      if (u) return { ok: false, reden: `Ruilen kan niet: ${naam(u)} speelt op de oude dag al.` };
    }
  }
  return { ok: true, ruilMet };
}

/**
 * Wedstrijden op andere dagen waarmee `w` (A–B) kan ruilen zonder dat een team twee keer op een
 * dag speelt. A–B ↔ A–C mag als B op de andere dag en C op de dag van A–B vrij is; met een
 * wedstrijd van twee andere teams (X–Y) als X en Y vrij zijn op de dag van A–B en A en B op de
 * andere dag. Het beheer filtert daarna (zie `ruilFilter`).
 */
export function ruilOpties(w: PlanWedstrijd, alle: PlanWedstrijd[]): PlanWedstrijd[] {
  return alle
    // Niet met een wedstrijd waarvan de teams nog niet bekend zijn (een latere knockoutronde).
    .filter((x) => x.id !== w.id && x.datum && x.datum !== w.datum && x.starttijd && x.veld_id && x.thuis_team_id && x.uit_team_id)
    .filter((x) => {
      const u = controleerVerplaatsing(w, { datum: x.datum!, starttijd: tijd(x.starttijd)!, veldId: x.veld_id! }, alle);
      return u.ok && u.ruilMet?.id === x.id;
    })
    .sort((a, b) => a.datum!.localeCompare(b.datum!) || tijd(a.starttijd)!.localeCompare(tijd(b.starttijd)!));
}

export const RUIL_FILTERS = {
  teams: "Met een van deze teams",
  klasse: "Zelfde klasse",
  tijd: "Zelfde tijd",
  veld: "Zelfde veld",
} as const;
export type RuilFilter = keyof typeof RUIL_FILTERS;

/** Filtert ruilopties: alleen met een van de twee teams, in dezelfde klasse/poule, op dezelfde tijd of hetzelfde veld. */
export function ruilFilter<T extends PlanWedstrijd & { poule_id?: string | null }>(
  w: PlanWedstrijd & { poule_id?: string | null },
  opties: T[],
  aan: Set<RuilFilter>,
): T[] {
  const eigen = [w.thuis_team_id, w.uit_team_id].filter(Boolean);
  return opties.filter(
    (x) =>
      (!aan.has("teams") || eigen.some((t) => t === x.thuis_team_id || t === x.uit_team_id)) &&
      (!aan.has("klasse") || x.poule_id === w.poule_id) &&
      (!aan.has("tijd") || tijd(x.starttijd) === tijd(w.starttijd)) &&
      (!aan.has("veld") || x.veld_id === w.veld_id),
  );
}

/**
 * Vrije plekken op een andere dag: dagen waarop geen van beide teams speelt en er een tijdslot vrij
 * is, met het eerste vrije tijdslot. `slots` zijn alle tijdslots uit de speelmomenten in de periode;
 * `overslaan` zijn dagen die niet mogen (bij een competitie: de toernooidagen).
 */
export function vrijePlekken(w: PlanWedstrijd, alle: PlanWedstrijd[], slots: Doel[], overslaan: Set<string> = new Set()): Doel[] {
  const teams = [w.thuis_team_id, w.uit_team_id].filter(Boolean);
  const bezet = new Set(alle.filter((x) => x.id !== w.id).map((x) => `${x.datum}|${tijd(x.starttijd)}|${x.veld_id}`));
  const speelt = new Set(alle.filter((x) => x.id !== w.id && teams.some((t) => t === x.thuis_team_id || t === x.uit_team_id)).map((x) => x.datum));
  const perDag = new Map<string, Doel>();
  for (const s of slots) {
    if (s.datum === w.datum || overslaan.has(s.datum) || speelt.has(s.datum) || perDag.has(s.datum)) continue;
    if (!bezet.has(`${s.datum}|${s.starttijd}|${s.veldId}`)) perDag.set(s.datum, s);
  }
  return [...perDag.values()].sort((a, b) => a.datum.localeCompare(b.datum));
}

/**
 * Vrije dagen om een hele speeldag naartoe te verplaatsen: de ingestelde vrije datums (zonder
 * wedstrijden, vanaf `vanaf`) en de eerste speeldatum na de laatste wedstrijd van het seizoen.
 * `speeldatums` zijn de datums uit de speelmomenten, oplopend.
 */
export function vrijeDagen(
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

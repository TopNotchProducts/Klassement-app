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

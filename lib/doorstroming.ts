// Doorstroming: welke teams gaan volgens de doorstroomregels van een fase naar welke
// knockout (of poule), in seedvolgorde. Puur; de ranglijsten komen uit lib/ranglijst.
import type { Regel } from "./ranglijst";

export interface Groep {
  naam: string; // poulenaam, of "Totaal"
  regels: Regel[];
}

export interface DoorstroomRegel {
  id: string;
  van: number;
  tot: number;
  naar: string; // naam van de bracket of poule, voor de uitleg
}

export interface Doorstromer {
  teamId: string;
  naam: string;
  /** Bijv. "Poule A, nr. 1" of "nr. 17". */
  herkomst: string;
}

export interface DoorstroomUitkomst {
  regel: DoorstroomRegel;
  teams: Doorstromer[]; // index 0 = seed 1
  /** Moet eerst opgelost worden (een onbesliste stand). */
  blokkades: string[];
  /** Mag, maar de beheerder moet het weten. */
  waarschuwingen: string[];
}

/** Bij teams met dezelfde positie uit verschillende poules: de beste prestatie eerst. */
function beter(a: Regel, b: Regel): number {
  const per = (x: number, r: Regel) => (r.gespeeld === 0 ? 0 : x / r.gespeeld);
  return (
    per(b.punten, b) - per(a.punten, a) ||
    per(b.saldo, b) - per(a.saldo, a) ||
    per(b.voor, b) - per(a.voor, a)
  );
}

export function bepaalDoorstroming(groepen: Groep[], regels: DoorstroomRegel[]): DoorstroomUitkomst[] {
  const perPoule = groepen.length > 1;
  return regels.map((regel) => {
    const blokkades: string[] = [];
    const waarschuwingen: string[] = [];
    const kandidaten: { r: Regel; groep: number; positie: number }[] = [];
    groepen.forEach((g, gi) => {
      // De plaats in de lijst (niet `positie`, die is gedeeld bij een onbesliste stand).
      g.regels.forEach((r, i) => {
        const positie = i + 1;
        if (positie < regel.van || positie > regel.tot) return;
        if (r.onbeslist) {
          blokkades.push(
            `${r.naam}${perPoule ? ` (${g.naam})` : ""} staat gelijk met een ander team; leg eerst een loting vast.`,
          );
        }
        kandidaten.push({ r, groep: gi, positie });
      });
      if (g.regels.length < regel.tot) {
        // Te weinig teams voor deze regel: geen blokkade, wel melden.
        waarschuwingen.push(`${perPoule ? g.naam : "De ranglijst"} heeft maar ${g.regels.length} teams; ${regel.naar} gaat tot nr. ${regel.tot}.`);
      }
    });
    kandidaten.sort((a, b) => a.positie - b.positie || beter(a.r, b.r) || a.groep - b.groep);
    return {
      regel,
      teams: kandidaten.map(({ r, groep, positie }) => ({
        teamId: r.teamId,
        naam: r.naam,
        herkomst: perPoule ? `${groepen[groep].naam}, nr. ${positie}` : `nr. ${positie}`,
      })),
      blokkades: [...new Set(blokkades)],
      waarschuwingen,
    };
  });
}

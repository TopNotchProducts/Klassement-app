// Toernooisjablonen: wat de beheerder kiest → welke fasen, poules, brackets en
// doorstroomregels er komen. Puur; de server action zet het in de database.
import type { Regelset } from "./regelset";

export const SJABLONEN = {
  losse_wedstrijd: {
    titel: "Eén wedstrijd",
    uitleg: "Bijvoorbeeld een supercup: kampioen tegen bekerwinnaar. Telt niet mee in een ranglijst; de teams kies je zelf.",
  },
  knockout: {
    titel: "Alleen knockout",
    uitleg: "Eén afvalschema. Je kiest zelf welke teams meedoen en in welke volgorde (seeding).",
  },
  poules_knockout: {
    titel: "Poules → knockout",
    uitleg: "Eerst poules waarin iedereen tegen iedereen speelt, daarna gaan de besten door naar één afvalschema.",
  },
  poules_knockouts: {
    titel: "Poules → meerdere knockouts",
    uitleg: "Eerst poules; daarna bijvoorbeeld de nummers 1 en 2 naar de A-knockout en 3 en 4 naar de B-knockout.",
  },
  handmatig_knockouts: {
    titel: "Losse wedstrijden → ranglijst → knockouts",
    uitleg:
      "Je voert zelf de wedstrijden in (of importeert ze). Alle teams komen in één ranglijst; daarna gaan de posities door naar een of meer afvalschema's.",
  },
} as const;
export type Sjabloon = keyof typeof SJABLONEN;

export interface KnockoutKeuze {
  naam: string;
  /** Posities (per poule bij poules, in de totaalranglijst bij losse wedstrijden). */
  van: number;
  tot: number;
}

export interface SjabloonKeuze {
  sjabloon: Sjabloon;
  /** Aantal poules (sjablonen met poules). */
  poules: number;
  knockouts: KnockoutKeuze[];
}

export interface StructuurFase {
  type: "poule" | "handmatig" | "knockout";
  ranglijst: "per_poule" | "totaal";
  regelset: Partial<Regelset>;
  poules: string[];
  brackets: string[];
}

export interface Structuur {
  fasen: StructuurFase[];
  /** Eén losse wedstrijd (in de enige bracket) direct aanmaken, met de teams nog open. */
  losseWedstrijd?: boolean;
  /** Doorstroomregels: van fase (index) → bracket (index in de knockoutfase). */
  doorstroom: { vanFase: number; van: number; tot: number; naarFase: number; naarBracket: number }[];
}

const POULENAMEN = "ABCDEFGHIJKLMNOP";

export function bouwStructuur(keuze: SjabloonKeuze): { structuur?: Structuur; fout?: string } {
  const knockouts = keuze.knockouts.filter((k) => k.naam.trim() !== "").map((k) => ({ ...k, naam: k.naam.trim() }));
  if (keuze.sjabloon === "losse_wedstrijd") {
    return {
      structuur: {
        fasen: [{ type: "knockout", ranglijst: "per_poule", regelset: { bij_gelijk: "strafschoppen" }, poules: [], brackets: [knockouts[0]?.naam ?? "Wedstrijd"] }],
        doorstroom: [],
        losseWedstrijd: true,
      },
    };
  }
  const metPoules = keuze.sjabloon === "poules_knockout" || keuze.sjabloon === "poules_knockouts";

  if (knockouts.length === 0) return { fout: "Geef de knockout een naam." };
  if (new Set(knockouts.map((k) => k.naam.toLowerCase())).size !== knockouts.length) {
    return { fout: "Twee knockouts hebben dezelfde naam." };
  }
  if (keuze.sjabloon === "knockout" || keuze.sjabloon === "poules_knockout") {
    if (knockouts.length > 1) return { fout: "Bij dit sjabloon hoort één knockout. Kies “meerdere knockouts” voor meer." };
  }
  if (keuze.sjabloon === "poules_knockouts" && knockouts.length < 2) {
    return { fout: "Geef minstens twee knockouts op, bijvoorbeeld A en B." };
  }
  if (metPoules && (!Number.isInteger(keuze.poules) || keuze.poules < 1 || keuze.poules > POULENAMEN.length)) {
    return { fout: `Kies tussen 1 en ${POULENAMEN.length} poules.` };
  }

  const knockoutFase: StructuurFase = {
    type: "knockout",
    ranglijst: "per_poule",
    regelset: { bij_gelijk: "strafschoppen" },
    poules: [],
    brackets: knockouts.map((k) => k.naam),
  };
  if (keuze.sjabloon === "knockout") return { structuur: { fasen: [knockoutFase], doorstroom: [] } };

  // Posities: geheel, oplopend, zonder overlap.
  const gesorteerd = [...knockouts].sort((a, b) => a.van - b.van);
  for (const k of gesorteerd) {
    if (!Number.isInteger(k.van) || !Number.isInteger(k.tot) || k.van < 1 || k.tot < k.van) {
      return { fout: `Vul bij ${k.naam} geldige posities in (van ≤ tot).` };
    }
    if (k.tot - k.van + 1 < 2 && !metPoules) return { fout: `Bij ${k.naam} moeten minstens twee teams doorgaan.` };
  }
  for (let i = 1; i < gesorteerd.length; i++) {
    if (gesorteerd[i].van <= gesorteerd[i - 1].tot) {
      return { fout: `De posities van ${gesorteerd[i - 1].naam} en ${gesorteerd[i].naam} overlappen.` };
    }
  }
  if (metPoules && knockouts.some((k) => (k.tot - k.van + 1) * keuze.poules < 2)) {
    return { fout: "Er moeten minstens twee teams per knockout doorgaan." };
  }

  const eerste: StructuurFase = metPoules
    ? {
        type: "poule",
        ranglijst: "per_poule",
        regelset: {},
        poules: Array.from({ length: keuze.poules }, (_, i) => `Poule ${POULENAMEN[i]}`),
        brackets: [],
      }
    : {
        type: "handmatig",
        ranglijst: "totaal",
        // Bij losse wedstrijden speelt niet iedereen even vaak: rangschik op gemiddelde.
        regelset: { rangschikking: "gemiddelde" },
        poules: ["Alle teams"],
        brackets: [],
      };
  return {
    structuur: {
      fasen: [eerste, knockoutFase],
      doorstroom: knockouts.map((k, i) => ({ vanFase: 0, van: k.van, tot: k.tot, naarFase: 1, naarBracket: i })),
    },
  };
}

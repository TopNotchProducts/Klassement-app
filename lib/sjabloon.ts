// Sjablonen voor een onderdeel (competitie, beker, supercup …): wat de beheerder kiest → welke
// fasen, poules, brackets en doorstroomregels er komen. Puur; de server action zet het in de database.
import type { Regelset } from "./regelset";

export const SJABLONEN = {
  competitie: {
    titel: "Competitie",
    uitleg: "Iedereen speelt tegen iedereen in de eigen klasse, één of meer keer. Eventueel met play-offs na afloop.",
  },
  poules_knockouts: {
    titel: "Poules → knockout",
    uitleg: "Eerst poules; daarna gaan de besten door naar een afvalschema, of bijvoorbeeld 1–2 naar de A- en 3–4 naar de B-knockout.",
  },
  handmatig_knockouts: {
    titel: "Losse wedstrijden → ranglijst → knockout",
    uitleg:
      "De wedstrijden worden geloot of ingevoerd. Alle teams komen in één ranglijst; daarna gaan de plaatsen door naar een of meer afvalschema's.",
  },
  knockout: {
    titel: "Alleen knockout",
    uitleg: "Eén afvalschema; je kiest zelf de teams en de volgorde. Ook voor één wedstrijd zoals een supercup: kies dan twee teams.",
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
  /** Namen van de klassen/poules, of een aantal (dan 1e klasse, 2e klasse … of Poule A, B, …). */
  poules: string[] | number;
  /** Poulefase: hoe vaak speelt elk team tegen elk ander team. */
  keer?: number;
  knockouts: KnockoutKeuze[];
  /** Naam voor de knockout bij "Alleen knockout" als er geen naam is ingevuld. */
  standaardNaam?: string;
}

export interface StructuurFase {
  type: "poule" | "handmatig" | "knockout";
  ranglijst: "per_poule" | "totaal";
  regelset: Partial<Regelset>;
  poules: string[];
  brackets: string[];
}

export interface Structuur {
  /** competitie: de poules heten klassen en de stand is de competitiestand. */
  vorm: "competitie" | "toernooi";
  fasen: StructuurFase[];
  /** Doorstroomregels: van fase (index) → bracket (index in de knockoutfase). */
  doorstroom: { vanFase: number; van: number; tot: number; naarFase: number; naarBracket: number }[];
}

const POULENAMEN = "ABCDEFGHIJKLMNOP";

export function bouwStructuur(keuze: SjabloonKeuze): { structuur?: Structuur; fout?: string } {
  let knockouts = keuze.knockouts.filter((k) => k.naam.trim() !== "").map((k) => ({ ...k, naam: k.naam.trim() }));
  const metPoules = keuze.sjabloon === "competitie" || keuze.sjabloon === "poules_knockouts";
  const vorm = keuze.sjabloon === "competitie" ? "competitie" : "toernooi";

  if (keuze.sjabloon === "knockout") {
    knockouts = knockouts.slice(0, 1);
    if (knockouts.length === 0) knockouts = [{ naam: keuze.standaardNaam?.trim() || "Knockout", van: 1, tot: 2 }];
  }
  if (keuze.sjabloon !== "competitie" && knockouts.length === 0) {
    return { fout: "Vul minstens één knockout in: een naam en welke plaatsen erheen gaan." };
  }
  if (new Set(knockouts.map((k) => k.naam.toLowerCase())).size !== knockouts.length) {
    return { fout: "Twee knockouts hebben dezelfde naam." };
  }

  let poules: string[] = [];
  if (metPoules) {
    poules =
      typeof keuze.poules === "number"
        ? Number.isInteger(keuze.poules) && keuze.poules >= 1 && keuze.poules <= POULENAMEN.length
          ? Array.from({ length: keuze.poules }, (_, i) => (vorm === "competitie" ? `${i + 1}e klasse` : `Poule ${POULENAMEN[i]}`))
          : []
        : keuze.poules.map((p) => p.trim()).filter(Boolean);
    const soort = vorm === "competitie" ? "klasse" : "poule";
    if (poules.length === 0) {
      return { fout: typeof keuze.poules === "number" ? `Kies hoeveel ${soort}n (1 tot en met ${POULENAMEN.length}).` : `Vul minstens één ${soort} in.` };
    }
    if (poules.length > POULENAMEN.length) return { fout: `Hooguit ${POULENAMEN.length} ${soort}n.` };
    if (new Set(poules.map((p) => p.toLowerCase())).size !== poules.length) return { fout: `Twee ${soort}n hebben dezelfde naam.` };
  }

  const knockoutFase: StructuurFase = {
    type: "knockout",
    ranglijst: "per_poule",
    regelset: { bij_gelijk: "strafschoppen" },
    poules: [],
    brackets: knockouts.map((k) => k.naam),
  };
  if (keuze.sjabloon === "knockout") return { structuur: { vorm, fasen: [knockoutFase], doorstroom: [] } };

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
  if (metPoules && knockouts.some((k) => (k.tot - k.van + 1) * poules.length < 2)) {
    return { fout: "Er moeten minstens twee teams per knockout doorgaan." };
  }

  const keer = Number.isInteger(keuze.keer) && keuze.keer! >= 1 && keuze.keer! <= 4 ? keuze.keer! : 1;
  const eerste: StructuurFase = metPoules
    ? { type: "poule", ranglijst: "per_poule", regelset: keer > 1 ? { keer_tegen_elkaar: keer } : {}, poules, brackets: [] }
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
      vorm,
      fasen: knockouts.length ? [eerste, knockoutFase] : [eerste],
      doorstroom: knockouts.map((k, i) => ({ vanFase: 0, van: k.van, tot: k.tot, naarFase: 1, naarBracket: i })),
    },
  };
}

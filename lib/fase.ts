// Weergaveteksten voor fasen en wedstrijden (beheer en straks publiek).
import type { Database } from "./supabase/database.types";

type FaseType = Database["public"]["Enums"]["fase_type"];
type WedstrijdStatus = Database["public"]["Enums"]["wedstrijd_status"];

export const FASE_TEKST: Record<FaseType, string> = {
  poule: "Poules",
  handmatig: "Losse wedstrijden",
  knockout: "Knockout",
};

export const WEDSTRIJD_STATUS_TEKST: Record<WedstrijdStatus, string> = {
  concept: "Concept",
  gepland: "Gepland",
  bezig: "Bezig",
  bevestigd: "Gespeeld",
  afgelast: "Afgelast",
  uitgesteld: "Uitgesteld",
  gestaakt: "Gestaakt",
};

/** "zaterdag 31 januari" voor een YYYY-MM-DD-datum. */
export const datumTekst = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Amsterdam",
  });

/** "Zaterdag 31 januari": datumTekst met een hoofdletter, voor een kop of los. */
export const datumKop = (d: string) => {
  const t = datumTekst(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** De naam van een fase zoals de beheerder die ziet. */
export function faseNaam(onderdeel: { naam: string; vorm: string }, fase: { type: FaseType }, aantalFasen: number): string {
  if (aantalFasen === 1 || (onderdeel.vorm === "competitie" && fase.type === "poule")) return onderdeel.naam;
  return `${onderdeel.naam} · ${FASE_TEKST[fase.type]}`;
}

/** Morgen in Europe/Amsterdam (YYYY-MM-DD): eerder verplaatsen heeft geen zin. */
export function morgenIso(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

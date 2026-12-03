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

/** De naam van een fase zoals de beheerder die ziet. */
export function faseNaam(onderdeel: { naam: string; vorm: string }, fase: { type: FaseType }, aantalFasen: number): string {
  if (onderdeel.vorm === "competitie" || aantalFasen === 1) return onderdeel.naam;
  return `${onderdeel.naam} · ${FASE_TEKST[fase.type]}`;
}

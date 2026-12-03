// Handmatige fase: wedstrijden importeren (CSV) en controleren. Waarschuwingen, geen
// blokkades: alleen wat echt niet kan (onbekend team, team tegen zichzelf) valt af.
import { kiesScheidingsteken, splits, type CsvFout } from "./csv";

export interface WedstrijdRij {
  regel: number;
  thuis: string; // teamnaam zoals in het bestand
  uit: string;
  datum: string | null; // YYYY-MM-DD
  starttijd: string | null; // HH:MM
  veld: string | null; // veldnaam zoals in het bestand
}

const KOP = {
  thuis: ["thuis", "thuisteam", "thuisploeg"],
  uit: ["uit", "uitteam", "uitploeg", "gasten"],
  datum: ["datum", "dag"],
  starttijd: ["tijd", "starttijd", "aanvang"],
  veld: ["veld", "zaal"],
};

/** 2026-01-31, 31-01-2026 en 31/1/2026 → 2026-01-31; anders null. */
export function leesDatum(t: string): string | null {
  let j: number, m: number, d: number;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const nl = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (iso) [j, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (nl) [d, m, j] = [Number(nl[1]), Number(nl[2]), Number(nl[3])];
  else return null;
  const datum = new Date(Date.UTC(j, m - 1, d));
  if (datum.getUTCFullYear() !== j || datum.getUTCMonth() !== m - 1 || datum.getUTCDate() !== d) return null;
  return datum.toISOString().slice(0, 10);
}

/** 19:00, 19.00 en 9:5 → HH:MM; anders null. */
export function leesTijd(t: string): string | null {
  const m = t.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2].padStart(2, "0")}`;
}

export function leesWedstrijdenCsv(tekst: string): { rijen: WedstrijdRij[]; fouten: CsvFout[] } {
  const regels = tekst.replace(/^﻿/, "").split(/\r?\n/);
  const eerste = regels.find((r) => r.trim() !== "");
  if (!eerste) return { rijen: [], fouten: [{ regel: 0, melding: "Het bestand is leeg." }] };
  const teken = kiesScheidingsteken(eerste);

  let kolom = { thuis: 0, uit: 1, datum: 2, starttijd: 3, veld: 4 };
  let start = regels.indexOf(eerste);
  const kop = splits(eerste, teken).map((v) => v.toLowerCase());
  if (kop.some((v) => KOP.thuis.includes(v))) {
    const zoek = (namen: string[]) => kop.findIndex((v) => namen.includes(v));
    kolom = { thuis: zoek(KOP.thuis), uit: zoek(KOP.uit), datum: zoek(KOP.datum), starttijd: zoek(KOP.starttijd), veld: zoek(KOP.veld) };
    if (kolom.uit < 0) return { rijen: [], fouten: [{ regel: 1, melding: 'De kolom "uit" ontbreekt.' }] };
    start += 1;
  }

  const rijen: WedstrijdRij[] = [];
  const fouten: CsvFout[] = [];
  for (let i = start; i < regels.length; i++) {
    if (regels[i].trim() === "") continue;
    const v = splits(regels[i], teken);
    const veld = (k: number) => (k >= 0 ? (v[k] ?? "").trim() : "");
    const regel = i + 1;
    const thuis = veld(kolom.thuis);
    const uit = veld(kolom.uit);
    if (!thuis || !uit) {
      fouten.push({ regel, melding: "Thuis- of uitteam ontbreekt." });
      continue;
    }
    const datumTekst = veld(kolom.datum);
    const tijdTekst = veld(kolom.starttijd);
    const datum = datumTekst ? leesDatum(datumTekst) : null;
    const starttijd = tijdTekst ? leesTijd(tijdTekst) : null;
    if (datumTekst && !datum) {
      fouten.push({ regel, melding: `Datum “${datumTekst}” is niet te lezen (gebruik bijv. 31-01-2027).` });
      continue;
    }
    if (tijdTekst && !starttijd) {
      fouten.push({ regel, melding: `Tijd “${tijdTekst}” is niet te lezen (gebruik bijv. 19:30).` });
      continue;
    }
    rijen.push({ regel, thuis, uit, datum, starttijd, veld: veld(kolom.veld) || null });
  }
  return { rijen, fouten };
}

/** Vergelijk teamnamen zonder hoofdletters en dubbele spaties. */
export const naamSleutel = (naam: string) => naam.trim().replace(/\s+/g, " ").toLocaleLowerCase("nl");

/**
 * Waarschuwingen voor een handmatige fase (alle wedstrijden, bestaand + nieuw):
 * dubbele tegenstanders en ongelijke aantallen wedstrijden per team.
 */
export function controleerWedstrijden(
  wedstrijden: { thuis: string; uit: string }[],
  naam: (teamId: string) => string,
): string[] {
  const waarschuwingen: string[] = [];
  const paren = new Map<string, number>();
  const aantal = new Map<string, number>();
  for (const w of wedstrijden) {
    const sleutel = [w.thuis, w.uit].sort().join("|");
    paren.set(sleutel, (paren.get(sleutel) ?? 0) + 1);
    for (const t of [w.thuis, w.uit]) aantal.set(t, (aantal.get(t) ?? 0) + 1);
  }
  for (const [sleutel, n] of paren) {
    if (n > 1) {
      const [a, b] = sleutel.split("|");
      waarschuwingen.push(`${naam(a)} en ${naam(b)} spelen ${n} keer tegen elkaar.`);
    }
  }
  const aantallen = [...aantal.values()];
  if (aantallen.length > 0 && Math.min(...aantallen) !== Math.max(...aantallen)) {
    const perAantal = new Map<number, string[]>();
    for (const [t, n] of aantal) perAantal.set(n, [...(perAantal.get(n) ?? []), naam(t)]);
    const minst = Math.min(...aantallen);
    const namen = perAantal.get(minst)!.sort((a, b) => a.localeCompare(b, "nl"));
    waarschuwingen.push(
      `Niet alle teams spelen even vaak (${minst} tot ${Math.max(...aantallen)} wedstrijden). Het minst: ${namen.slice(0, 5).join(", ")}${namen.length > 5 ? ` en ${namen.length - 5} andere` : ""}.`,
    );
  }
  return waarschuwingen;
}

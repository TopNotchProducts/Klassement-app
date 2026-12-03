// WAC-regressietest (klaar-criterium Fase 3): de ranglijst van een handmatige fase met
// WAC's configuratie moet exact gelijk zijn aan WAC's v_bekerstand. De configuratie staat
// hier als data (regelset), niet als code in de app.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bouwKnockout } from "@/lib/knockout";
import { berekenRanglijst } from "@/lib/ranglijst";
import { leesRegelset } from "@/lib/regelset";

function leesCsv(bestand: string): Record<string, string>[] {
  const [kop, ...regels] = readFileSync(join(__dirname, "fixtures", bestand), "utf8").trim().split(/\r?\n/);
  const kolommen = kop.split(",");
  return regels.map((regel) => {
    const velden = regel.split(",");
    if (velden.length !== kolommen.length) throw new Error(`onverwacht aantal kolommen: ${regel}`);
    return Object.fromEntries(kolommen.map((k, i) => [k, velden[i]]));
  });
}

const wedstrijden = leesCsv("wac-beker-2026-27.csv");
const verwacht = leesCsv("wac-bekerstand-2026-27.csv");

const regelset = leesRegelset({
  rangschikking: "gemiddelde",
  tiebreakers: ["meeste_gespeeld", "doelsaldo", "doelpunten_voor", "loting"],
});

// Team-id = naam; de engine werkt met willekeurige id's.
const teams = [...new Set(wedstrijden.flatMap((w) => [w.thuis, w.uit]))].map((naam) => ({ id: naam, naam }));
const { regels, waarschuwingen } = berekenRanglijst({
  teams,
  wedstrijden: wedstrijden
    .filter((w) => w.status === "bevestigd")
    .map((w) => ({ thuis: w.thuis, uit: w.uit, scoreThuis: Number(w.score_thuis), scoreUit: Number(w.score_uit) })),
  regelset,
});

describe("WAC-regressie: bekerstand 2026-27", () => {
  it("heeft dezelfde teams als v_bekerstand", () => {
    expect(regels.map((r) => r.naam).sort()).toEqual(verwacht.map((v) => v.team_naam).sort());
    expect(regels).toHaveLength(35);
  });

  it("is regel voor regel gelijk aan v_bekerstand", () => {
    const uitkomst = regels.map((r) => ({
      positie: String(r.positie),
      team_naam: r.naam,
      gespeeld: String(r.gespeeld),
      punten: String(r.punten),
      doelsaldo: String(r.saldo),
      doelpunten_voor: String(r.voor),
    }));
    expect(uitkomst).toEqual(verwacht);
  });

  it("controlegeval: Leenders Tegelzetters (3 gespeeld) boven Auto Mundi/@Harmse (2 gespeeld)", () => {
    const positie = (naam: string) => regels.find((r) => r.naam === naam)!.positie;
    expect(positie("Leenders Tegelzetters")).toBeLessThan(positie("Auto Mundi/@Harmse"));
  });

  it("is volledig beslist: geen loting nodig", () => {
    expect(regels.some((r) => r.onbeslist)).toBe(false);
    expect(waarschuwingen).toEqual([]);
  });

  it("doorstroming: 1–16 Grote beker, 17–32 Kleine beker, 33–35 vallen af", () => {
    const groot = regels.filter((r) => r.positie <= 16).map((r) => r.teamId);
    const klein = regels.filter((r) => r.positie >= 17 && r.positie <= 32).map((r) => r.teamId);
    const af = regels.filter((r) => r.positie >= 33);
    expect([groot.length, klein.length, af.length]).toEqual([16, 16, 3]);

    // Beide bekers: 16 teams, 8 achtste finales zonder byes, seed 1 tegen seed 16.
    for (const beker of [groot, klein]) {
      const boom = bouwKnockout(beker);
      expect(boom).toHaveLength(15);
      expect(boom.filter((w) => w.ronde === 1)).toHaveLength(8);
      expect(boom[0]).toMatchObject({ thuis: beker[0], uit: beker[15] });
    }
  });
});

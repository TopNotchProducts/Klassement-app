import { describe, expect, it } from "vitest";
import { planKnockout } from "@/lib/knockout";
import { lootWedstrijden, lotingVerslag, vasteKans } from "@/lib/loting";
import { plan, roundRobin } from "@/lib/roundrobin";

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${String(i + 1).padStart(2, "0")}`);
const sleutel = (a: string, b: string) => [a, b].sort().join("|");

function controleer(lijst: string[], perTeam: number, zaad: number) {
  const paringen = lootWedstrijden(lijst, perTeam, vasteKans(zaad));
  const aantal = new Map(lijst.map((t) => [t, 0]));
  const thuis = new Map(lijst.map((t) => [t, 0]));
  for (const p of paringen) {
    aantal.set(p.thuis, aantal.get(p.thuis)! + 1);
    aantal.set(p.uit, aantal.get(p.uit)! + 1);
    thuis.set(p.thuis, thuis.get(p.thuis)! + 1);
  }
  return { paringen, aantal, thuis };
}

describe("loting voor losse wedstrijden", () => {
  it("35 teams × 3: 52 wedstrijden, nooit dubbel, één team speelt er 2", () => {
    for (const zaad of [1, 2, 3, 42, 99]) {
      const { paringen, aantal } = controleer(teams(35), 3, zaad);
      expect(paringen).toHaveLength(52);
      expect(new Set(paringen.map((p) => sleutel(p.thuis, p.uit))).size).toBe(52);
      expect(paringen.every((p) => p.thuis !== p.uit)).toBe(true);
      const verdeling = [...aantal.values()].sort();
      expect(verdeling.filter((x) => x === 3)).toHaveLength(34);
      expect(verdeling.filter((x) => x === 2)).toHaveLength(1);
    }
  });

  it("even aantal: iedereen precies even vaak, thuis/uit redelijk verdeeld", () => {
    const { paringen, aantal, thuis } = controleer(teams(12), 4, 7);
    expect(paringen).toHaveLength(24);
    expect([...aantal.values()].every((x) => x === 4)).toBe(true);
    expect([...thuis.values()].every((x) => x >= 1 && x <= 3)).toBe(true);
  });

  it("per ronde speelt elk team hooguit één keer", () => {
    const { paringen } = controleer(teams(15), 3, 5);
    const rondes = new Map<number, string[]>();
    for (const p of paringen) rondes.set(p.ronde, [...(rondes.get(p.ronde) ?? []), p.thuis, p.uit]);
    for (const lijst of rondes.values()) expect(new Set(lijst).size).toBe(lijst.length);
  });

  it("iedereen tegen iedereen als perTeam = aantal − 1", () => {
    const { paringen } = controleer(teams(6), 5, 3);
    expect(paringen).toHaveLength(15);
  });

  it("de planning houdt een team op één wedstrijd per avond", () => {
    const { paringen } = controleer(teams(9), 3, 11);
    const slots = ["2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29", "2027-02-05"].flatMap((datum) =>
      ["19:00", "20:00"].flatMap((starttijd) => ["v1", "v2"].map((veldId) => ({ datum, starttijd, veldId }))),
    );
    const { gepland, nietGepland } = plan(
      paringen.map((p, i) => ({ ...p, sleutel: String(i) })),
      slots,
    );
    expect(nietGepland).toHaveLength(0);
    const perAvond = new Set<string>();
    for (const w of gepland) {
      for (const t of [w.thuis, w.uit]) {
        expect(perAvond.has(`${w.datum}|${t}`)).toBe(false);
        perAvond.add(`${w.datum}|${t}`);
      }
    }
  });
});

describe("knockoutrondes inplannen", () => {
  const slots = ["19:00", "20:00", "21:00"].flatMap((starttijd) => ["v1", "v2"].map((veldId) => ({ datum: "2027-04-02", starttijd, veldId })));

  it("halve finale en finale op één avond: de finale na de halve finales", () => {
    const boom = [
      { id: "hf1", ronde: 1, slot: 1 },
      { id: "hf2", ronde: 1, slot: 2 },
      { id: "f", ronde: 2, slot: 1 },
    ];
    const uit = planKnockout(boom, new Map([[1, "2027-04-02"], [2, "2027-04-02"]]), slots);
    const tijd = new Map(uit.map((u) => [u.id, u.starttijd]));
    expect(tijd.get("hf1")).toBe("19:00");
    expect(tijd.get("hf2")).toBe("19:00");
    expect(tijd.get("f")).toBe("20:00");
  });

  it("geen plek meer: alleen de datum", () => {
    const boom = [1, 2, 3, 4].map((slot) => ({ id: `k${slot}`, ronde: 1, slot }));
    const uit = planKnockout(boom, new Map([[1, "2027-04-02"]]), slots.slice(0, 2));
    expect(uit.filter((u) => u.starttijd)).toHaveLength(2);
    expect(uit.filter((u) => !u.starttijd).every((u) => u.datum === "2027-04-02")).toBe(true);
  });
});

describe("loting met klassen", () => {
  // 35 teams in 4 klassen van 9, 9, 9 en 8 (zoals bij WAC).
  const lijst = teams(35);
  const klasse = new Map(lijst.map((t, i) => [t, i < 9 ? "A" : i < 18 ? "B" : i < 27 ? "C" : "D"]));

  it("alleen uit de eigen klasse", () => {
    for (const zaad of [1, 2]) {
      const paringen = lootWedstrijden(lijst, 3, { kans: vasteKans(zaad), klasse, modus: "eigen_klasse" });
      expect(paringen.length).toBeGreaterThanOrEqual(51);
      expect(paringen.every((p) => klasse.get(p.thuis) === klasse.get(p.uit))).toBe(true);
      expect(new Set(paringen.map((p) => sleutel(p.thuis, p.uit))).size).toBe(paringen.length);
    }
  });

  it("niet uit de eigen klasse", () => {
    for (const zaad of [1, 2, 3]) {
      const paringen = lootWedstrijden(lijst, 3, { kans: vasteKans(zaad), klasse, modus: "andere_klasse" });
      expect(paringen).toHaveLength(52);
      expect(paringen.every((p) => klasse.get(p.thuis) !== klasse.get(p.uit))).toBe(true);
    }
  });

  it("één tegenstander uit elke andere klasse; afwijkingen alleen waar het niet opgaat", () => {
    for (const zaad of [1, 2, 3, 42]) {
      const paringen = lootWedstrijden(lijst, 3, { kans: vasteKans(zaad), klasse, modus: "elke_andere_klasse" });
      expect(paringen).toHaveLength(52);
      expect(paringen.every((p) => klasse.get(p.thuis) !== klasse.get(p.uit))).toBe(true);
      expect(new Set(paringen.map((p) => sleutel(p.thuis, p.uit))).size).toBe(52);
      // Wie twee keer tegen dezelfde klasse speelt: alleen door de kleinere klasse D (8 teams).
      const verslag = lotingVerslag(paringen, lijst, 3, (t) => t, klasse, "elke_andere_klasse");
      const dubbel = lijst.filter((t) => {
        const ks = paringen.filter((p) => p.thuis === t || p.uit === t).map((p) => klasse.get(p.thuis === t ? p.uit : p.thuis));
        return new Set(ks).size !== ks.length;
      });
      expect(dubbel.length).toBeLessThanOrEqual(2);
      expect(verslag.length).toBeGreaterThanOrEqual(1); // één team speelt er één minder
    }
  });

  it("gelijke klassen: precies één uit elke andere klasse, geen meldingen", () => {
    const zestien = teams(16);
    const k = new Map(zestien.map((t, i) => [t, "ABCD"[i % 4]]));
    const paringen = lootWedstrijden(zestien, 3, { kans: vasteKans(9), klasse: k, modus: "elke_andere_klasse" });
    expect(paringen).toHaveLength(24);
    expect(lotingVerslag(paringen, zestien, 3, (t) => t, k, "elke_andere_klasse")).toEqual([]);
  });
});

describe("eerlijke tijden", () => {
  it("vroeg en laat worden over het seizoen verdeeld", () => {
    const lijst = teams(8);
    const wedstrijden = roundRobin(lijst, 2).map((p, i) => ({ ...p, sleutel: String(i) }));
    const datums = Array.from({ length: 14 }, (_, i) => `2027-${String(1 + Math.floor(i / 4)).padStart(2, "0")}-${String(1 + (i % 4) * 7).padStart(2, "0")}`);
    const slots = datums.flatMap((datum) => ["19:00", "20:00", "21:00", "22:00"].map((starttijd) => ({ datum, starttijd, veldId: "v1" })));
    const { gepland, nietGepland } = plan(wedstrijden, slots);
    expect(nietGepland).toHaveLength(0);
    const vroeg = new Map(lijst.map((t) => [t, 0]));
    for (const w of gepland) if (w.starttijd === "19:00") for (const t of [w.thuis, w.uit]) vroeg.set(t, vroeg.get(t)! + 1);
    const aantallen = [...vroeg.values()];
    // 14 avonden, 7 keer per team "19:00"-kans van 1 op 4: niemand ver boven of onder het gemiddelde.
    expect(Math.max(...aantallen) - Math.min(...aantallen)).toBeLessThanOrEqual(2);
  });
});

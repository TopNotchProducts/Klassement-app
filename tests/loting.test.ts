import { describe, expect, it } from "vitest";
import { planKnockout } from "@/lib/knockout";
import { lootWedstrijden, vasteKans } from "@/lib/loting";
import { plan } from "@/lib/roundrobin";
import { bouwStructuur } from "@/lib/sjabloon";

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

describe("sjabloon: één wedstrijd", () => {
  it("geeft één knockoutfase met één bracket en zonder doorstroming", () => {
    const { structuur } = bouwStructuur({ sjabloon: "losse_wedstrijd", poules: 0, knockouts: [{ naam: "Supercup", van: 1, tot: 2 }] });
    expect(structuur?.losseWedstrijd).toBe(true);
    expect(structuur?.fasen).toHaveLength(1);
    expect(structuur?.fasen[0].brackets).toEqual(["Supercup"]);
    expect(structuur?.doorstroom).toEqual([]);
  });
});

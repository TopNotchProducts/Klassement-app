import { describe, expect, it } from "vitest";
import { controleerVerplaatsing, ruilOpties, vrijeDagen, vrijePlekken, type PlanWedstrijd } from "@/lib/verplaatsen";

const w = (id: string, datum: string, starttijd: string, veld: string, thuis: string, uit: string, status = "gepland"): PlanWedstrijd => ({
  id,
  datum,
  starttijd,
  veld_id: veld,
  thuis_team_id: thuis,
  uit_team_id: uit,
  status,
});

// Avond 1: A–B 19:00, C–D 20:00. Avond 2: A–C 19:00, E–F 20:00.
const alle = [
  w("1", "2027-01-08", "19:00:00", "v1", "A", "B"),
  w("2", "2027-01-08", "20:00:00", "v1", "C", "D"),
  w("3", "2027-01-15", "19:00:00", "v1", "A", "C"),
  w("4", "2027-01-15", "20:00:00", "v1", "E", "F"),
];

describe("wedstrijd verplaatsen", () => {
  it("naar een vrij slot op dezelfde avond", () => {
    expect(controleerVerplaatsing(alle[0], { datum: "2027-01-08", starttijd: "21:00", veldId: "v1" }, alle)).toEqual({ ok: true, ruilMet: null });
  });

  it("op een bezet slot: ruilen (dezelfde avond kan altijd)", () => {
    const r = controleerVerplaatsing(alle[0], { datum: "2027-01-08", starttijd: "20:00", veldId: "v1" }, alle);
    expect(r).toMatchObject({ ok: true, ruilMet: { id: "2" } });
  });

  it("naar een avond waar een team al speelt: geweigerd", () => {
    const r = controleerVerplaatsing(alle[0], { datum: "2027-01-15", starttijd: "21:00", veldId: "v1" }, alle);
    expect(r).toEqual({ ok: false, reden: "A speelt die dag al." });
  });

  it("ruilen tussen avonden: ook de andere wedstrijd mag op de oude avond niet botsen", () => {
    // C–D (avond 1) ruilen met E–F (avond 2): C, D spelen op avond 2 niet (A–C wel → C botst).
    expect(controleerVerplaatsing(alle[1], { datum: "2027-01-15", starttijd: "20:00", veldId: "v1" }, alle)).toEqual({
      ok: false,
      reden: "C speelt die dag al.",
    });
    // A–B ruilen met A–C: A–C komt op avond 1, waar C al tegen D speelt.
    expect(controleerVerplaatsing(alle[0], { datum: "2027-01-15", starttijd: "19:00", veldId: "v1" }, alle)).toEqual({
      ok: false,
      reden: "Ruilen kan niet: C speelt op de oude dag al.",
    });
    // I–J (avond 1) ruilen met E–F (avond 2): niemand botst.
    const meer = [...alle, w("5", "2027-01-08", "21:00:00", "v1", "I", "J")];
    expect(controleerVerplaatsing(meer[4], { datum: "2027-01-15", starttijd: "20:00", veldId: "v1" }, meer)).toMatchObject({ ok: true, ruilMet: { id: "4" } });
  });

  it("gespeelde wedstrijden blijven staan", () => {
    const gespeeld = [...alle.slice(0, 3), { ...alle[3], status: "bevestigd" }];
    expect(controleerVerplaatsing(gespeeld[3], { datum: "2027-01-08", starttijd: "21:00", veldId: "v1" }, gespeeld)).toMatchObject({ ok: false });
    expect(controleerVerplaatsing(gespeeld[0], { datum: "2027-01-15", starttijd: "20:00", veldId: "v1" }, gespeeld)).toEqual({
      ok: false,
      reden: "Op die plek is al gespeeld; daar kan niets naartoe.",
    });
  });
});

describe("ruilen met een andere speelronde", () => {
  // Avond 1: A–B, C–D (E vrij). Avond 2: A–E, C–D (B vrij).
  const rondes = [
    w("1", "2027-01-08", "19:00:00", "v1", "A", "B"),
    w("2", "2027-01-08", "20:00:00", "v1", "C", "D"),
    w("3", "2027-01-15", "19:00:00", "v1", "A", "E"),
    w("4", "2027-01-15", "20:00:00", "v1", "C", "D"),
  ];

  it("A–B kan ruilen met A–E: B is vrij op avond 2 en E op avond 1", () => {
    expect(ruilOpties(rondes[0], rondes).map((x) => x.id)).toEqual(["3"]);
  });

  it("geen ruil met een wedstrijd van twee andere teams, ook als dat zou mogen", () => {
    // I–J (avond 2) zou met A–B kunnen ruilen (I, J vrij op avond 1; A, B vrij op avond 2), maar het is een ander duo.
    const meer = [w("1", "2027-01-08", "19:00:00", "v1", "A", "B"), w("5", "2027-01-15", "19:00:00", "v1", "I", "J")];
    expect(controleerVerplaatsing(meer[0], { datum: "2027-01-15", starttijd: "19:00", veldId: "v1" }, meer)).toMatchObject({ ok: true });
    expect(ruilOpties(meer[0], meer)).toEqual([]);
  });

  it("met de andere wedstrijd tussen dezelfde teams kan het altijd", () => {
    expect(ruilOpties(rondes[1], rondes).map((x) => x.id)).toEqual(["4"]);
  });
});

describe("vrije avonden voor een hele speelavond", () => {
  const programma = [w("1", "2027-01-08", "19:00", "v1", "A", "B"), w("2", "2027-02-05", "19:00", "v1", "A", "C")];

  it("ingestelde vrije datums (zonder wedstrijden, niet voorbij) en de eerste avond na de laatste ronde", () => {
    const zonder = ["2027-01-01", "2027-01-22", "2027-02-05", "2027-01-22"];
    expect(vrijeDagen(zonder, ["2027-02-12", "2027-02-19"], programma, "2027-01-05")).toEqual([
      { datum: "2027-01-22", soort: "vrij" },
      { datum: "2027-02-12", soort: "na_laatste" },
    ]);
  });
});

describe("vrije plekken op een andere dag", () => {
  const programma = [
    w("1", "2027-01-08", "19:00", "v1", "A", "B"),
    w("2", "2027-01-15", "19:00", "v1", "A", "C"),
    w("3", "2027-01-22", "19:00", "v1", "D", "E"),
  ];
  const slots = ["2027-01-15", "2027-01-22", "2027-01-29"].flatMap((datum) => ["19:00", "20:00"].map((starttijd) => ({ datum, starttijd, veldId: "v1" })));

  it("alleen dagen waarop beide teams vrij zijn, met het eerste vrije tijdslot", () => {
    expect(vrijePlekken(programma[0], programma, slots)).toEqual([
      { datum: "2027-01-22", starttijd: "20:00", veldId: "v1" },
      { datum: "2027-01-29", starttijd: "19:00", veldId: "v1" },
    ]);
  });

  it("dagen die overgeslagen worden (toernooidagen bij een competitie) vallen af", () => {
    expect(vrijePlekken(programma[0], programma, slots, new Set(["2027-01-22"])).map((s) => s.datum)).toEqual(["2027-01-29"]);
  });
});

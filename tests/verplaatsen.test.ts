import { describe, expect, it } from "vitest";
import { controleerVerplaatsing, ruilFilter, ruilOpties, vrijeDagen, vrijePlekken, type PlanWedstrijd } from "@/lib/verplaatsen";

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

  it("ook met een wedstrijd van twee andere teams; filters op teams, klasse, tijd en veld", () => {
    // I–J (avond 2) kan met A–B ruilen: I, J vrij op avond 1; A, B vrij op avond 2.
    const a = { ...w("1", "2027-01-08", "19:00:00", "v1", "A", "B"), poule_id: "k1" };
    const ij = { ...w("5", "2027-01-15", "19:00:00", "v2", "I", "J"), poule_id: "k1" };
    const ac = { ...w("6", "2027-01-22", "20:00:00", "v1", "A", "C"), poule_id: "k2" };
    const meer = [a, ij, ac];
    expect(ruilOpties(a, meer).map((x) => x.id)).toEqual(["5", "6"]);
    const met = (...f: ("teams" | "klasse" | "tijd" | "veld")[]) => ruilFilter(a, [ij, ac], new Set(f)).map((x) => x.id);
    expect(met("teams")).toEqual(["6"]);
    expect(met("klasse")).toEqual(["5"]);
    expect(met("tijd")).toEqual(["5"]);
    expect(met("veld")).toEqual(["6"]);
    expect(met("teams", "klasse")).toEqual([]);
    // Een latere knockoutronde zonder teams is geen ruiloptie.
    const leeg = { ...w("7", "2027-01-29", "19:00:00", "v1", "", ""), thuis_team_id: null, uit_team_id: null };
    expect(ruilOpties(a, [...meer, leeg]).map((x) => x.id)).toEqual(["5", "6"]);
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

describe("knockout: rondes in de goede volgorde", () => {
  // Latere rondes hebben nog geen teams (leeg = nog onbekend).
  const ko = (id: string, datum: string, t: string, ronde: number, thuis: string, uit: string): PlanWedstrijd => ({
    ...w(id, datum, t, "v1", thuis, uit),
    thuis_team_id: thuis || null,
    uit_team_id: uit || null,
    bracket_id: "b1",
    ronde,
  });
  // Kwartfinales op 2 april (19, 20) en 9 april (19, 20); halve finales 16 april 19 en 20; finale 23 april.
  const schema = [
    ko("q1", "2027-04-02", "19:00", 1, "A", "B"),
    ko("q2", "2027-04-02", "20:00", 1, "C", "D"),
    ko("q3", "2027-04-09", "19:00", 1, "E", "F"),
    ko("q4", "2027-04-09", "20:00", 1, "G", "H"),
    ko("h1", "2027-04-16", "19:00", 2, "", ""),
    ko("h2", "2027-04-16", "20:00", 2, "", ""),
    ko("f", "2027-04-23", "19:00", 3, "", ""),
  ];

  it("een kwartfinale niet na een halve finale; binnen de ronde verplaatsen of ruilen mag", () => {
    expect(controleerVerplaatsing(schema[0], { datum: "2027-04-16", starttijd: "21:00", veldId: "v1" }, schema)).toEqual({
      ok: false,
      reden: "Een knockoutwedstrijd moet vóór alle wedstrijden van de volgende ronde.",
    });
    expect(controleerVerplaatsing(schema[0], { datum: "2027-04-09", starttijd: "21:00", veldId: "v1" }, schema)).toMatchObject({ ok: true });
    // Ruilen met een andere kwartfinale kan.
    expect(controleerVerplaatsing(schema[0], { datum: "2027-04-09", starttijd: "20:00", veldId: "v1" }, schema)).toMatchObject({ ok: true, ruilMet: { id: "q4" } });
    // Een halve finale niet vóór de laatste kwartfinale.
    expect(controleerVerplaatsing(schema[4], { datum: "2027-04-09", starttijd: "19:30", veldId: "v1" }, schema)).toEqual({
      ok: false,
      reden: "Een knockoutwedstrijd moet na alle wedstrijden van de vorige ronde.",
    });
  });

  it("ruilen tussen rondes op één dag: de halve finale mag niet vóór een kwartfinale komen", () => {
    const opEenDag = [ko("q1", "2027-04-02", "19:00", 1, "A", "B"), ko("q2", "2027-04-02", "20:00", 1, "C", "D"), ko("h1", "2027-04-02", "21:00", 2, "", "")];
    expect(controleerVerplaatsing(opEenDag[1], { datum: "2027-04-02", starttijd: "21:00", veldId: "v1" }, opEenDag)).toMatchObject({ ok: false });
  });

  it("vrije plekken voor een halve finale: alleen tussen de kwartfinales en de finale", () => {
    const slots = ["2027-04-02", "2027-04-09", "2027-04-16", "2027-04-23", "2027-04-30"].flatMap((datum) =>
      ["19:00", "20:00", "21:00"].map((starttijd) => ({ datum, starttijd, veldId: "v1" })),
    );
    // Na de laatste kwartfinale (9 april 20:00) en vóór de finale (23 april 19:00).
    expect(vrijePlekken(schema[5], schema, slots)).toEqual([{ datum: "2027-04-09", starttijd: "21:00", veldId: "v1" }]);
  });
});

import { describe, expect, it } from "vitest";
import { bepaalDoorstroming, type Groep } from "@/lib/doorstroming";
import type { Regel } from "@/lib/ranglijst";
import { bouwStructuur } from "@/lib/sjabloon";
import { controleerWedstrijden, leesDatum, leesTijd, leesWedstrijdenCsv } from "@/lib/wedstrijdcsv";

describe("toernooisjablonen", () => {
  it("alleen knockout: één knockoutfase, geen doorstroming; zonder naam de naam van het onderdeel", () => {
    const { structuur } = bouwStructuur({ sjabloon: "knockout", poules: 0, knockouts: [{ naam: "Beker", van: 1, tot: 1 }] });
    expect(structuur!.vorm).toBe("toernooi");
    expect(structuur!.fasen.map((f) => f.type)).toEqual(["knockout"]);
    expect(structuur!.fasen[0].brackets).toEqual(["Beker"]);
    expect(structuur!.doorstroom).toEqual([]);
    const supercup = bouwStructuur({ sjabloon: "knockout", poules: 0, knockouts: [], standaardNaam: "Supercup" }).structuur!;
    expect(supercup.fasen[0].brackets).toEqual(["Supercup"]);
  });

  it("competitie: klassen, x keer tegen elkaar, play-offs optioneel", () => {
    const zonder = bouwStructuur({ sjabloon: "competitie", poules: ["1e klasse", " 2e klasse ", ""], keer: 2, knockouts: [] }).structuur!;
    expect(zonder.vorm).toBe("competitie");
    expect(zonder.fasen).toHaveLength(1);
    expect(zonder.fasen[0]).toMatchObject({ type: "poule", poules: ["1e klasse", "2e klasse"], regelset: { keer_tegen_elkaar: 2 } });
    const met = bouwStructuur({ sjabloon: "competitie", poules: ["A", "B"], knockouts: [{ naam: "Play-offs", van: 1, tot: 2 }] }).structuur!;
    expect(met.fasen.map((f) => f.type)).toEqual(["poule", "knockout"]);
    expect(met.doorstroom).toEqual([{ vanFase: 0, van: 1, tot: 2, naarFase: 1, naarBracket: 0 }]);
    expect(bouwStructuur({ sjabloon: "competitie", poules: [], knockouts: [] }).fout).toMatch(/klasse/);
    // Een aantal: 1e klasse, 2e klasse …; bij poules Poule A, B …
    expect(bouwStructuur({ sjabloon: "competitie", poules: 3, knockouts: [] }).structuur!.fasen[0].poules).toEqual(["1e klasse", "2e klasse", "3e klasse"]);
    expect(bouwStructuur({ sjabloon: "poules_knockouts", poules: 2, knockouts: [{ naam: "K", van: 1, tot: 2 }] }).structuur!.fasen[0].poules).toEqual(["Poule A", "Poule B"]);
    expect(bouwStructuur({ sjabloon: "competitie", poules: 0, knockouts: [] }).fout).toBe("Kies hoeveel klassen (1 tot en met 16).");
    expect(bouwStructuur({ sjabloon: "competitie", poules: ["A", "a"], knockouts: [] }).fout).toMatch(/dezelfde naam/);
  });

  it("poules → knockout: poules A..D, top 2 per poule door", () => {
    const { structuur } = bouwStructuur({ sjabloon: "poules_knockouts", poules: 4, knockouts: [{ naam: "Beker", van: 1, tot: 2 }] });
    expect(structuur!.fasen[0]).toMatchObject({ type: "poule", ranglijst: "per_poule", poules: ["Poule A", "Poule B", "Poule C", "Poule D"] });
    expect(structuur!.doorstroom).toEqual([{ vanFase: 0, van: 1, tot: 2, naarFase: 1, naarBracket: 0 }]);
  });

  it("handmatig → meerdere knockouts (WAC-configuratie als data)", () => {
    const { structuur } = bouwStructuur({
      sjabloon: "handmatig_knockouts",
      poules: 0,
      knockouts: [
        { naam: "Grote beker", van: 1, tot: 16 },
        { naam: "Kleine beker", van: 17, tot: 32 },
        { naam: "", van: 0, tot: 0 }, // lege rij telt niet
      ],
    });
    expect(structuur!.fasen[0]).toMatchObject({ type: "handmatig", ranglijst: "totaal", regelset: { rangschikking: "gemiddelde" } });
    expect(structuur!.fasen[1].brackets).toEqual(["Grote beker", "Kleine beker"]);
    expect(structuur!.doorstroom.map((d) => [d.van, d.tot, d.naarBracket])).toEqual([[1, 16, 0], [17, 32, 1]]);
  });

  it("weigert overlap, dubbele namen en te weinig knockouts", () => {
    const ko = (van: number, tot: number, naam = `K${van}`) => ({ naam, van, tot });
    expect(bouwStructuur({ sjabloon: "handmatig_knockouts", poules: 0, knockouts: [ko(1, 16), ko(16, 32)] }).fout).toMatch(/overlappen/);
    expect(bouwStructuur({ sjabloon: "handmatig_knockouts", poules: 0, knockouts: [ko(1, 8, "A"), ko(9, 16, "a")] }).fout).toMatch(/dezelfde naam/);
    expect(bouwStructuur({ sjabloon: "poules_knockouts", poules: 1, knockouts: [ko(1, 1)] }).fout).toMatch(/minstens twee/);
    expect(bouwStructuur({ sjabloon: "poules_knockouts", poules: 0, knockouts: [ko(1, 2)] }).fout).toMatch(/poule/);
    expect(bouwStructuur({ sjabloon: "handmatig_knockouts", poules: 0, knockouts: [] }).fout).toMatch(/minstens één knockout/);
    expect(bouwStructuur({ sjabloon: "handmatig_knockouts", poules: 0, knockouts: [ko(3, 2)] }).fout).toMatch(/geldige posities/);
  });
});

const regel = (teamId: string, extra: Partial<Regel> = {}): Regel => ({
  teamId,
  naam: teamId,
  positie: 0,
  gespeeld: 3,
  gewonnen: 0,
  gelijk: 0,
  verloren: 0,
  voor: 0,
  tegen: 0,
  saldo: 0,
  punten: 0,
  correctie: 0,
  gemiddelde: 0,
  kaartpunten: 0,
  beslistDoor: null,
  onbeslist: false,
  ...extra,
});

describe("doorstroming", () => {
  it("totaalranglijst: posities in volgorde naar de knockouts", () => {
    const groep: Groep = { naam: "Totaal", regels: ["a", "b", "c", "d", "e"].map((t) => regel(t)) };
    const [groot, klein] = bepaalDoorstroming([groep], [
      { id: "1", van: 1, tot: 2, naar: "Groot" },
      { id: "2", van: 3, tot: 4, naar: "Klein" },
    ]);
    expect(groot.teams.map((t) => t.teamId)).toEqual(["a", "b"]);
    expect(klein.teams.map((t) => [t.teamId, t.herkomst])).toEqual([["c", "nr. 3"], ["d", "nr. 4"]]);
    expect(groot.blokkades).toEqual([]);
  });

  it("per poule: eerst alle nummers 1 (beste eerst), dan de nummers 2", () => {
    const groepen: Groep[] = [
      { naam: "Poule A", regels: [regel("a1", { punten: 6 }), regel("a2", { punten: 4 }), regel("a3")] },
      { naam: "Poule B", regels: [regel("b1", { punten: 9 }), regel("b2", { punten: 3 }), regel("b3")] },
    ];
    const [uit] = bepaalDoorstroming(groepen, [{ id: "1", van: 1, tot: 2, naar: "Beker" }]);
    expect(uit.teams.map((t) => t.teamId)).toEqual(["b1", "a1", "a2", "b2"]);
    expect(uit.teams[0].herkomst).toBe("Poule B, nr. 1");
  });

  it("een onbesliste stand blokkeert; te weinig teams is een waarschuwing", () => {
    const groep: Groep = { naam: "Totaal", regels: [regel("a"), regel("b", { onbeslist: true }), regel("c", { onbeslist: true })] };
    const [uit] = bepaalDoorstroming([groep], [{ id: "1", van: 1, tot: 4, naar: "Beker" }]);
    expect(uit.blokkades).toHaveLength(2);
    expect(uit.waarschuwingen[0]).toMatch(/maar 3 teams/);
  });
});

describe("wedstrijden-CSV", () => {
  it("leest met en zonder kopregel, ; en ,", () => {
    const met = leesWedstrijdenCsv("thuis;uit;datum;tijd\nA;B;31-01-2027;19.30\nC;D;;\n");
    expect(met.fouten).toEqual([]);
    expect(met.rijen).toEqual([
      { regel: 2, thuis: "A", uit: "B", datum: "2027-01-31", starttijd: "19:30", veld: null },
      { regel: 3, thuis: "C", uit: "D", datum: null, starttijd: null, veld: null },
    ]);
    expect(leesWedstrijdenCsv("A,B\nC,D").rijen.map((r) => r.uit)).toEqual(["B", "D"]);
  });

  it("meldt foute regels en gaat door met de rest", () => {
    const { rijen, fouten } = leesWedstrijdenCsv("A;B;31-02-2027\nA;\nC;D;1-2-2027;25:00\nE;F");
    expect(rijen.map((r) => r.thuis)).toEqual(["E"]);
    expect(fouten.map((f) => f.regel)).toEqual([1, 2, 3]);
  });

  it("datum en tijd", () => {
    expect(leesDatum("2027-1-5")).toBe("2027-01-05");
    expect(leesDatum("5/1/2027")).toBe("2027-01-05");
    expect(leesDatum("30-02-2027")).toBeNull();
    expect(leesTijd("9:05")).toBe("09:05");
    expect(leesTijd("24:00")).toBeNull();
  });

  it("waarschuwt bij dubbele tegenstanders en ongelijke aantallen", () => {
    const w = controleerWedstrijden(
      [
        { thuis: "a", uit: "b" },
        { thuis: "b", uit: "a" },
        { thuis: "c", uit: "a" },
      ],
      (t) => t.toUpperCase(),
    );
    expect(w[0]).toBe("A en B spelen 2 keer tegen elkaar.");
    expect(w[1]).toMatch(/1 tot 3 wedstrijden\). Het minst: C/);
    expect(controleerWedstrijden([{ thuis: "a", uit: "b" }, { thuis: "c", uit: "d" }], String)).toEqual([]);
  });
});

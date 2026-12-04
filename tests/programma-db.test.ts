// Programma en toernooien in de database, als beheerder (RLS):
// - WAC-regressie end-to-end: handmatige fase → ranglijst = v_bekerstand → doorstroming naar twee bekers
// - round-robin genereren als concept en publiceren
// - knockoutboom met byes, opnieuw maken
// - loting, supercup (knockout met 2 teams), knockoutrondes inplannen (halve finale en finale op één avond)
// - competitie: eerste speeldag, datums zonder wedstrijden en toernooiavonden overslaan; verplaatsen en ruilen
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { competitieOverslaat, herplanConcept, speeldagVerplaatsen, genereerProgramma, lootProgramma, maakToernooi, planKnockoutRondes, verplaatsSpeeldag, verplaatsWedstrijd, voerDoorstromingUit, zetBoom } from "@/lib/programma";
import { vasteKans } from "@/lib/loting";
import { bouwStructuur } from "@/lib/sjabloon";
import { laadStand } from "@/lib/stand";
import type { Database } from "@/lib/supabase/database.types";
import { heeftDatabase, maakGebruiker, maakLid, maakOrganisatie, ruimOp, serviceClient, voegToe, type TestGebruiker } from "./helpers/supabase";

type Rij = { id: string } & Record<string, unknown>;

function leesCsv(bestand: string) {
  const [kop, ...regels] = readFileSync(join(__dirname, "fixtures", bestand), "utf8").trim().split(/\r?\n/);
  const k = kop.split(",");
  return regels.map((r) => Object.fromEntries(r.split(",").map((v, i) => [k[i], v])));
}

describe.skipIf(!heeftDatabase)("programma en toernooien (database)", () => {
  let org: string;
  let beheerder: TestGebruiker;
  let db: SupabaseClient<Database>;
  let seizoen: Rij;

  beforeAll(async () => {
    org = (await maakOrganisatie("prog")).id;
    beheerder = await maakGebruiker("prog-beheerder");
    await maakLid(org, beheerder.id, "beheerder");
    db = beheerder.client as unknown as SupabaseClient<Database>;
    seizoen = await voegToe<Rij>("seizoen", { organisatie_id: org, naam: "2026-27", status: "actief" });
  }, 120_000);

  afterAll(async () => {
    await ruimOp([org].filter(Boolean), [beheerder].filter(Boolean).map((g) => g.id));
  }, 60_000);

  async function toernooi(naam: string, sjabloon: Parameters<typeof bouwStructuur>[0]) {
    const onderdeel = await voegToe<Rij>("onderdeel", { organisatie_id: org, seizoen_id: seizoen.id, naam, vorm: "toernooi" });
    const { structuur, fout } = bouwStructuur(sjabloon);
    expect(fout).toBeUndefined();
    expect(await maakToernooi(db, org, onderdeel.id, structuur!)).toEqual({ ok: "De opzet is aangemaakt." });
    const { data } = await db
      .from("fase")
      .select("id, type, volgorde, poule (id, naam, volgorde), bracket (id, naam)")
      .eq("onderdeel_id", onderdeel.id)
      .order("volgorde");
    return { onderdeel, fasen: data! };
  }

  it("WAC end-to-end: handmatige fase → ranglijst = v_bekerstand → Grote en Kleine beker", async () => {
    const wedstrijden = leesCsv("wac-beker-2026-27.csv");
    const verwacht = leesCsv("wac-bekerstand-2026-27.csv");
    const { fasen } = await toernooi("Beker", {
      sjabloon: "handmatig_knockouts",
      poules: 0,
      knockouts: [
        { naam: "Grote beker", van: 1, tot: 16 },
        { naam: "Kleine beker", van: 17, tot: 32 },
      ],
    });
    const [groep, ko] = fasen;
    expect([groep.type, ko.type]).toEqual(["handmatig", "knockout"]);

    // WAC-configuratie: alleen data (regelset), geen code.
    const { error: regelFout } = await db
      .from("fase")
      .update({ regelset: { rangschikking: "gemiddelde", tiebreakers: ["meeste_gespeeld", "doelsaldo", "doelpunten_voor", "loting"] } })
      .eq("id", groep.id);
    expect(regelFout).toBeNull();

    const namen = [...new Set(wedstrijden.flatMap((w) => [w.thuis, w.uit]))];
    const { data: teams } = await db
      .from("team")
      .insert(namen.map((naam) => ({ organisatie_id: org, naam })))
      .select("id, naam");
    const id = new Map(teams!.map((t) => [t.naam, t.id]));
    await db.from("inschrijving").insert(teams!.map((t) => ({ organisatie_id: org, poule_id: groep.poule[0].id, team_id: t.id })));

    const { data: rijen, error } = await db
      .from("wedstrijd")
      .insert(
        wedstrijden.map((w) => ({
          organisatie_id: org,
          fase_id: groep.id,
          poule_id: groep.poule[0].id,
          thuis_team_id: id.get(w.thuis)!,
          uit_team_id: id.get(w.uit)!,
          status: "gepland" as const,
        })),
      )
      .select("id, thuis_team_id, uit_team_id");
    expect(error).toBeNull();
    // De score komt uit events: eigen doelpunten (geen speler nodig), team = wie het doelpunt krijgt.
    const events = rijen!.flatMap((r, i) => [
      ...Array.from({ length: Number(wedstrijden[i].score_thuis) }, () => r.thuis_team_id!),
      ...Array.from({ length: Number(wedstrijden[i].score_uit) }, () => r.uit_team_id!),
    ].map((team_id) => ({ organisatie_id: org, wedstrijd_id: r.id, type: "eigen_doelpunt" as const, team_id })));
    expect((await db.from("wedstrijd_event").insert(events)).error).toBeNull();
    expect((await db.from("wedstrijd").update({ status: "bevestigd" }).eq("fase_id", groep.id)).error).toBeNull();

    const stand = await laadStand(db, groep.id);
    expect(stand!.open).toBe(0);
    expect(stand!.groepen).toHaveLength(1);
    expect(
      stand!.groepen[0].regels.map((r) => ({
        positie: String(r.positie),
        team_naam: r.naam,
        gespeeld: String(r.gespeeld),
        punten: String(r.punten),
        doelsaldo: String(r.saldo),
        doelpunten_voor: String(r.voor),
      })),
    ).toEqual(verwacht);

    // Doorstroming: 1–16 Grote beker, 17–32 Kleine beker, 33–35 vallen af.
    const res = await voerDoorstromingUit(db, org, groep.id, { ookMetOpenWedstrijden: false });
    expect(res).toEqual({ ok: "Grote beker: 15 wedstrijden aangemaakt als concept. Kleine beker: 15 wedstrijden aangemaakt als concept." });
    const { data: ko1 } = await db
      .from("wedstrijd")
      .select("bracket_id, ronde, slot, thuis_team_id, uit_team_id, status")
      .eq("fase_id", ko.id)
      .eq("ronde", 1)
      .eq("slot", 1);
    const grote = ko.bracket.find((b) => b.naam === "Grote beker")!.id;
    const kleine = ko.bracket.find((b) => b.naam === "Kleine beker")!.id;
    const naamVan = (team: string | null) => teams!.find((t) => t.id === team)?.naam;
    const eersteVan = (b: string) => ko1!.find((w) => w.bracket_id === b)!;
    expect([naamVan(eersteVan(grote).thuis_team_id), naamVan(eersteVan(grote).uit_team_id)]).toEqual([verwacht[0].team_naam, verwacht[15].team_naam]);
    expect([naamVan(eersteVan(kleine).thuis_team_id), naamVan(eersteVan(kleine).uit_team_id)]).toEqual([verwacht[16].team_naam, verwacht[31].team_naam]);
    expect(eersteVan(grote).status).toBe("concept");

    // Nog een keer doorstromen vervangt de (ongespeelde) boom, zonder dubbele wedstrijden.
    await voerDoorstromingUit(db, org, groep.id, { ookMetOpenWedstrijden: false });
    const { count } = await db.from("wedstrijd").select("id", { count: "exact", head: true }).eq("fase_id", ko.id);
    expect(count).toBe(30);
  }, 120_000);

  it("round-robin: concept over de speelmomenten, dan publiceren", async () => {
    const locatie = await voegToe<Rij>("locatie", { organisatie_id: org, naam: "Hal" });
    const veld = await voegToe<Rij>("veld", { organisatie_id: org, locatie_id: locatie.id, naam: "Veld 1", volgorde: 1 });
    // Vrijdag, twee starttijden op één veld: 2 wedstrijden per avond.
    await voegToe("speelmoment", { organisatie_id: org, seizoen_id: seizoen.id, weekdag: 5, starttijden: ["19:00", "20:00"], velden: [veld.id] });
    const { fasen } = await toernooi("Zomercup", { sjabloon: "poules_knockouts", poules: 2, knockouts: [{ naam: "Finaleronde", van: 1, tot: 2 }] });
    const poule = fasen[0];
    const { data: teams } = await db
      .from("team")
      .insert(["P1", "P2", "P3", "P4", "Q1", "Q2", "Q3"].map((naam) => ({ organisatie_id: org, naam })))
      .select("id, naam");
    const [pa, pb] = [...poule.poule].sort((a, b) => a.volgorde - b.volgorde);
    await db.from("inschrijving").insert(
      teams!.map((t) => ({ organisatie_id: org, team_id: t.id, poule_id: t.naam.startsWith("P") ? pa.id : pb.id })),
    );

    const res = await genereerProgramma(db, org, poule.id, { van: "2027-01-01" });
    expect(res).toMatchObject({ ok: "9 wedstrijden aangemaakt als concept.", nietGepland: 0 });
    const { data: concept } = await db.from("wedstrijd").select("datum, starttijd, thuis_team_id, uit_team_id, status").eq("fase_id", poule.id);
    expect(concept!.every((w) => w.status === "concept" && w.datum)).toBe(true);
    // Geen team twee keer op één avond, geen dubbel slot.
    const perAvond = new Map<string, string[]>();
    for (const w of concept!) perAvond.set(w.datum!, [...(perAvond.get(w.datum!) ?? []), w.thuis_team_id!, w.uit_team_id!]);
    for (const teamsOpAvond of perAvond.values()) expect(new Set(teamsOpAvond).size).toBe(teamsOpAvond.length);
    expect(new Set(concept!.map((w) => `${w.datum} ${w.starttijd}`)).size).toBe(9);

    // Opnieuw genereren vervangt het concept.
    await genereerProgramma(db, org, poule.id, { van: "2027-01-01" });
    const { count } = await db.from("wedstrijd").select("id", { count: "exact", head: true }).eq("fase_id", poule.id);
    expect(count).toBe(9);

    // Publiceren; daarna weigert opnieuw genereren.
    expect((await db.from("wedstrijd").update({ status: "gepland" }).eq("fase_id", poule.id).eq("status", "concept")).error).toBeNull();
    expect(await genereerProgramma(db, org, poule.id, { van: "2027-01-01" })).toMatchObject({ fout: expect.stringMatching(/al gepubliceerd/) });
  }, 120_000);

  it("knockout met byes en opnieuw maken; na een gespeelde wedstrijd niet meer", async () => {
    const { fasen } = await toernooi("Supercup", { sjabloon: "knockout", poules: 0, knockouts: [{ naam: "Supercup", van: 1, tot: 1 }] });
    const bracket = fasen[0].bracket[0].id;
    const { data: teams } = await db
      .from("team")
      .insert(["S1", "S2", "S3", "S4", "S5"].map((naam) => ({ organisatie_id: org, naam })))
      .select("id");
    const ids = teams!.map((t) => t.id);

    // 5 teams → boom van 8: 3 byes, dus 1 eerste-rondewedstrijd + 2 halve finales + finale.
    expect(await zetBoom(db, org, bracket, ids)).toEqual({ ok: "Supercup: 4 wedstrijden aangemaakt als concept." });
    expect(await zetBoom(db, org, bracket, ids.slice(0, 4))).toEqual({ ok: "Supercup: 3 wedstrijden aangemaakt als concept." });

    const { data: hf } = await db.from("wedstrijd").select("id").eq("bracket_id", bracket).eq("ronde", 1).limit(1).single();
    await serviceClient().from("wedstrijd").update({ status: "bezig" }).eq("id", hf!.id);
    expect(await zetBoom(db, org, bracket, ids)).toMatchObject({ fout: expect.stringMatching(/al gespeeld/) });
  }, 120_000);

  it("loting, een supercup en knockoutrondes op één avond", async () => {

    // Loting: 9 teams × 3 wedstrijden = 13 wedstrijden, nooit dubbel.
    const { fasen } = await toernooi("Lotingbeker", { sjabloon: "handmatig_knockouts", poules: 0, knockouts: [{ naam: "Lotingfinale", van: 1, tot: 4 }] });
    const [groep, ko] = fasen;
    const { data: teams } = await db
      .from("team")
      .insert(Array.from({ length: 9 }, (_, i) => ({ organisatie_id: org, naam: `L${i + 1}` })))
      .select("id");
    await db.from("inschrijving").insert(teams!.map((t) => ({ organisatie_id: org, team_id: t.id, poule_id: groep.poule[0].id })));
    expect(await lootProgramma(db, org, groep.id, { perTeam: 9, periode: null })).toMatchObject({ fout: expect.stringMatching(/hooguit 8/) });
    expect(await lootProgramma(db, org, groep.id, { perTeam: 3, periode: null, kans: vasteKans(5) })).toMatchObject({
      ok: "13 wedstrijden aangemaakt als concept.",
    });
    const { data: geloot } = await db.from("wedstrijd").select("thuis_team_id, uit_team_id, status, datum").eq("fase_id", groep.id);
    expect(geloot).toHaveLength(13);
    expect(new Set(geloot!.map((w) => [w.thuis_team_id, w.uit_team_id].sort().join("|"))).size).toBe(13);
    expect(geloot!.every((w) => w.status === "concept" && w.datum === null)).toBe(true);
    // Opnieuw loten vervangt; na publiceren niet meer.
    await lootProgramma(db, org, groep.id, { perTeam: 2, periode: null });
    expect((await db.from("wedstrijd").select("id").eq("fase_id", groep.id)).data).toHaveLength(9);
    await db.from("wedstrijd").update({ status: "gepland" }).eq("fase_id", groep.id);
    expect(await lootProgramma(db, org, groep.id, { perTeam: 2, periode: null })).toMatchObject({ fout: expect.stringMatching(/gepubliceerd/) });

    // Knockout van 4: halve finales en finale op dezelfde avond, de finale na de halve finales.
    const locatie = await voegToe<Rij>("locatie", { organisatie_id: org, naam: "Bekerhal" });
    const veld = await voegToe<Rij>("veld", { organisatie_id: org, locatie_id: locatie.id, naam: "Zaal", volgorde: 1 });
    await voegToe("speelmoment", { organisatie_id: org, seizoen_id: seizoen.id, datum: "2027-05-14", starttijden: ["19:00", "20:00", "21:00"], velden: [veld.id] });
    // Supercup: alleen knockout met twee teams is één wedstrijd.
    const supercup = await toernooi("Supercup 2", { sjabloon: "knockout", poules: 0, knockouts: [], standaardNaam: "Supercup 2" });
    expect(await zetBoom(db, org, supercup.fasen[0].bracket[0].id, teams!.slice(0, 2).map((t) => t.id))).toEqual({
      ok: "Supercup 2: 1 wedstrijd aangemaakt als concept.",
    });

    const bracket = ko.bracket[0].id;
    await zetBoom(db, org, bracket, teams!.slice(0, 4).map((t) => t.id));
    const res = await planKnockoutRondes(db, bracket, new Map([[1, "2027-05-14"], [2, "2027-05-14"]]));
    expect(res).toMatchObject({ ok: "Lotingfinale: 3 wedstrijden ingepland.", zonderTijd: 0 });
    const { data: boom } = await db.from("wedstrijd").select("ronde, datum, starttijd").eq("bracket_id", bracket);
    const halve = boom!.filter((w) => w.ronde === 1).map((w) => w.starttijd!.slice(0, 5)).sort();
    const finale = boom!.find((w) => w.ronde === 2)!;
    expect(boom!.every((w) => w.datum === "2027-05-14")).toBe(true);
    expect(halve).toHaveLength(2);
    expect(halve.every((t) => t !== null)).toBe(true);
    expect(finale.starttijd!.slice(0, 5) > halve[1]).toBe(true);
  }, 120_000);

  it("competitie: eerste speeldag, datums zonder en toernooiavonden overslaan; verplaatsen en ruilen", async () => {
    // De Zomercup (toernooi) speelt op de vrijdagen in januari; de competitie slaat die over.
    const { onderdeel, fasen } = await toernooi("Competitie", { sjabloon: "competitie", poules: ["1e klasse"], knockouts: [] });
    expect((await db.from("onderdeel").select("vorm").eq("id", onderdeel.id).single()).data).toEqual({ vorm: "competitie" });
    const { data: teams } = await db
      .from("team")
      .insert(["C1", "C2", "C3", "C4"].map((naam) => ({ organisatie_id: org, naam })))
      .select("id");
    await db.from("inschrijving").insert(teams!.map((t) => ({ organisatie_id: org, team_id: t.id, poule_id: fasen[0].poule[0].id })));
    expect(await genereerProgramma(db, org, fasen[0].id, { van: "2027-01-01", zonder: ["2027-02-12"] })).toMatchObject({ nietGepland: 0 });
    const { data: programma } = await db
      .from("wedstrijd")
      .select("id, datum, starttijd, veld_id, thuis_team_id, uit_team_id")
      .eq("fase_id", fasen[0].id)
      .order("datum")
      .order("starttijd");
    expect([...new Set(programma!.map((w) => w.datum))]).toEqual(["2027-02-05", "2027-02-19", "2027-02-26"]);

    const naam = (t: string) => t;
    const [a, b] = programma!; // allebei op 5 februari, 19:00 en 20:00
    const veld = a.veld_id!;
    // Naar een andere avond waar de teams al spelen: geweigerd.
    expect(await verplaatsWedstrijd(db, a.id, { datum: "2027-02-19", starttijd: "20:00", veldId: veld }, naam)).toMatchObject({
      fout: expect.stringMatching(/speelt die dag al|op de oude dag al/),
    });
    // Op dezelfde avond ruilen.
    expect(await verplaatsWedstrijd(db, a.id, { datum: "2027-02-05", starttijd: "20:00", veldId: veld }, naam)).toEqual({ ok: "De wedstrijden zijn van plek geruild." });
    const tijden = await db.from("wedstrijd").select("id, starttijd").in("id", [a.id, b.id]);
    expect(Object.fromEntries(tijden.data!.map((w) => [w.id, w.starttijd!.slice(0, 5)]))).toEqual({ [a.id]: "20:00", [b.id]: "19:00" });
    // Naar een vrije avond: verplaatst.
    expect(await verplaatsWedstrijd(db, a.id, { datum: "2027-02-12", starttijd: "19:00", veldId: veld }, naam)).toEqual({ ok: "De wedstrijd is verplaatst." });

    // Een hele avond: alleen naar een avond zonder wedstrijden; de vrijdag na de laatste ronde wordt voorgesteld.
    const avond = await speeldagVerplaatsen(db, fasen[0].id, "2027-02-19", "2027-01-01");
    expect(avond.verplaatsbaar).toHaveLength(2);
    expect(avond.keuzes).toEqual([{ datum: expect.any(String), soort: "na_laatste" }]); // andere onderdelen spelen tot in mei
    expect(await verplaatsSpeeldag(db, fasen[0].id, "2027-02-19", "2027-02-26")).toEqual({ fout: "Op die datum staan al wedstrijden. Kies een vrije dag." });
    await db.from("wedstrijd").update({ status: "uitgesteld" }).eq("fase_id", fasen[0].id).eq("datum", "2027-02-19");
    expect(await verplaatsSpeeldag(db, fasen[0].id, "2027-02-19", "2027-03-05")).toEqual({ ok: "2 wedstrijden verplaatst." });
    const { data: verplaatst } = await db.from("wedstrijd").select("datum, status").eq("fase_id", fasen[0].id).eq("datum", "2027-03-05");
    expect(verplaatst).toEqual([
      { datum: "2027-03-05", status: "gepland" },
      { datum: "2027-03-05", status: "gepland" },
    ]);
  }, 120_000);

  it("speelschema: gekozen speeldagen voor de beker, de competitie slaat die over (een supercup niet); inplannen na de loting", async () => {
    const s2 = await voegToe<Rij>("seizoen", { organisatie_id: org, naam: "2027-28", status: "concept" });
    const hal = await voegToe<Rij>("locatie", { organisatie_id: org, naam: "Hal 2028" });
    const veld = await voegToe<Rij>("veld", { organisatie_id: org, locatie_id: hal.id, naam: "Veld", volgorde: 1 });
    await voegToe("speelmoment", { organisatie_id: org, seizoen_id: s2.id, weekdag: 5, starttijden: ["19:00", "20:00", "21:00"], velden: [veld.id] });
    const maak = async (naam: string, vorm: string, sjabloon: Parameters<typeof bouwStructuur>[0]) => {
      const o = await voegToe<Rij>("onderdeel", { organisatie_id: org, seizoen_id: s2.id, naam, vorm });
      expect(await maakToernooi(db, org, o.id, bouwStructuur(sjabloon).structuur!)).toEqual({ ok: "De opzet is aangemaakt." });
      return (await db.from("fase").select("id, poule (id), bracket (id)").eq("onderdeel_id", o.id).order("volgorde")).data!;
    };
    const { data: ploegen } = await db
      .from("team")
      .insert(["S1", "S2", "S3", "S4"].map((naam) => ({ organisatie_id: org, naam })))
      .select("id");
    const ids = ploegen!.map((t) => t.id);

    // Beker op twee gekozen speeldagen; supercup op de eerste vrijdag.
    const [groep] = await maak("Beker 28", "toernooi", { sjabloon: "handmatig_knockouts", poules: 0, knockouts: [{ naam: "Bekerfinale 28", van: 1, tot: 2 }] });
    await db.from("fase").update({ regelset: { planning: { schema: "data", datums: ["2027-09-10", "2027-09-24"] } } }).eq("id", groep.id);
    await db.from("inschrijving").insert(ids.map((team_id) => ({ organisatie_id: org, team_id, poule_id: groep.poule[0].id })));
    const [supercup] = await maak("Supercup 28", "toernooi", { sjabloon: "knockout", poules: 0, knockouts: [], standaardNaam: "Supercup 28" });
    await zetBoom(db, org, supercup.bracket[0].id, ids.slice(0, 2));
    await db.from("wedstrijd").update({ datum: "2027-09-03", starttijd: "19:00", veld_id: veld.id }).eq("fase_id", supercup.id);

    // Competitie: wekelijks vanaf 3 september. De supercup neemt alleen een tijdslot in; de bekerdagen worden overgeslagen.
    const [competitie] = await maak("Competitie 28", "competitie", { sjabloon: "competitie", poules: 1, knockouts: [] });
    await db.from("inschrijving").insert(ids.map((team_id) => ({ organisatie_id: org, team_id, poule_id: competitie.poule[0].id })));
    expect(await competitieOverslaat(db, competitie.id)).toEqual(["2027-09-10", "2027-09-24"]);
    expect(await genereerProgramma(db, org, competitie.id, { van: "2027-09-03" })).toMatchObject({ nietGepland: 0 });
    const { data: comp } = await db.from("wedstrijd").select("datum, starttijd").eq("fase_id", competitie.id);
    expect([...new Set(comp!.map((w) => w.datum))].sort()).toEqual(["2027-09-03", "2027-09-17", "2027-10-01"]);
    expect(comp!.filter((w) => w.datum === "2027-09-03").every((w) => w.starttijd!.slice(0, 5) !== "19:00")).toBe(true);

    // Loting zonder speelschema: geen datums; daarna inplannen op de speeldagen met dezelfde paringen.
    await lootProgramma(db, org, groep.id, { perTeam: 2, periode: null, kans: vasteKans(3) });
    const voor = (await db.from("wedstrijd").select("thuis_team_id, uit_team_id, datum").eq("fase_id", groep.id)).data!;
    expect(voor.every((w) => w.datum === null)).toBe(true);
    expect(await herplanConcept(db, org, groep.id, { datums: ["2027-09-10", "2027-09-24"] })).toMatchObject({ ok: "4 wedstrijden opnieuw ingepland.", nietGepland: 0 });
    const na = (await db.from("wedstrijd").select("thuis_team_id, uit_team_id, datum").eq("fase_id", groep.id)).data!;
    const paar = (w: { thuis_team_id: string | null; uit_team_id: string | null }) => [w.thuis_team_id, w.uit_team_id].sort().join("|");
    expect(new Set(na.map(paar))).toEqual(new Set(voor.map(paar)));
    expect(new Set(na.map((w) => w.datum))).toEqual(new Set(["2027-09-10", "2027-09-24"]));

    // Speelt de beker naast de competitie, dan slaat de competitie niets over.
    await db.from("fase").update({ regelset: { planning: { schema: "data", datums: ["2027-09-10", "2027-09-24"], geen_competitie: false } } }).eq("id", groep.id);
    expect(await competitieOverslaat(db, competitie.id)).toEqual([]);
  }, 120_000);
});

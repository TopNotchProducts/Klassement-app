// Knockout in de database: winnaar stroomt door, bevestigen vereist een winnaar,
// en een gespeelde vervolgwedstrijd verandert niet stilletjes. Als scheidsrechter (RLS).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  heeftDatabase,
  maakGebruiker,
  maakLid,
  maakOrganisatie,
  ruimOp,
  serviceClient,
  voegToe,
  vulOrganisatie,
  type TestGebruiker,
} from "./helpers/supabase";

type Data = Awaited<ReturnType<typeof vulOrganisatie>>;
type Rij = { id: string } & Record<string, unknown>;

describe.skipIf(!heeftDatabase)("knockout-doorstroming", () => {
  let org: string;
  let d: Data;
  let scheids: TestGebruiker;
  let beheerder: TestGebruiker;
  const teams: Rij[] = [];

  beforeAll(async () => {
    org = (await maakOrganisatie("ko")).id;
    d = await vulOrganisatie(org);
    scheids = await maakGebruiker("ko-scheids");
    beheerder = await maakGebruiker("ko-beheerder");
    await maakLid(org, scheids.id, "scheidsrechter");
    await maakLid(org, beheerder.id, "beheerder");
    for (const naam of ["KO1", "KO2", "KO3", "KO4"]) teams.push(await voegToe<Rij>("team", { organisatie_id: org, naam }));
  }, 120_000);

  afterAll(async () => {
    await ruimOp([org].filter(Boolean), [scheids, beheerder].filter(Boolean).map((g) => g.id));
  }, 60_000);

  /** Halve finales + finale, gekoppeld. */
  async function boom() {
    const basis = { organisatie_id: org, fase_id: d.koFase.id, bracket_id: d.bracket.id, status: "gepland" };
    const finale = await voegToe<Rij>("wedstrijd", { ...basis, ronde: 2, slot: 1 });
    const hf1 = await voegToe<Rij>("wedstrijd", {
      ...basis, ronde: 1, slot: 1, thuis_team_id: teams[0].id, uit_team_id: teams[3].id,
      winnaar_naar_wedstrijd_id: finale.id, winnaar_naar_slot: "thuis",
    });
    const hf2 = await voegToe<Rij>("wedstrijd", {
      ...basis, ronde: 1, slot: 2, thuis_team_id: teams[1].id, uit_team_id: teams[2].id,
      winnaar_naar_wedstrijd_id: finale.id, winnaar_naar_slot: "uit",
    });
    return { finale, hf1, hf2 };
  }

  const goal = (wedstrijd: string, team: string) =>
    scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: wedstrijd, type: "eigen_doelpunt", team_id: team });
  const bevestig = (wedstrijd: string) => scheids.client.from("wedstrijd").update({ status: "bevestigd" }).eq("id", wedstrijd);
  const finaleTeams = async (id: string) =>
    (await serviceClient().from("wedstrijd").select("thuis_team_id, uit_team_id").eq("id", id).single()).data!;

  it("de winnaar schuift door na bevestigen (door de scheidsrechter)", async () => {
    const { finale, hf1 } = await boom();
    // eigen doelpunt-type zonder speler, zodat geen selectie nodig is
    await scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: hf1.id, type: "eigen_doelpunt", team_id: teams[3].id });
    expect((await bevestig(hf1.id)).error).toBeNull();
    expect((await finaleTeams(finale.id)).thuis_team_id).toBe(teams[3].id);

    // terug naar bezig: de plek in de finale wordt weer leeg
    expect((await scheids.client.from("wedstrijd").update({ status: "bezig" }).eq("id", hf1.id)).error).toBeNull();
    expect((await finaleTeams(finale.id)).thuis_team_id).toBeNull();
  });

  it("bij gelijkspel kan bevestigen pas met een winnaar na strafschoppen", async () => {
    const { finale, hf2 } = await boom();
    const zonder = await bevestig(hf2.id);
    expect(zonder.error?.message).toMatch(/strafschoppen/);

    await scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: hf2.id, type: "eigen_doelpunt", team_id: teams[1].id });
    await scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: hf2.id, type: "eigen_doelpunt", team_id: teams[2].id });
    expect((await scheids.client.from("wedstrijd_uitslag").update({ winnaar_na_strafschoppen_team_id: teams[2].id }).eq("wedstrijd_id", hf2.id)).error).toBeNull();
    expect((await bevestig(hf2.id)).error).toBeNull();
    expect((await finaleTeams(finale.id)).uit_team_id).toBe(teams[2].id);
  });

  it("een finale zonder bekende teams kan niet bevestigd worden", async () => {
    const { finale } = await boom();
    expect((await bevestig(finale.id)).error?.message).toMatch(/beide teams/);
  });

  it("een uitslag wijzigen nadat de vervolgwedstrijd begonnen is, wordt geweigerd", async () => {
    const { finale, hf1, hf2 } = await boom();
    await scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: hf1.id, type: "eigen_doelpunt", team_id: teams[0].id });
    await bevestig(hf1.id);
    await scheids.client.from("wedstrijd_event").insert({ organisatie_id: org, wedstrijd_id: hf2.id, type: "eigen_doelpunt", team_id: teams[1].id });
    await bevestig(hf2.id);
    expect(await finaleTeams(finale.id)).toEqual({ thuis_team_id: teams[0].id, uit_team_id: teams[1].id });
    await scheids.client.from("wedstrijd").update({ status: "bezig" }).eq("id", finale.id);

    // nu een tegendoelpunt in de halve finale: de stand wordt 1-1 → winnaar verdwijnt → geweigerd
    const fout = await goal(hf1.id, teams[3].id);
    expect(fout.error?.message).toMatch(/volgende wedstrijd is al begonnen/);
    expect((await finaleTeams(finale.id)).thuis_team_id).toBe(teams[0].id);
  });

  it("concept-wedstrijden zijn niet te wijzigen door een scheidsrechter", async () => {
    const w = await voegToe<Rij>("wedstrijd", {
      organisatie_id: org, fase_id: d.fase.id, poule_id: d.poule.id, status: "concept",
      thuis_team_id: d.team.id, uit_team_id: d.teamUit.id,
    });
    // Sinds 2026-12-23 ziet een scheidsrechter conceptwedstrijden niet eens (RLS); de trigger blijft als vangnet.
    const poging = await scheids.client.from("wedstrijd").update({ status: "bezig" }).eq("id", w.id).select("id");
    expect(poging.error?.message ?? "").toMatch(/afgelasten, uitstellen of staken|^$/);
    expect(poging.data ?? []).toHaveLength(0);
    expect((await serviceClient().from("wedstrijd").select("status").eq("id", w.id).single()).data?.status).toBe("concept");
    const publiceren = await beheerder.client.from("wedstrijd").update({ status: "gepland" }).eq("id", w.id);
    expect(publiceren.error).toBeNull();
  });
});

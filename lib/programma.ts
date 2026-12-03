// Databasebewerkingen voor programma en toernooien: gedeeld door de server actions en
// de databasetests. Werkt met de client van de aanroeper, dus RLS geldt gewoon.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/database.types";
import { bepaalDoorstroming } from "./doorstroming";
import { foutmelding } from "./fouten";
import { bouwKnockout, planKnockout } from "./knockout";
import { lootWedstrijden } from "./loting";
import { plan, roundRobin, slots, slotSleutel, type Speelmoment, type TePlannen } from "./roundrobin";
import type { Structuur } from "./sjabloon";
import { laadStand } from "./stand";

type Client = SupabaseClient<Database>;
type Resultaat = { fout: string } | { ok: string };

/** Fasen, poules, brackets en doorstroomregels van een sjabloon in één keer aanmaken. */
export async function maakToernooi(supabase: Client, organisatieId: string, onderdeelId: string, structuur: Structuur): Promise<Resultaat> {
  const { count } = await supabase.from("fase").select("id", { count: "exact", head: true }).eq("onderdeel_id", onderdeelId);
  if ((count ?? 0) > 0) return { fout: "Dit toernooi heeft al een opzet. Verwijder die eerst." };

  const faseIds = structuur.fasen.map(() => crypto.randomUUID());
  const bracketIds = structuur.fasen.map((f) => f.brackets.map(() => crypto.randomUUID()));
  const stappen = [
    () =>
      supabase.from("fase").insert(
        structuur.fasen.map((f, i) => ({
          id: faseIds[i],
          organisatie_id: organisatieId,
          onderdeel_id: onderdeelId,
          volgorde: i,
          type: f.type,
          ranglijst: f.ranglijst,
          regelset: f.regelset,
        })),
      ),
    () =>
      supabase.from("poule").insert(
        structuur.fasen.flatMap((f, i) =>
          f.poules.map((naam, volgorde) => ({ organisatie_id: organisatieId, fase_id: faseIds[i], naam, volgorde })),
        ),
      ),
    () =>
      supabase.from("bracket").insert(
        structuur.fasen.flatMap((f, i) =>
          f.brackets.map((naam, b) => ({ id: bracketIds[i][b], organisatie_id: organisatieId, fase_id: faseIds[i], naam })),
        ),
      ),
    () =>
      supabase.from("doorstroomregel").insert(
        structuur.doorstroom.map((d) => ({
          organisatie_id: organisatieId,
          van_fase_id: faseIds[d.vanFase],
          positie_van: d.van,
          positie_tot: d.tot,
          naar_bracket_id: bracketIds[d.naarFase][d.naarBracket],
        })),
      ),
    () =>
      structuur.losseWedstrijd
        ? supabase.from("wedstrijd").insert({
            organisatie_id: organisatieId,
            fase_id: faseIds[0],
            bracket_id: bracketIds[0][0],
            ronde: 1,
            slot: 1,
            status: "concept" as const,
          })
        : Promise.resolve({ error: null }),
  ];
  for (const stap of stappen) {
    const { error } = await stap();
    if (error) {
      // Opruimen: poules, brackets, doorstroomregels en wedstrijden gaan mee met de fase (cascade).
      await supabase.from("fase").delete().in("id", faseIds);
      return { fout: foutmelding(error) };
    }
  }
  return { ok: "De opzet is aangemaakt." };
}

/** Speelmomenten en bezette slots van het seizoen waartoe een fase hoort. */
async function seizoenPlanning(supabase: Client, faseId: string) {
  const { data: fase } = await supabase.from("fase").select("onderdeel (seizoen_id)").eq("id", faseId).single();
  const seizoenId = (Array.isArray(fase?.onderdeel) ? fase.onderdeel[0] : fase?.onderdeel)?.seizoen_id;
  const [{ data: momenten }, { data: onderdelen }] = await Promise.all([
    supabase.from("speelmoment").select("weekdag, datum, starttijden, velden").eq("seizoen_id", seizoenId!),
    supabase.from("onderdeel").select("fase (id)").eq("seizoen_id", seizoenId!),
  ]);
  const faseIds = (onderdelen ?? []).flatMap((o) => o.fase.map((f) => f.id));
  const { data: gepland } = await supabase
    .from("wedstrijd")
    .select("id, fase_id, status, datum, starttijd, veld_id")
    .in("fase_id", faseIds)
    .not("datum", "is", null);
  return { momenten: (momenten ?? []) as Speelmoment[], gepland: gepland ?? [] };
}

/**
 * Round-robin voor alle poules van een fase, ingepland over de speelmomenten van het
 * seizoen tussen `van` en `tot`. Alles komt als concept; een bestaand concept wordt vervangen.
 */
export async function genereerProgramma(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  periode: { van: string; tot: string },
): Promise<Resultaat & { nietGepland?: number }> {
  const { data: fase } = await supabase
    .from("fase")
    .select("id, type, regelset, poule (id, naam, volgorde, inschrijving (team_id, team (naam)))")
    .eq("id", faseId)
    .single();
  if (!fase || fase.type !== "poule") return { fout: "Een programma genereren kan alleen voor een poulefase." };

  const { count: gepubliceerd } = await supabase
    .from("wedstrijd")
    .select("id", { count: "exact", head: true })
    .eq("fase_id", faseId)
    .neq("status", "concept");
  if ((gepubliceerd ?? 0) > 0) {
    return { fout: "Het programma is al gepubliceerd. Pas losse wedstrijden aan in plaats van opnieuw te genereren." };
  }

  const keer = Number((fase.regelset as { keer_tegen_elkaar?: number })?.keer_tegen_elkaar ?? 1) || 1;
  const teNemen: (TePlannen & { pouleId: string })[] = [];
  for (const p of [...fase.poule].sort((a, b) => a.volgorde - b.volgorde)) {
    const teams = p.inschrijving
      .map((i) => ({ id: i.team_id, naam: (Array.isArray(i.team) ? i.team[0] : i.team)?.naam ?? "" }))
      .sort((a, b) => a.naam.localeCompare(b.naam, "nl"))
      .map((t) => t.id);
    roundRobin(teams, keer).forEach((paring, i) => teNemen.push({ ...paring, sleutel: `${p.id}:${i}`, pouleId: p.id }));
  }
  if (teNemen.length === 0) return { fout: "Deel eerst teams in: er zijn geen poules met minstens twee teams." };

  return schrijfConcept(supabase, organisatieId, faseId, teNemen, periode);
}

/**
 * Plant wedstrijden over de vrije speelmomenten van het seizoen (`periode`, of geen datum als die
 * ontbreekt) en vervangt het concept van de fase door deze wedstrijden.
 */
async function schrijfConcept(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  teNemen: (TePlannen & { pouleId: string })[],
  periode: { van: string; tot: string } | null,
): Promise<Resultaat & { nietGepland?: number }> {
  let planning: { gepland: (TePlannen & { datum: string; starttijd: string; veldId: string })[]; nietGepland: TePlannen[] } = {
    gepland: [],
    nietGepland: teNemen,
  };
  if (periode) {
    const { momenten, gepland } = await seizoenPlanning(supabase, faseId);
    const bezet = new Set(
      gepland
        .filter((w) => !(w.fase_id === faseId && w.status === "concept") && w.starttijd && w.veld_id)
        .map((w) => slotSleutel({ datum: w.datum!, starttijd: w.starttijd!.slice(0, 5), veldId: w.veld_id! })),
    );
    planning = plan(teNemen, slots(momenten, periode.van, periode.tot, bezet));
  }
  const pouleVan = new Map(teNemen.map((w) => [w.sleutel, w.pouleId]));

  const { error: weg } = await supabase.from("wedstrijd").delete().eq("fase_id", faseId).eq("status", "concept");
  if (weg) return { fout: foutmelding(weg) };
  const rijen = [
    ...planning.gepland.map((w) => ({ ...w, veld: w.veldId as string | null })),
    ...planning.nietGepland.map((w) => ({ ...w, datum: null, starttijd: null, veld: null })),
  ].map((w) => ({
    organisatie_id: organisatieId,
    fase_id: faseId,
    poule_id: pouleVan.get(w.sleutel)!,
    ronde: w.ronde,
    thuis_team_id: w.thuis,
    uit_team_id: w.uit,
    datum: w.datum,
    starttijd: w.starttijd,
    veld_id: w.veld,
    status: "concept" as const,
  }));
  const { error } = await supabase.from("wedstrijd").insert(rijen);
  if (error) return { fout: foutmelding(error) };
  return { ok: `${rijen.length} wedstrijden aangemaakt als concept.`, nietGepland: periode ? planning.nietGepland.length : 0 };
}

/**
 * Loting voor een fase met losse wedstrijden: elk ingeschreven team krijgt `perTeam` willekeurige
 * tegenstanders (nooit dubbel). Vervangt het concept; kan niet meer als er al gepubliceerd is.
 */
export async function lootProgramma(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  opties: { perTeam: number; periode: { van: string; tot: string } | null; kans?: () => number },
): Promise<Resultaat & { nietGepland?: number }> {
  const { data: fase } = await supabase.from("fase").select("id, type, poule (id, inschrijving (team_id))").eq("id", faseId).single();
  if (!fase || fase.type !== "handmatig") return { fout: "Loten kan alleen bij een fase met losse wedstrijden." };
  const { count: gepubliceerd } = await supabase
    .from("wedstrijd")
    .select("id", { count: "exact", head: true })
    .eq("fase_id", faseId)
    .neq("status", "concept");
  if ((gepubliceerd ?? 0) > 0) return { fout: "Er zijn al wedstrijden gepubliceerd. Voeg losse wedstrijden toe in plaats van opnieuw te loten." };
  const poule = fase.poule[0];
  const teams = (poule?.inschrijving ?? []).map((i) => i.team_id).sort();
  if (!poule || teams.length < 2) return { fout: "Kies eerst bij Teams welke teams meedoen (minstens twee)." };
  if (!Number.isInteger(opties.perTeam) || opties.perTeam < 1) return { fout: "Kies hoeveel wedstrijden elk team speelt." };
  if (opties.perTeam > teams.length - 1) {
    return { fout: `Met ${teams.length} teams kan elk team hooguit ${teams.length - 1} verschillende tegenstanders hebben.` };
  }
  const paringen = lootWedstrijden(teams, opties.perTeam, opties.kans);
  return schrijfConcept(
    supabase,
    organisatieId,
    faseId,
    paringen.map((p, i) => ({ ...p, sleutel: String(i), pouleId: poule.id })),
    opties.periode,
  );
}

/** Rondes van een knockout inplannen: per ronde een datum; tijden en velden uit de speelmomenten. */
export async function planKnockoutRondes(
  supabase: Client,
  bracketId: string,
  datumPerRonde: Map<number, string>,
): Promise<Resultaat & { zonderTijd?: number }> {
  const { data: bracket } = await supabase.from("bracket").select("id, fase_id, naam").eq("id", bracketId).single();
  if (!bracket) return { fout: "Knockout niet gevonden." };
  const { data: wedstrijden } = await supabase.from("wedstrijd").select("id, ronde, slot, status").eq("bracket_id", bracketId);
  const open = (wedstrijden ?? []).filter((w) => ["concept", "gepland", "uitgesteld"].includes(w.status));
  if (open.length === 0) return { fout: "Er zijn geen wedstrijden meer om in te plannen." };

  const { momenten, gepland } = await seizoenPlanning(supabase, bracket.fase_id);
  const eigen = new Set(open.map((w) => w.id));
  const bezet = new Set(
    gepland
      .filter((w) => w.starttijd && w.veld_id && !eigen.has(w.id))
      .map((w) => slotSleutel({ datum: w.datum!, starttijd: w.starttijd!.slice(0, 5), veldId: w.veld_id! })),
  );
  const datums = [...datumPerRonde.values()].sort();
  if (datums.length === 0) return { fout: "Kies voor minstens één ronde een datum." };
  const beschikbaar = slots(momenten, datums[0], datums[datums.length - 1], bezet);
  const plannen = planKnockout(
    open.map((w) => ({ id: w.id, ronde: w.ronde ?? 1, slot: w.slot })),
    datumPerRonde,
    beschikbaar,
  );
  for (const p of plannen) {
    const { error } = await supabase
      .from("wedstrijd")
      .update({ datum: p.datum, starttijd: p.starttijd, veld_id: p.veldId })
      .eq("id", p.id);
    if (error) return { fout: foutmelding(error) };
  }
  return { ok: `${bracket.naam}: ${plannen.length} wedstrijden ingepland.`, zonderTijd: plannen.filter((p) => !p.starttijd).length };
}

/** Een knockoutboom in een bracket zetten (teams in seedvolgorde). Vervangt een boom die nog niet begonnen is. */
export async function zetBoom(supabase: Client, organisatieId: string, bracketId: string, teamIds: string[]): Promise<Resultaat> {
  if (teamIds.length < 2) return { fout: "Er zijn minstens twee teams nodig voor een knockout." };
  const { data: bracket } = await supabase.from("bracket").select("id, fase_id, naam").eq("id", bracketId).single();
  if (!bracket) return { fout: "Knockout niet gevonden." };
  const { data: bestaand } = await supabase.from("wedstrijd").select("id, status").eq("bracket_id", bracketId);
  if ((bestaand ?? []).some((w) => !["concept", "gepland"].includes(w.status))) {
    return { fout: `In ${bracket.naam} is al gespeeld; de boom kan niet meer opnieuw worden gemaakt. Pas losse wedstrijden aan.` };
  }
  if ((bestaand ?? []).length > 0) {
    const { error } = await supabase.from("wedstrijd").delete().eq("bracket_id", bracketId);
    if (error) return { fout: foutmelding(error) };
  }

  const boom = bouwKnockout(teamIds);
  const ids = new Map(boom.map((w) => [w.sleutel, crypto.randomUUID()]));
  // Bij byes vervallen alleen eerste-rondewedstrijden; elke winnaar_naar bestaat dus.
  const { error } = await supabase.from("wedstrijd").insert(
    boom.map((w) => ({
      id: ids.get(w.sleutel)!,
      organisatie_id: organisatieId,
      fase_id: bracket.fase_id,
      bracket_id: bracketId,
      ronde: w.ronde,
      slot: w.slot,
      thuis_team_id: w.thuis,
      uit_team_id: w.uit,
      status: "concept" as const,
      winnaar_naar_wedstrijd_id: w.winnaarNaar ? ids.get(w.winnaarNaar.sleutel)! : null,
      winnaar_naar_slot: w.winnaarNaar?.slot ?? null,
    })),
  );
  if (error) return { fout: foutmelding(error) };
  return { ok: `${bracket.naam}: ${boom.length} wedstrijden aangemaakt als concept.` };
}

/** Doorstroming van een fase: de ranglijst gaat volgens de doorstroomregels naar de knockouts (of poules). */
export async function voerDoorstromingUit(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  opties: { ookMetOpenWedstrijden: boolean },
): Promise<Resultaat> {
  const stand = await laadStand(supabase, faseId);
  if (!stand) return { fout: "Fase niet gevonden." };
  if (stand.open > 0 && !opties.ookMetOpenWedstrijden) {
    return { fout: `Er ${stand.open === 1 ? "is nog 1 wedstrijd" : `zijn nog ${stand.open} wedstrijden`} niet bevestigd. Vink aan dat je toch wilt doorgaan.` };
  }
  const { data: regels } = await supabase
    .from("doorstroomregel")
    .select("id, positie_van, positie_tot, naar_bracket_id, naar_poule_id, bracket (naam), poule (naam)")
    .eq("van_fase_id", faseId)
    .order("positie_van");
  if (!regels?.length) return { fout: "Deze fase heeft geen doorstroomregels." };

  const naam = (x: { naam: string } | { naam: string }[] | null) => (Array.isArray(x) ? x[0]?.naam : x?.naam) ?? "?";
  const uitkomst = bepaalDoorstroming(
    stand.groepen,
    regels.map((r) => ({ id: r.id, van: r.positie_van, tot: r.positie_tot, naar: naam(r.bracket ?? r.poule) })),
  );
  const blokkades = uitkomst.flatMap((u) => u.blokkades);
  if (blokkades.length > 0) return { fout: blokkades[0] };

  const gelukt: string[] = [];
  for (const [i, r] of regels.entries()) {
    const teams = uitkomst[i].teams.map((t) => t.teamId);
    if (r.naar_bracket_id) {
      const res = await zetBoom(supabase, organisatieId, r.naar_bracket_id, teams);
      if ("fout" in res) return { fout: gelukt.length ? `${gelukt.join(" ")} Daarna ging het mis: ${res.fout}` : res.fout };
      gelukt.push(res.ok);
    } else if (r.naar_poule_id) {
      const { error } = await supabase
        .from("inschrijving")
        .upsert(teams.map((team_id) => ({ organisatie_id: organisatieId, poule_id: r.naar_poule_id!, team_id })), {
          onConflict: "poule_id,team_id",
          ignoreDuplicates: true,
        });
      if (error) return { fout: foutmelding(error) };
      gelukt.push(`${teams.length} teams naar ${naam(r.poule)}.`);
    }
  }
  return { ok: gelukt.join(" ") };
}

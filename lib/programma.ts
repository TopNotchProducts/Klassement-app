// Databasebewerkingen voor programma en toernooien: gedeeld door de server actions en
// de databasetests. Werkt met de client van de aanroeper, dus RLS geldt gewoon.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/database.types";
import { bepaalDoorstroming } from "./doorstroming";
import { foutmelding } from "./fouten";
import { bouwKnockout, planKnockout } from "./knockout";
import { lootWedstrijden, lotingVerslag, type LotingModus } from "./loting";
import { plan, plusDagen, roundRobin, slots, slotSleutel, type Speelmoment, type TePlannen } from "./roundrobin";
import type { Structuur } from "./sjabloon";
import { laadStand } from "./stand";
import { aantal } from "./tekst";
import { leesRegelset } from "./regelset";
import { controleerVerplaatsing, vrijeAvonden, type Doel, type PlanWedstrijd } from "./verplaatsen";

type Client = SupabaseClient<Database>;
type Resultaat = { fout: string } | { ok: string };

/** Fasen, poules, brackets en doorstroomregels van een sjabloon in één keer aanmaken (en de vorm van het onderdeel zetten). */
export async function maakToernooi(supabase: Client, organisatieId: string, onderdeelId: string, structuur: Structuur): Promise<Resultaat> {
  const { count } = await supabase.from("fase").select("id", { count: "exact", head: true }).eq("onderdeel_id", onderdeelId);
  if ((count ?? 0) > 0) return { fout: "Dit onderdeel heeft al een opzet. Verwijder die eerst." };

  const faseIds = structuur.fasen.map(() => crypto.randomUUID());
  const bracketIds = structuur.fasen.map((f) => f.brackets.map(() => crypto.randomUUID()));
  const stappen = [
    () => supabase.from("onderdeel").update({ vorm: structuur.vorm }).eq("id", onderdeelId),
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
  ];
  for (const stap of stappen) {
    const { error } = await stap();
    if (error) {
      // Opruimen: poules, brackets en doorstroomregels gaan mee met de fase (cascade).
      await supabase.from("fase").delete().in("id", faseIds);
      return { fout: foutmelding(error) };
    }
  }
  return { ok: "De opzet is aangemaakt." };
}

/** Planningsperiode: vanaf `van`, zonder de datums in `zonder`. Het einde volgt uit het aantal wedstrijden. */
export interface Periode {
  van: string;
  zonder?: string[];
}

/** Zo ver vooruit wordt hooguit gepland (ruim een seizoen). */
const HORIZON_DAGEN = 400;

/** Speelmomenten en bezette slots van het seizoen waartoe een fase hoort. */
async function seizoenPlanning(supabase: Client, faseId: string) {
  const { data: fase } = await supabase.from("fase").select("onderdeel (seizoen_id)").eq("id", faseId).single();
  const seizoenId = (Array.isArray(fase?.onderdeel) ? fase.onderdeel[0] : fase?.onderdeel)?.seizoen_id;
  const [{ data: momenten }, { data: onderdelen }] = await Promise.all([
    supabase.from("speelmoment").select("weekdag, datum, starttijden, velden").eq("seizoen_id", seizoenId!),
    supabase.from("onderdeel").select("id, vorm, fase (id, regelset)").eq("seizoen_id", seizoenId!),
  ]);
  const faseIds = (onderdelen ?? []).flatMap((o) => o.fase.map((f) => f.id));
  const onderdeelVan = new Map((onderdelen ?? []).flatMap((o) => o.fase.map((f) => [f.id, o] as const)));
  const { data: gepland } = await supabase
    .from("wedstrijd")
    .select("id, fase_id, status, datum, starttijd, veld_id, thuis_team_id, uit_team_id")
    .in("fase_id", faseIds)
    .not("datum", "is", null);
  // Ingestelde datums zonder wedstrijden (planning van alle fasen in het seizoen).
  const zonder = (onderdelen ?? []).flatMap((o) => o.fase.flatMap((f) => leesRegelset(f.regelset).planning.zonder));
  return { momenten: (momenten ?? []) as Speelmoment[], gepland: gepland ?? [], onderdeelVan, zonder };
}

/**
 * Round-robin voor alle poules van een fase, ingepland over de speelmomenten van het
 * seizoen vanaf `periode.van`. Alles komt als concept; een bestaand concept wordt vervangen.
 */
export async function genereerProgramma(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  periode: Periode,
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
  periode: Periode | null,
): Promise<Resultaat & { nietGepland?: number }> {
  let planning: { gepland: (TePlannen & { datum: string; starttijd: string; veldId: string })[]; nietGepland: TePlannen[] } = {
    gepland: [],
    nietGepland: teNemen,
  };
  if (periode) {
    const { momenten, gepland, onderdeelVan } = await seizoenPlanning(supabase, faseId);
    const eigen = onderdeelVan.get(faseId);
    const anders = gepland.filter((w) => !(w.fase_id === faseId && w.status === "concept"));
    const bezet = new Set(
      anders
        .filter((w) => w.starttijd && w.veld_id)
        .map((w) => slotSleutel({ datum: w.datum!, starttijd: w.starttijd!.slice(0, 5), veldId: w.veld_id! })),
    );
    // Een competitie slaat de avonden van toernooien (zoals bekeravonden) helemaal over.
    const zonder = new Set([
      ...(periode.zonder ?? []),
      ...(eigen?.vorm === "competitie"
        ? anders.filter((w) => onderdeelVan.get(w.fase_id)?.vorm === "toernooi").map((w) => w.datum!)
        : []),
    ]);
    const tot = plusDagen(periode.van, HORIZON_DAGEN);
    planning = plan(teNemen, slots(momenten, periode.van, tot, bezet).filter((s) => !zonder.has(s.datum)));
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
  return { ok: `${aantal(rijen.length, "wedstrijd", "wedstrijden")} aangemaakt als concept.`, nietGepland: periode ? planning.nietGepland.length : 0 };
}

/**
 * De klasse van elk team in de competitie van hetzelfde seizoen (poule-id → via inschrijving),
 * voor een loting met regels over klassen. Leeg als er geen competitie is.
 */
export async function klassenVanSeizoen(supabase: Client, faseId: string): Promise<{ klasse: Map<string, string>; namen: Map<string, string> }> {
  const { data: fase } = await supabase.from("fase").select("onderdeel (seizoen_id)").eq("id", faseId).single();
  const seizoenId = (Array.isArray(fase?.onderdeel) ? fase.onderdeel[0] : fase?.onderdeel)?.seizoen_id;
  const { data: onderdelen } = await supabase
    .from("onderdeel")
    .select("volgorde, fase (volgorde, type, poule (id, naam, inschrijving (team_id)))")
    .eq("seizoen_id", seizoenId!)
    .eq("vorm", "competitie")
    .order("volgorde");
  const competitie = (onderdelen ?? [])
    .flatMap((o) => [...o.fase].sort((a, b) => a.volgorde - b.volgorde))
    .find((f) => f.type === "poule" && f.poule.length > 1);
  const klasse = new Map<string, string>();
  const namen = new Map<string, string>();
  for (const p of competitie?.poule ?? []) {
    namen.set(p.id, p.naam);
    for (const i of p.inschrijving) klasse.set(i.team_id, p.id);
  }
  return { klasse, namen };
}

/**
 * Loting voor een fase met losse wedstrijden: elk ingeschreven team krijgt `perTeam` tegenstanders
 * (nooit dubbel), eventueel met regels over klassen. Vervangt het concept; kan niet meer als er
 * al gepubliceerd is. `meldingen` zegt waar de loting afwijkt.
 */
export async function lootProgramma(
  supabase: Client,
  organisatieId: string,
  faseId: string,
  opties: { perTeam: number; periode: Periode | null; modus?: LotingModus; kans?: () => number; naam?: (id: string) => string },
): Promise<Resultaat & { nietGepland?: number; meldingen?: string[] }> {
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

  const modus = opties.modus ?? "willekeurig";
  let perTeam = opties.perTeam;
  let klasse: Map<string, string> | undefined;
  if (modus !== "willekeurig") {
    klasse = (await klassenVanSeizoen(supabase, faseId)).klasse;
    const klassen = new Set(teams.map((t) => klasse!.get(t)).filter(Boolean));
    if (klassen.size < 2) return { fout: "Voor deze loting zijn minstens twee klassen in de competitie nodig." };
    const zonder = teams.filter((t) => !klasse!.has(t));
    if (zonder.length) return { fout: `${zonder.length === 1 ? "Eén team staat" : `${zonder.length} teams staan`} niet in een klasse van de competitie. Deel ze eerst in.` };
    if (modus === "elke_andere_klasse") perTeam = klassen.size - 1;
  }
  if (!Number.isInteger(perTeam) || perTeam < 1) return { fout: "Kies hoeveel wedstrijden elk team speelt." };
  if (perTeam > teams.length - 1) {
    return { fout: `Met ${teams.length} teams kan elk team hooguit ${teams.length - 1} verschillende tegenstanders hebben.` };
  }
  const paringen = lootWedstrijden(teams, perTeam, { kans: opties.kans, klasse, modus });
  const res = await schrijfConcept(
    supabase,
    organisatieId,
    faseId,
    paringen.map((p, i) => ({ ...p, sleutel: String(i), pouleId: poule.id })),
    opties.periode,
  );
  if ("fout" in res) return res;
  return { ...res, meldingen: lotingVerslag(paringen, teams, perTeam, opties.naam ?? ((id) => id), klasse, modus) };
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
  return { ok: `${bracket.naam}: ${aantal(boom.length, "wedstrijd", "wedstrijden")} aangemaakt als concept.` };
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

/** Alle wedstrijden met een datum in het seizoen van een fase (alle onderdelen), voor verplaatsen. */
export async function seizoenWedstrijden(supabase: Client, faseId: string): Promise<PlanWedstrijd[]> {
  return (await seizoenPlanning(supabase, faseId)).gepland;
}

/**
 * Een wedstrijd naar een ander tijdslot; staat daar al een wedstrijd, dan ruilen ze van plek.
 * Weigert als een team daardoor twee keer op één avond speelt (zie lib/verplaatsen.ts).
 */
export async function verplaatsWedstrijd(
  supabase: Client,
  wedstrijdId: string,
  doel: Doel,
  naam: (teamId: string) => string,
): Promise<Resultaat> {
  const { data: w } = await supabase
    .from("wedstrijd")
    .select("id, fase_id, datum, starttijd, veld_id, thuis_team_id, uit_team_id, status")
    .eq("id", wedstrijdId)
    .maybeSingle();
  if (!w) return { fout: "Wedstrijd niet gevonden." };
  const alle = await seizoenWedstrijden(supabase, w.fase_id);
  const uitkomst = controleerVerplaatsing(w, doel, alle, naam);
  if (!uitkomst.ok) return { fout: uitkomst.reden };
  if (uitkomst.ruilMet) {
    const { error } = await supabase
      .from("wedstrijd")
      .update({ datum: w.datum, starttijd: w.starttijd, veld_id: w.veld_id })
      .eq("id", uitkomst.ruilMet.id);
    if (error) return { fout: foutmelding(error) };
  }
  const { error } = await supabase
    .from("wedstrijd")
    .update({ datum: doel.datum, starttijd: doel.starttijd, veld_id: doel.veldId })
    .eq("id", w.id);
  if (error) return { fout: foutmelding(error) };
  return { ok: uitkomst.ruilMet ? "De wedstrijden zijn van plek geruild." : "De wedstrijd is verplaatst." };
}

/**
 * Alle tijdslots tussen `van` en `tot` (uit de speelmomenten, plus plekken waar al een wedstrijd
 * staat) en alle wedstrijden van het seizoen, om wedstrijden te verplaatsen.
 */
export async function avondSlots(supabase: Client, faseId: string, van: string, tot = van): Promise<{ slots: Doel[]; alle: PlanWedstrijd[] }> {
  const { momenten, gepland } = await seizoenPlanning(supabase, faseId);
  const uitMomenten = slots(momenten, van, tot);
  const bestaand = gepland
    .filter((w) => w.datum && w.datum >= van && w.datum <= tot && w.starttijd && w.veld_id)
    .map((w) => ({ datum: w.datum!, starttijd: w.starttijd!.slice(0, 5), veldId: w.veld_id! }));
  const uniek = new Map([...uitMomenten, ...bestaand].map((s) => [slotSleutel(s), s]));
  const veldVolgorde = new Map(momenten.flatMap((m) => m.velden).map((v, i) => [v, i]));
  return {
    slots: [...uniek.values()].sort(
      (a, b) =>
        a.datum.localeCompare(b.datum) ||
        a.starttijd.localeCompare(b.starttijd) ||
        (veldVolgorde.get(a.veldId) ?? 99) - (veldVolgorde.get(b.veldId) ?? 99),
    ),
    alle: gepland,
  };
}

const VERPLAATSBAAR = ["concept", "gepland", "uitgesteld"] as const;

/** De wedstrijden van een speelavond (alle onderdelen) en de vrije avonden waar ze heen kunnen. */
export async function avondVerplaatsen(supabase: Client, faseId: string, datum: string, vanaf: string) {
  const { momenten, gepland, zonder } = await seizoenPlanning(supabase, faseId);
  const opAvond = gepland.filter((w) => w.datum === datum);
  const laatste = [...gepland.map((w) => w.datum!)].sort().at(-1) ?? vanaf;
  const speeldatums = [...new Set(slots(momenten, plusDagen(laatste, 1), plusDagen(laatste, 120)).map((s) => s.datum))].sort();
  return {
    wedstrijden: opAvond,
    verplaatsbaar: opAvond.filter((w) => (VERPLAATSBAAR as readonly string[]).includes(w.status)),
    keuzes: vrijeAvonden(zonder, speeldatums, gepland, vanaf),
  };
}

/**
 * Alle wedstrijden van een speelavond die nog niet gespeeld zijn in één keer naar een andere
 * datum, op dezelfde tijd en hetzelfde veld. Alleen naar een avond zonder wedstrijden, zodat er
 * nooit een team dubbel staat. Uitgestelde wedstrijden worden weer gepland.
 */
export async function verplaatsAvond(supabase: Client, faseId: string, van: string, naar: string): Promise<Resultaat> {
  if (van === naar) return { fout: "Kies een andere datum." };
  const { gepland } = await seizoenPlanning(supabase, faseId);
  if (gepland.some((w) => w.datum === naar)) return { fout: "Op die datum staan al wedstrijden. Kies een vrije avond." };
  const ids = gepland.filter((w) => w.datum === van && (VERPLAATSBAAR as readonly string[]).includes(w.status)).map((w) => w.id);
  if (ids.length === 0) return { fout: "Op deze avond staan geen wedstrijden die nog verplaatst kunnen worden." };
  const { error } = await supabase.from("wedstrijd").update({ datum: naar }).in("id", ids);
  if (error) return { fout: foutmelding(error) };
  const { error: status } = await supabase.from("wedstrijd").update({ status: "gepland" }).in("id", ids).eq("status", "uitgesteld");
  if (status) return { fout: foutmelding(status) };
  return { ok: `${aantal(ids.length, "wedstrijd", "wedstrijden")} verplaatst.` };
}

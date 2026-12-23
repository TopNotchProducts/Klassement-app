"use server";
// Programma, standen en toernooien. Elke action controleert eerst de beheerder (beheerActie).
import { beheerActie, getalOfNull, tekst, vinkje } from "@/lib/beheer";
import { foutmelding } from "@/lib/fouten";
import { terugMet, veiligPad } from "@/lib/navigatie";
import {
  genereerProgramma,
  herplanConcept,
  lootProgramma,
  maakToernooi,
  periodeUitPlanning,
  planKnockoutRondes,
  seizoenWedstrijden,
  verplaatsSpeeldag,
  verplaatsWedstrijd,
  voerDoorstromingUit,
  zetBoom,
} from "@/lib/programma";
import { leesRegelset, regelsetSchema, TIEBREAKERS, type Tiebreaker } from "@/lib/regelset";
import { LOTING_MODI, type LotingModus } from "@/lib/loting";
import { rondeVolgorde } from "@/lib/verplaatsen";
import { bouwStructuur, SJABLONEN, type Sjabloon } from "@/lib/sjabloon";
import { controleerWedstrijden, leesWedstrijdenCsv, naamSleutel } from "@/lib/wedstrijdcsv";
import { aantal } from "@/lib/tekst";

// Toernooiopzet ------------------------------------------------------------------

export async function kiesSjabloon(formData: FormData) {
  const { supabase, organisatie, pad, slug, klaar } = await beheerActie(formData);
  const sjabloon = tekst(formData, "sjabloon") as Sjabloon;
  if (!(sjabloon in SJABLONEN)) terugMet(pad, "fout", "Kies een opzet.");
  const knockouts = [0, 1, 2].map((i) => ({
    naam: tekst(formData, `ko_naam_${i}`),
    van: Number(tekst(formData, `ko_van_${i}`)),
    tot: Number(tekst(formData, `ko_tot_${i}`)),
  }));
  const onderdeelId = tekst(formData, "onderdeel_id");
  const { data: onderdeel } = await supabase.from("onderdeel").select("naam").eq("id", onderdeelId).maybeSingle();
  // Een competitie heeft alleen knockouts (play-offs) als dat gekozen is; anders tellen ingevulde regels niet.
  const zonderPlayoffs = sjabloon === "competitie" && tekst(formData, "playoffs") !== "ja";
  const { structuur, fout } = bouwStructuur({
    sjabloon,
    poules: Number(tekst(formData, "aantal_poules")),
    keer: Number(tekst(formData, "keer_tegen_elkaar")) || 1,
    knockouts: zonderPlayoffs ? [] : knockouts,
    standaardNaam: onderdeel?.naam,
  });
  if (!structuur) terugMet(pad, "fout", fout ?? "Controleer de keuzes.");
  const res = await maakToernooi(supabase, organisatie.id, onderdeelId, structuur);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(`/${slug}/beheer/onderdelen/${onderdeelId}`, "ok", res.ok);
}

export async function verwijderOpzet(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const onderdeelId = tekst(formData, "onderdeel_id");
  const { data: fasen } = await supabase.from("fase").select("id").eq("onderdeel_id", onderdeelId);
  const faseIds = (fasen ?? []).map((f) => f.id);
  const { count } = await supabase
    .from("wedstrijd")
    .select("id", { count: "exact", head: true })
    .in("fase_id", faseIds)
    .not("status", "in", "(concept,gepland)");
  if ((count ?? 0) > 0) terugMet(pad, "fout", "Er is al gespeeld in dit onderdeel; de opzet kan niet meer weg.");
  // Wedstrijden eerst (geplande wedstrijden kunnen nog verwijderd worden), dan de fasen.
  const { error: wFout } = await supabase.from("wedstrijd").delete().in("fase_id", faseIds);
  if (wFout) terugMet(pad, "fout", foutmelding(wFout));
  const { error } = await supabase.from("fase").delete().in("id", faseIds);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De opzet is verwijderd. Je kunt een nieuwe kiezen.");
}

// Regels ------------------------------------------------------------------------

export async function wijzigRegels(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const { data: fase } = await supabase.from("fase").select("regelset").eq("id", faseId).single();
  if (!fase) terugMet(pad, "fout", "Fase niet gevonden.");
  const huidig = leesRegelset(fase.regelset);

  const tiebreakers = [0, 1, 2, 3, 4, 5]
    .map((i) => tekst(formData, `tiebreaker_${i}`))
    .filter((t): t is Tiebreaker => (TIEBREAKERS as readonly string[]).includes(t));
  if (new Set(tiebreakers).size !== tiebreakers.length) terugMet(pad, "fout", "Elke tiebreaker mag maar één keer voorkomen.");

  const nieuw = regelsetSchema.safeParse({
    ...huidig,
    punten: { winst: getalOfNull(formData, "winst"), gelijk: getalOfNull(formData, "gelijk"), verlies: getalOfNull(formData, "verlies") },
    keer_tegen_elkaar: getalOfNull(formData, "keer_tegen_elkaar") ?? huidig.keer_tegen_elkaar,
    rangschikking: tekst(formData, "rangschikking") || huidig.rangschikking,
    tiebreakers,
    wedstrijdduur: getalOfNull(formData, "wedstrijdduur") ?? undefined,
    wedstrijdduur_finale: getalOfNull(formData, "wedstrijdduur_finale") ?? undefined,
  });
  if (!nieuw.success) terugMet(pad, "fout", "Controleer de punten en minuten: alleen hele getallen.");
  const ranglijst = tekst(formData, "ranglijst");
  const { error } = await supabase
    .from("fase")
    .update({ regelset: nieuw.data, ...(ranglijst === "totaal" || ranglijst === "per_poule" ? { ranglijst } : {}) })
    .eq("id", faseId);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De regels zijn opgeslagen.");
}

/** Loting vastleggen voor teams die na alle tiebreakers gelijk staan. */
export async function legLotingVast(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const keuzes = [...formData.entries()]
    .filter(([k]) => k.startsWith("lot:"))
    .map(([k, v]) => ({ team: k.slice(4), plek: Number(v) }));
  const plekken = keuzes.map((k) => k.plek);
  if (plekken.some((p) => !Number.isInteger(p) || p < 1) || new Set(plekken).size !== plekken.length) {
    terugMet(pad, "fout", "Geef elk team een eigen plek (1, 2, 3 …).");
  }
  const { data: fase } = await supabase.from("fase").select("regelset").eq("id", faseId).single();
  if (!fase) terugMet(pad, "fout", "Fase niet gevonden.");
  const regelset = leesRegelset(fase.regelset);
  const volgorde = keuzes.sort((a, b) => a.plek - b.plek).map((k) => k.team);
  // De loting ordent alleen binnen een gelijke groep: zet deze teams in hun nieuwe volgorde achteraan.
  const loting = [...regelset.loting.filter((t) => !volgorde.includes(t)), ...volgorde];
  const tiebreakers: Tiebreaker[] = regelset.tiebreakers.includes("loting") ? regelset.tiebreakers : [...regelset.tiebreakers, "loting"];
  const { error } = await supabase.from("fase").update({ regelset: { ...regelset, loting, tiebreakers } }).eq("id", faseId);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De loting is vastgelegd.");
}

// Programma ---------------------------------------------------------------------

type Db = Awaited<ReturnType<typeof beheerActie>>["supabase"];
const isDatum = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

/** Fase met zijn vorm (competitie/toernooi) en bewaarde planning. */
async function faseMetPlanning(supabase: Db, faseId: string) {
  const { data } = await supabase.from("fase").select("regelset, onderdeel (vorm)").eq("id", faseId).single();
  const onderdeel = Array.isArray(data?.onderdeel) ? data.onderdeel[0] : data?.onderdeel;
  const regelset = leesRegelset(data?.regelset);
  return { regelset, vorm: (onderdeel?.vorm ?? "toernooi") as "competitie" | "toernooi" };
}

/**
 * Het speelschema van een fase wijzigen (`doe`):
 * - `begin`: wekelijks vanaf de eerste speeldag (`van`);
 * - `zonder_erbij` / `zonder_weg`: een datum zonder wedstrijden (wekelijks);
 * - `dag_erbij` / `dag_weg`: een gekozen speeldag;
 * - `geen_competitie`: of de competitie de speeldagen van dit toernooi overslaat (vinkje).
 */
export async function wijzigPlanning(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const doe = tekst(formData, "doe");
  const datum = tekst(formData, "datum");
  const { regelset } = await faseMetPlanning(supabase, faseId);
  const p = { ...regelset.planning };
  const zonderDubbel = (l: string[]) => [...new Set(l)].sort();
  if (["begin", "zonder_erbij", "zonder_weg", "dag_erbij", "dag_weg"].includes(doe) && doe !== "begin" && !isDatum(datum)) {
    terugMet(pad, "fout", "Kies een datum.");
  }
  if (doe === "begin") {
    const van = tekst(formData, "van");
    if (!isDatum(van)) terugMet(pad, "fout", "Kies de eerste speeldag.");
    Object.assign(p, { schema: "wekelijks", begindatum: van });
  } else if (doe === "zonder_erbij") Object.assign(p, { schema: "wekelijks", zonder: zonderDubbel([...p.zonder, datum]) });
  else if (doe === "zonder_weg") p.zonder = p.zonder.filter((d) => d !== datum);
  else if (doe === "dag_erbij") Object.assign(p, { schema: "data", datums: zonderDubbel([...p.datums, datum]) });
  else if (doe === "dag_weg") p.datums = p.datums.filter((d) => d !== datum);
  else if (doe === "geen_competitie") p.geen_competitie = vinkje(formData, "geen_competitie");
  else terugMet(pad, "fout", "Onbekende wijziging.");
  const { error } = await supabase.from("fase").update({ regelset: { ...regelset, planning: p } }).eq("id", faseId);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "Het speelschema is bijgewerkt.");
}

const nietGeplandTekst = (n: number) => `${aantal(n, "wedstrijd past", "wedstrijden passen")} niet op de speeldagen; die staan onderaan zonder datum.`;

export async function genereer(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const { regelset, vorm } = await faseMetPlanning(supabase, faseId);
  const periode = periodeUitPlanning(regelset.planning, vorm);
  if (!periode) terugMet(pad, "fout", "Vul eerst het speelschema in: de eerste speeldag of de speeldagen.");
  const res = await genereerProgramma(supabase, organisatie.id, faseId, periode);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(pad, "ok", res.nietGepland ? `${res.ok} ${nietGeplandTekst(res.nietGepland)}` : `${res.ok} Controleer en verplaats waar nodig, en publiceer dan.`);
}

/** Loting voor een fase met losse wedstrijden; plant meteen in op het speelschema als dat er is. */
export async function loot(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const modus = tekst(formData, "modus");
  const { regelset, vorm } = await faseMetPlanning(supabase, faseId);
  const periode = periodeUitPlanning(regelset.planning, vorm);
  const { data: teams } = await supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id);
  const naam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const res = await lootProgramma(supabase, organisatie.id, faseId, {
    perTeam: Number(tekst(formData, "per_team")),
    periode,
    modus: (LOTING_MODI as readonly string[]).includes(modus) ? (modus as LotingModus) : "willekeurig",
    naam: (id) => naam.get(id) ?? "?",
  });
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  const slot = !periode
    ? "Ze hebben nog geen datum: kies de speeldagen bij Speelschema en plan ze dan in."
    : res.nietGepland
      ? nietGeplandTekst(res.nietGepland)
      : "Controleer en verplaats waar nodig, en publiceer dan.";
  terugMet(pad, "ok", [res.ok, ...(res.meldingen ?? []), slot].join(" "));
}

/** Het concept opnieuw over het speelschema verdelen, met dezelfde paringen. */
export async function herplan(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const { regelset, vorm } = await faseMetPlanning(supabase, faseId);
  const periode = periodeUitPlanning(regelset.planning, vorm);
  if (!periode) terugMet(pad, "fout", "Vul eerst het speelschema in: de eerste speeldag of de speeldagen.");
  const res = await herplanConcept(supabase, organisatie.id, faseId, periode);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(pad, "ok", res.nietGepland ? `${res.ok} ${nietGeplandTekst(res.nietGepland)}` : res.ok);
}

/** Knockoutrondes inplannen: per ronde een datum (veld ronde_<n>). */
export async function planKnockout(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const datumPerRonde = new Map<number, string>();
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("ronde_") && String(v)) datumPerRonde.set(Number(k.slice(6)), String(v));
  }
  const res = await planKnockoutRondes(supabase, tekst(formData, "bracket_id"), datumPerRonde);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(
    pad,
    "ok",
    res.zonderTijd
      ? `${res.ok} ${aantal(res.zonderTijd, "wedstrijd heeft", "wedstrijden hebben")} alleen een datum: er was geen vrij speelmoment. Kies daar zelf tijd en veld.`
      : res.ok,
  );
}

export async function publiceer(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const { data: fase } = await supabase.from("fase").select("type").eq("id", faseId).single();
  if (fase?.type !== "knockout") {
    const { count } = await supabase.from("wedstrijd").select("id", { count: "exact", head: true }).eq("fase_id", faseId).eq("status", "concept").is("datum", null);
    if (count) terugMet(pad, "fout", `${aantal(count, "wedstrijd heeft", "wedstrijden hebben")} nog geen datum. Plan ze eerst in.`);
  }
  const { data, error } = await supabase
    .from("wedstrijd")
    .update({ status: "gepland" })
    .eq("fase_id", tekst(formData, "fase_id"))
    .eq("status", "concept")
    .select("id");
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", `${aantal(data?.length ?? 0, "wedstrijd is", "wedstrijden zijn")} gepubliceerd.`);
}

export async function verwijderConcept(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const { error } = await supabase.from("wedstrijd").delete().eq("fase_id", tekst(formData, "fase_id")).eq("status", "concept");
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "Het concept is verwijderd.");
}

/** Datum, tijd en veld van één wedstrijd wijzigen (schuiven). Bij een knockout ook de teams. */
export async function wijzigWedstrijd(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const id = tekst(formData, "id");
  const datum = tekst(formData, "datum") || null;
  const starttijd = tekst(formData, "starttijd") || null;
  const veld = tekst(formData, "veld_id") || null;
  const wijziging: { datum: string | null; starttijd: string | null; veld_id: string | null; thuis_team_id?: string | null; uit_team_id?: string | null } = {
    datum,
    starttijd,
    veld_id: veld,
  };
  if (formData.has("thuis_team_id")) {
    wijziging.thuis_team_id = tekst(formData, "thuis_team_id") || null;
    wijziging.uit_team_id = tekst(formData, "uit_team_id") || null;
    if (wijziging.thuis_team_id && wijziging.thuis_team_id === wijziging.uit_team_id) {
      terugMet(pad, "fout", "Een team kan niet tegen zichzelf spelen.");
    }
  }
  if (datum) {
    // Nooit twee wedstrijden voor één team op dezelfde dag.
    const { data: w } = await supabase.from("wedstrijd").select("fase_id, thuis_team_id, uit_team_id, bracket_id, ronde").eq("id", id).single();
    const teams = [wijziging.thuis_team_id ?? w?.thuis_team_id, wijziging.uit_team_id ?? w?.uit_team_id].filter(Boolean);
    const alle = w ? await seizoenWedstrijden(supabase, w.fase_id) : [];
    const dubbel = alle.find((x) => x.id !== id && x.datum === datum && teams.some((t) => t === x.thuis_team_id || t === x.uit_team_id));
    if (dubbel) {
      const t = teams.find((t) => t === dubbel.thuis_team_id || t === dubbel.uit_team_id)!;
      const { data: team } = await supabase.from("team").select("naam").eq("id", t).single();
      terugMet(pad, "fout", `${team?.naam ?? "Een van de teams"} speelt die dag al.`);
    }
    // Knockout: na alle wedstrijden van de vorige ronde, vóór die van de volgende.
    if (w?.bracket_id) {
      const na = alle.map((x) => (x.id === id ? { ...x, datum, starttijd } : x));
      const ik = na.find((x) => x.id === id);
      const reden = ik ? rondeVolgorde(ik, na) : null;
      if (reden) terugMet(pad, "fout", reden);
    }
  }
  if (datum && starttijd && veld) {
    const { data: bezet } = await supabase
      .from("wedstrijd")
      .select("id")
      .eq("datum", datum)
      .eq("starttijd", starttijd)
      .eq("veld_id", veld)
      .neq("id", id)
      .limit(1);
    if (bezet?.length) terugMet(pad, "fout", "Op dat veld staat op dat moment al een wedstrijd.");
  }
  const { error } = await supabase.from("wedstrijd").update(wijziging).eq("id", id);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(veiligPad(tekst(formData, "naar"), pad), "ok", "De wedstrijd is aangepast.");
}

/** Een wedstrijd naar een tijdslot verplaatsen (bij een bezet slot: ruilen). Voor de keuzelijst en voor slepen. */
export async function verplaats(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const [datum, starttijd, veldId] = tekst(formData, "slot").split("|");
  if (!datum || !starttijd || !veldId) terugMet(pad, "fout", "Kies een tijdslot.");
  const { data: teams } = await supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id);
  const naam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const res = await verplaatsWedstrijd(supabase, tekst(formData, "id"), { datum, starttijd, veldId }, (t) => naam.get(t) ?? "?");
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(veiligPad(tekst(formData, "naar"), pad), "ok", res.ok);
}

/** Alle nog niet gespeelde wedstrijden van een speeldag naar een vrije dag. */
export async function verplaatsHeleSpeeldag(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const van = tekst(formData, "van");
  const naar = tekst(formData, "nieuwe_datum") || tekst(formData, "andere_datum");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(van) || !/^\d{4}-\d{2}-\d{2}$/.test(naar)) terugMet(pad, "fout", "Kies een datum.");
  const res = await verplaatsSpeeldag(supabase, tekst(formData, "fase_id"), van, naar);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(veiligPad(tekst(formData, "naar"), pad), "ok", res.ok);
}

export async function verwijderWedstrijd(formData: FormData) {
  const { supabase, pad, klaar } = await beheerActie(formData);
  const { error } = await supabase.from("wedstrijd").delete().eq("id", tekst(formData, "id")).in("status", ["concept", "gepland"]);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(veiligPad(tekst(formData, "naar"), pad), "ok", "De wedstrijd is verwijderd.");
}

// Handmatige fase ---------------------------------------------------------------

/** Schrijft teams in bij de (eerste) poule van de fase als ze daar nog niet staan. */
async function schrijfIn(supabase: Awaited<ReturnType<typeof beheerActie>>["supabase"], organisatieId: string, pouleId: string, teams: string[]) {
  return supabase
    .from("inschrijving")
    .upsert([...new Set(teams)].map((team_id) => ({ organisatie_id: organisatieId, poule_id: pouleId, team_id })), {
      onConflict: "poule_id,team_id",
      ignoreDuplicates: true,
    });
}

async function waarschuwingenVoor(supabase: Awaited<ReturnType<typeof beheerActie>>["supabase"], faseId: string) {
  const { data } = await supabase
    .from("wedstrijd")
    .select("thuis_team_id, uit_team_id, thuis:team!wedstrijd_thuis_team_id_organisatie_id_fkey (naam), uit:team!wedstrijd_uit_team_id_organisatie_id_fkey (naam)")
    .eq("fase_id", faseId)
    .neq("status", "afgelast");
  const namen = new Map<string, string>();
  const lijst = (data ?? []).filter((w) => w.thuis_team_id && w.uit_team_id);
  for (const w of lijst) {
    const n = (x: { naam: string } | { naam: string }[] | null) => (Array.isArray(x) ? x[0]?.naam : x?.naam) ?? "?";
    namen.set(w.thuis_team_id!, n(w.thuis));
    namen.set(w.uit_team_id!, n(w.uit));
  }
  return controleerWedstrijden(
    lijst.map((w) => ({ thuis: w.thuis_team_id!, uit: w.uit_team_id! })),
    (t) => namen.get(t) ?? "?",
  );
}

export async function voegWedstrijdToe(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const pouleId = tekst(formData, "poule_id");
  const thuis = tekst(formData, "thuis_team_id");
  const uit = tekst(formData, "uit_team_id");
  if (!thuis || !uit) terugMet(pad, "fout", "Kies een thuis- en een uitteam.");
  if (thuis === uit) terugMet(pad, "fout", "Een team kan niet tegen zichzelf spelen.");
  const ins = await schrijfIn(supabase, organisatie.id, pouleId, [thuis, uit]);
  if (ins.error) terugMet(pad, "fout", foutmelding(ins.error));
  const { error } = await supabase.from("wedstrijd").insert({
    organisatie_id: organisatie.id,
    fase_id: faseId,
    poule_id: pouleId,
    thuis_team_id: thuis,
    uit_team_id: uit,
    datum: tekst(formData, "datum") || null,
    starttijd: tekst(formData, "starttijd") || null,
    veld_id: tekst(formData, "veld_id") || null,
    status: "concept",
  });
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  const waarschuwingen = await waarschuwingenVoor(supabase, faseId);
  terugMet(pad, "ok", ["De wedstrijd is toegevoegd (concept).", ...waarschuwingen.map((w) => `Let op: ${w}`)].join(" "));
}

export interface ImportUitkomst {
  ok?: string;
  fouten: string[];
  waarschuwingen: string[];
}

export async function importeerWedstrijden(_vorige: ImportUitkomst, formData: FormData): Promise<ImportUitkomst> {
  const { supabase, organisatie, klaar } = await beheerActie(formData);
  const faseId = tekst(formData, "fase_id");
  const pouleId = tekst(formData, "poule_id");
  const bestand = formData.get("bestand");
  const inhoud = bestand instanceof File && bestand.size > 0 ? await bestand.text() : tekst(formData, "tekst");
  if (!inhoud) return { fouten: ["Kies een bestand of plak de wedstrijden in het tekstvak."], waarschuwingen: [] };

  const { rijen, fouten: leesFouten } = leesWedstrijdenCsv(inhoud);
  const fouten = leesFouten.map((f) => (f.regel ? `Regel ${f.regel}: ${f.melding}` : f.melding));
  const [{ data: teams }, { data: velden }] = await Promise.all([
    supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id),
    supabase.from("veld").select("id, naam, locatie (naam)").eq("organisatie_id", organisatie.id),
  ]);
  const teamId = new Map((teams ?? []).map((t) => [naamSleutel(t.naam), t.id]));
  const veldId = new Map<string, string | null>();
  for (const v of velden ?? []) {
    const locatie = (Array.isArray(v.locatie) ? v.locatie[0] : v.locatie)?.naam ?? "";
    for (const sleutel of [naamSleutel(v.naam), naamSleutel(`${locatie} ${v.naam}`), naamSleutel(`${locatie} · ${v.naam}`)]) {
      // Dezelfde veldnaam op twee locaties is dubbelzinnig: dan niet raden.
      veldId.set(sleutel, veldId.has(sleutel) && veldId.get(sleutel) !== v.id ? null : v.id);
    }
  }

  const nieuw: { thuis_team_id: string; uit_team_id: string; datum: string | null; starttijd: string | null; veld_id: string | null }[] = [];
  for (const r of rijen) {
    const thuis = teamId.get(naamSleutel(r.thuis));
    const uit = teamId.get(naamSleutel(r.uit));
    if (!thuis || !uit) {
      fouten.push(`Regel ${r.regel}: team “${!thuis ? r.thuis : r.uit}” bestaat niet. Voeg het eerst toe bij Teams.`);
      continue;
    }
    if (thuis === uit) {
      fouten.push(`Regel ${r.regel}: ${r.thuis} speelt tegen zichzelf.`);
      continue;
    }
    let veld: string | null = null;
    if (r.veld) {
      veld = veldId.get(naamSleutel(r.veld)) ?? null;
      if (!veld) fouten.push(`Regel ${r.regel}: veld “${r.veld}” niet gevonden; de wedstrijd is zonder veld toegevoegd.`);
    }
    nieuw.push({ thuis_team_id: thuis, uit_team_id: uit, datum: r.datum, starttijd: r.starttijd, veld_id: veld });
  }
  if (nieuw.length === 0) return { fouten: fouten.length ? fouten : ["Er stonden geen wedstrijden in."], waarschuwingen: [] };

  const ins = await schrijfIn(supabase, organisatie.id, pouleId, nieuw.flatMap((w) => [w.thuis_team_id, w.uit_team_id]));
  if (ins.error) return { fouten: [foutmelding(ins.error)], waarschuwingen: [] };
  const { error } = await supabase
    .from("wedstrijd")
    .insert(nieuw.map((w) => ({ ...w, organisatie_id: organisatie.id, fase_id: faseId, poule_id: pouleId, status: "concept" as const })));
  if (error) return { fouten: [foutmelding(error)], waarschuwingen: [] };
  klaar();
  return {
    ok: `${aantal(nieuw.length, "wedstrijd", "wedstrijden")} toegevoegd als concept. Controleer ze in het programma en publiceer ze daar.`,
    fouten,
    waarschuwingen: await waarschuwingenVoor(supabase, faseId),
  };
}

// Knockout en doorstroming ------------------------------------------------------

export async function maakBoom(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const seeds = [...formData.entries()]
    .filter(([k, v]) => k.startsWith("seed:") && String(v).trim() !== "")
    .map(([k, v]) => ({ team: k.slice(5), seed: Number(v) }));
  const nummers = seeds.map((s) => s.seed);
  if (nummers.some((n) => !Number.isInteger(n) || n < 1) || new Set(nummers).size !== nummers.length) {
    terugMet(pad, "fout", "Geef elk deelnemend team een eigen nummer (1 = beste).");
  }
  const teams = seeds.sort((a, b) => a.seed - b.seed).map((s) => s.team);
  const res = await zetBoom(supabase, organisatie.id, tekst(formData, "bracket_id"), teams);
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(pad, "ok", `${res.ok} Pas data en teams aan waar nodig, en publiceer dan.`);
}

export async function bevestigDoorstroming(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const res = await voerDoorstromingUit(supabase, organisatie.id, tekst(formData, "fase_id"), {
    ookMetOpenWedstrijden: vinkje(formData, "toch"),
  });
  if ("fout" in res) terugMet(pad, "fout", res.fout);
  klaar();
  terugMet(veiligPad(tekst(formData, "naar"), pad), "ok", `${res.ok} Het schema staat als concept klaar.`);
}


/** Puntenaftrek (of -correctie) voor een team in deze fase, met een reden. Telt mee in de stand. */
export async function voegCorrectieToe(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const inschrijving = tekst(formData, "inschrijving_id");
  const punten = getalOfNull(formData, "punten");
  const reden = tekst(formData, "reden");
  if (!inschrijving) terugMet(pad, "fout", "Kies het team.");
  if (punten === null || Number.isNaN(punten) || punten === 0) terugMet(pad, "fout", "Vul een aantal punten in, bijvoorbeeld -3 voor 3 punten aftrek.");
  if (Math.abs(punten) > 99) terugMet(pad, "fout", "Dat is wel erg veel punten. Vul maximaal 99 in.");
  if (!reden) terugMet(pad, "fout", "Vul de reden in, bijvoorbeeld: niet opgekomen op 12 januari.");
  const { error } = await supabase.from("punt_correctie").insert({ organisatie_id: organisatie.id, inschrijving_id: inschrijving, punten, reden });
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", punten < 0 ? `${-punten} ${punten === -1 ? "punt" : "punten"} aftrek vastgelegd.` : `${punten} ${punten === 1 ? "punt" : "punten"} erbij vastgelegd.`);
}

export async function verwijderCorrectie(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const { error } = await supabase.from("punt_correctie").delete().eq("id", tekst(formData, "id")).eq("organisatie_id", organisatie.id);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De correctie is verwijderd.");
}

/** Scheidsrechterslink van een wedstrijd (reserve, zonder inloggen): maken, of vervangen (de oude link werkt dan niet meer). */
export async function scheidsrechterLink(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const id = tekst(formData, "id");
  const { data: w } = await supabase.from("wedstrijd").select("id").eq("id", id).eq("organisatie_id", organisatie.id).maybeSingle();
  if (!w) terugMet(pad, "fout", "Wedstrijd niet gevonden.");
  if (vinkje(formData, "vervang")) {
    const { error } = await supabase.from("wedstrijd_token").delete().eq("wedstrijd_id", id);
    if (error) terugMet(pad, "fout", foutmelding(error));
  }
  const { error } = await supabase.from("wedstrijd_token").upsert({ wedstrijd_id: id, organisatie_id: organisatie.id }, { onConflict: "wedstrijd_id", ignoreDuplicates: true });
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", vinkje(formData, "vervang") ? "Er is een nieuwe scheidsrechterslink; de oude werkt niet meer." : "De scheidsrechterslink is klaar. Stuur hem alleen naar de scheidsrechter.");
}

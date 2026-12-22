"use server";
// Acties van het invoerscherm van de scheidsrechter. Elke actie controleert opnieuw de login en
// de rol (een server action is een publiek endpoint; RLS en triggers dwingen het ook af) en doet
// alleen wat een scheidsrechter mag: events toevoegen/aanpassen/verwijderen en de status gepland → bezig →
// bevestigd. Een bevestigde uitslag blijft aan te passen. De score volgt altijd uit de events.
import { foutmelding } from "./fouten";
import { invoerGegevens, nietInvoerbaar, openWedstrijd, type Geopend, type Toegang } from "./scheidsrechter";

export type Antwoord = { ok: true } | { ok: false; fout: string };
export type DoelpuntKeuze = { soort: "speler"; speler: string } | { soort: "eigen" } | { soort: "onbekend" };
type Kaart = "geel" | "groen" | "rood";

async function open(t: Toegang): Promise<{ g: Geopend } | { fout: string }> {
  const g = await openWedstrijd(t);
  if (!g) return { fout: "Je bent niet (meer) ingelogd als scheidsrechter van deze club. Log opnieuw in." };
  const { handmatig } = await invoerGegevens(g);
  const reden = nietInvoerbaar(g.wedstrijd, handmatig);
  return reden ? { fout: reden } : { g };
}

const isTeam = (g: Geopend, team: string) => team === g.wedstrijd.thuis || team === g.wedstrijd.uit;

/** De eerste invoer zet een geplande wedstrijd op bezig (LIVE op de publieke pagina's). */
async function zetBezig(g: Geopend): Promise<string | null> {
  if (g.wedstrijd.status !== "gepland") return null;
  const { error } = await g.db.from("wedstrijd").update({ status: "bezig" }).eq("id", g.wedstrijd.id).eq("status", "gepland");
  return error ? foutmelding(error) : null;
}

function eventVelden(keuze: DoelpuntKeuze) {
  if (keuze.soort === "speler") return { type: "doelpunt" as const, speler_id: keuze.speler };
  if (keuze.soort === "eigen") return { type: "eigen_doelpunt" as const, speler_id: null };
  return { type: "doelpunt_onbekend" as const, speler_id: null };
}

export async function startWedstrijd(t: Toegang): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  const fout = await zetBezig(r.g);
  return fout ? { ok: false, fout } : { ok: true };
}

/** Een doelpunt voor `team` (bij een eigen doelpunt: gemaakt door de tegenstander, telt voor `team`). */
export async function voegDoelpuntToe(t: Toegang, team: string, keuze: DoelpuntKeuze): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  if (!isTeam(r.g, team)) return { ok: false, fout: "Dit team speelt niet in deze wedstrijd." };
  if (keuze.soort === "onbekend" && r.g.wedstrijd.status === "bevestigd") {
    return { ok: false, fout: "Bij een bevestigde wedstrijd moet je de doelpuntenmaker kiezen." };
  }
  const { error } = await r.g.db
    .from("wedstrijd_event")
    .insert({ organisatie_id: r.g.wedstrijd.organisatieId, wedstrijd_id: r.g.wedstrijd.id, team_id: team, ...eventVelden(keuze) });
  if (error) return { ok: false, fout: foutmelding(error) };
  const fout = await zetBezig(r.g);
  return fout ? { ok: false, fout } : { ok: true };
}

/** Een onbekend doelpunt alsnog toewijzen aan een speler (of als eigen doelpunt). */
export async function wijsDoelpuntToe(t: Toegang, event: string, keuze: DoelpuntKeuze): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  const { data: e } = await r.g.db.from("wedstrijd_event").select("id, type").eq("id", event).eq("wedstrijd_id", r.g.wedstrijd.id).maybeSingle();
  if (!e || !["doelpunt", "eigen_doelpunt", "doelpunt_onbekend"].includes(e.type)) return { ok: false, fout: "Doelpunt niet gevonden." };
  const { error } = await r.g.db.from("wedstrijd_event").update(eventVelden(keuze)).eq("id", event);
  return error ? { ok: false, fout: foutmelding(error) } : { ok: true };
}

export async function voegKaartToe(t: Toegang, team: string, speler: string, kaart: Kaart): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  if (!isTeam(r.g, team)) return { ok: false, fout: "Dit team speelt niet in deze wedstrijd." };
  if (!["geel", "groen", "rood"].includes(kaart)) return { ok: false, fout: "Onbekende kaart." };
  const { error } = await r.g.db
    .from("wedstrijd_event")
    .insert({ organisatie_id: r.g.wedstrijd.organisatieId, wedstrijd_id: r.g.wedstrijd.id, team_id: team, type: kaart, speler_id: speler });
  if (error) return { ok: false, fout: foutmelding(error) };
  const fout = await zetBezig(r.g);
  return fout ? { ok: false, fout } : { ok: true };
}

export async function verwijderEvent(t: Toegang, event: string): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  const { data, error } = await r.g.db.from("wedstrijd_event").delete().eq("id", event).eq("wedstrijd_id", r.g.wedstrijd.id).select("id");
  if (error) return { ok: false, fout: foutmelding(error) };
  return data?.length ? { ok: true } : { ok: false, fout: "Dit was al verwijderd." };
}

/**
 * Uitslag bevestigen (ook opnieuw, na een correctie). Bij een knockout met een gelijke stand
 * is de winnaar na strafschoppen verplicht. Daarna telt de uitslag mee in stand, topscorers en
 * het knockoutschema (de winnaar schuift door, via de database).
 */
export async function bevestigUitslag(t: Toegang, strafschoppen: string | null): Promise<Antwoord> {
  const r = await open(t);
  if ("fout" in r) return { ok: false, fout: r.fout };
  const { db, wedstrijd: w } = r.g;
  const { events } = await invoerGegevens(r.g);
  if (events.some((e) => e.type === "doelpunt_onbekend")) return { ok: false, fout: "Vul eerst de onbekende doelpunten in." };
  const telt = (team: string | null) => events.filter((e) => e.teamId === team && ["doelpunt", "eigen_doelpunt"].includes(e.type)).length;
  const gelijk = telt(w.thuis) === telt(w.uit);
  if (w.knockout && gelijk && (!strafschoppen || !isTeam(r.g, strafschoppen))) {
    return { ok: false, fout: "Kies wie er na strafschoppen heeft gewonnen." };
  }
  // De uitslagrij bestaat pas na het eerste event; bij 0–0 maken we hem hier aan.
  const { error: rijFout } = await db
    .from("wedstrijd_uitslag")
    .upsert({ wedstrijd_id: w.id, organisatie_id: w.organisatieId }, { onConflict: "wedstrijd_id", ignoreDuplicates: true });
  if (rijFout) return { ok: false, fout: foutmelding(rijFout) };
  const { error: ssFout } = await db
    .from("wedstrijd_uitslag")
    .update({ winnaar_na_strafschoppen_team_id: w.knockout && gelijk ? strafschoppen : null })
    .eq("wedstrijd_id", w.id);
  if (ssFout) return { ok: false, fout: foutmelding(ssFout) };
  if (w.status !== "bevestigd") {
    const { error } = await db.from("wedstrijd").update({ status: "bevestigd" }).eq("id", w.id);
    if (error) return { ok: false, fout: foutmelding(error) };
  }
  return { ok: true };
}

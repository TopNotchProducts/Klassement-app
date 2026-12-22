import "server-only";
// Gegevens voor de publieke pagina's van een club (zonder login). Leest met de gewone client;
// conceptwedstrijden en verborgen spelers worden hier altijd weggefilterd, ook als de bezoeker
// toevallig is ingelogd als lid.
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { favorietCookie } from "./bezoek";
import { eerste } from "./stand";
import { createClient } from "./supabase/server";
import type { Database } from "./supabase/database.types";

export type Status = Database["public"]["Enums"]["wedstrijd_status"];

export interface Fase {
  id: string;
  type: Database["public"]["Enums"]["fase_type"];
  volgorde: number;
  ranglijst: Database["public"]["Enums"]["fase_ranglijst"];
  regelset: unknown;
  poules: { id: string; naam: string; volgorde: number }[];
  brackets: { id: string; naam: string }[];
}
export interface Onderdeel {
  id: string;
  naam: string;
  vorm: "competitie" | "toernooi";
  volgorde: number;
  fasen: Fase[];
}
export interface Team {
  id: string;
  naam: string;
  /** Teamfoto, alleen met toestemming. Teams hebben geen logo; alleen de club. */
  foto: string | null;
}

export const vandaag = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());

/** De club, het lopende seizoen (actief, anders het nieuwste) met onderdelen en fasen, en de teams. */
export const laadClub = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: organisatie } = await supabase.from("organisatie").select("id, naam, slug, logo_url").eq("slug", slug).maybeSingle();
  if (!organisatie) notFound();

  const [{ data: seizoenen }, { data: teamRijen }] = await Promise.all([
    supabase
      .from("seizoen")
      .select(
        "id, naam, status, startdatum, onderdeel (id, naam, vorm, volgorde, fase (id, type, volgorde, ranglijst, regelset, poule (id, naam, volgorde), bracket (id, naam)))",
      )
      .eq("organisatie_id", organisatie.id)
      .order("naam", { ascending: false }),
    supabase.from("team").select("id, naam, foto_url, foto_toestemming").eq("organisatie_id", organisatie.id).order("naam"),
  ]);
  const seizoen = (seizoenen ?? []).find((s) => s.status === "actief") ?? seizoenen?.[0] ?? null;
  const onderdelen: Onderdeel[] = seizoen
    ? [...seizoen.onderdeel]
        .sort((a, b) => Number(b.vorm === "competitie") - Number(a.vorm === "competitie") || a.volgorde - b.volgorde)
        .map((o) => ({
          id: o.id,
          naam: o.naam,
          vorm: o.vorm,
          volgorde: o.volgorde,
          fasen: [...o.fase]
            .sort((a, b) => a.volgorde - b.volgorde)
            .map((f) => ({
              id: f.id,
              type: f.type,
              volgorde: f.volgorde,
              ranglijst: f.ranglijst,
              regelset: f.regelset,
              poules: [...f.poule].sort((a, b) => a.volgorde - b.volgorde),
              brackets: f.bracket,
            })),
        }))
    : [];
  // Een teamfoto alleen met toestemming.
  const teams: Team[] = (teamRijen ?? []).map((t) => ({ id: t.id, naam: t.naam, foto: t.foto_toestemming ? t.foto_url : null }));
  return { supabase, organisatie, seizoen: seizoen ? { id: seizoen.id, naam: seizoen.naam } : null, onderdelen, teams };
});

export type Club = Awaited<ReturnType<typeof laadClub>>;

/** Het favoriete team van de bezoeker voor deze club (cookie), als dat team (nog) bestaat. */
export async function favoriet(club: Club): Promise<string | null> {
  const id = (await cookies()).get(favorietCookie(club.organisatie.slug))?.value;
  return id && club.teams.some((t) => t.id === id) ? id : null;
}

export interface PubliekeWedstrijd {
  id: string;
  faseId: string;
  pouleId: string | null;
  bracketId: string | null;
  ronde: number | null;
  slot: number | null;
  datum: string | null;
  starttijd: string | null;
  status: Status;
  thuis: string | null;
  uit: string | null;
  veld: string | null;
  scoreThuis: number | null;
  scoreUit: number | null;
  strafschoppen: string | null;
  winnaarNaar: string | null;
  winnaarSlot: "thuis" | "uit" | null;
}

/** Gepubliceerde wedstrijden van de gegeven fasen (nooit concept). Haalt alles op, ook boven 1000 rijen. */
export async function wedstrijden(club: Club, faseIds: string[], filter: { team?: string } = {}): Promise<PubliekeWedstrijd[]> {
  if (faseIds.length === 0) return [];
  const rijen = [];
  for (let van = 0; ; van += 1000) {
    let q = club.supabase
      .from("wedstrijd")
      .select(
        "id, fase_id, poule_id, bracket_id, ronde, slot, datum, starttijd, status, thuis_team_id, uit_team_id, winnaar_naar_wedstrijd_id, winnaar_naar_slot, veld (naam), wedstrijd_uitslag (score_thuis, score_uit, winnaar_na_strafschoppen_team_id)",
      )
      .in("fase_id", faseIds)
      .neq("status", "concept");
    if (filter.team) q = q.or(`thuis_team_id.eq.${filter.team},uit_team_id.eq.${filter.team}`);
    const { data } = await q.order("datum", { nullsFirst: false }).order("starttijd").order("id").range(van, van + 999);
    rijen.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rijen.map((w) => {
    const u = eerste(w.wedstrijd_uitslag);
    const telt = u && ["bezig", "bevestigd", "gestaakt"].includes(w.status);
    return {
      id: w.id,
      faseId: w.fase_id,
      pouleId: w.poule_id,
      bracketId: w.bracket_id,
      ronde: w.ronde,
      slot: w.slot,
      datum: w.datum,
      starttijd: w.starttijd?.slice(0, 5) ?? null,
      status: w.status,
      thuis: w.thuis_team_id,
      uit: w.uit_team_id,
      veld: eerste(w.veld)?.naam ?? null,
      scoreThuis: telt ? u.score_thuis : null,
      scoreUit: telt ? u.score_uit : null,
      strafschoppen: telt ? u.winnaar_na_strafschoppen_team_id : null,
      winnaarNaar: w.winnaar_naar_wedstrijd_id,
      winnaarSlot: w.winnaar_naar_slot,
    };
  });
}

/** Alle fase-id's van het seizoen, of van één onderdeel. */
export const faseIds = (club: Club, onderdeelId?: string) =>
  club.onderdelen.filter((o) => !onderdeelId || o.id === onderdeelId).flatMap((o) => o.fasen.map((f) => f.id));

/** Bij een fase: het onderdeel (en de klasse/poule) voor een kort label in een lijst. */
export function labels(club: Club) {
  const onderdeel = new Map<string, Onderdeel>();
  const poule = new Map<string, string>();
  for (const o of club.onderdelen) {
    for (const f of o.fasen) {
      onderdeel.set(f.id, o);
      for (const p of f.poules) poule.set(p.id, p.naam);
    }
  }
  return (w: PubliekeWedstrijd) => {
    const o = onderdeel.get(w.faseId);
    const p = w.pouleId ? poule.get(w.pouleId) : null;
    if (!o) return "";
    if (o.vorm === "competitie") return p ?? o.naam;
    return p && p !== "Alle teams" ? `${o.naam} · ${p}` : o.naam;
  };
}

export interface Topscorer {
  spelerId: string;
  naam: string;
  teamId: string;
  doelpunten: number;
}

/** Topscorers van de gegeven fasen: doelpunten met een speler in bevestigde wedstrijden (geen eigen doelpunten). */
export async function topscorers(club: Club, ids: string[]): Promise<Topscorer[]> {
  if (ids.length === 0) return [];
  const tel = new Map<string, Topscorer>();
  for (let van = 0; ; van += 1000) {
    const { data } = await club.supabase
      .from("wedstrijd_event")
      .select("speler_id, team_id, speler (naam, verborgen), wedstrijd!inner (status, fase_id)")
      .eq("type", "doelpunt")
      .not("speler_id", "is", null)
      .eq("wedstrijd.status", "bevestigd")
      .in("wedstrijd.fase_id", ids)
      .order("id")
      .range(van, van + 999);
    for (const e of data ?? []) {
      const s = eerste(e.speler);
      if (!s || s.verborgen) continue; // verborgen spelers staan niet in de publieke lijst
      const sleutel = `${e.speler_id}|${e.team_id}`;
      const huidig = tel.get(sleutel) ?? { spelerId: e.speler_id!, naam: s.naam, teamId: e.team_id, doelpunten: 0 };
      huidig.doelpunten += 1;
      tel.set(sleutel, huidig);
    }
    if ((data ?? []).length < 1000) break;
  }
  return [...tel.values()].sort((a, b) => b.doelpunten - a.doelpunten || a.naam.localeCompare(b.naam, "nl"));
}

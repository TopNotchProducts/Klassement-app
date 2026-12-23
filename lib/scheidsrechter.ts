import "server-only";
// Scheidsrechter: toegang via een token-link per wedstrijd (zonder login) of ingelogd als
// scheidsrechter/beheerder van de organisatie. Bij een token werkt de server met de service role
// (na het controleren van het token); de acties in lib/scheidsrechter-acties.ts staan dan alleen
// toe wat een scheidsrechter ook ingelogd mag (events, status gepland → bezig → bevestigd).
// Ingelogd gelden RLS en de triggers zelf.
import type { SupabaseClient } from "@supabase/supabase-js";
import { huidigeGebruiker } from "./auth";
import { eerste } from "./stand";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import type { Database } from "./supabase/database.types";

type Client = SupabaseClient<Database>;
export type Toegang = { token: string } | { org: string; wedstrijd: string };
export type EventType = Database["public"]["Enums"]["wedstrijd_event_type"];

const WEDSTRIJD = "id, organisatie_id, fase_id, status, datum, starttijd, ronde, slot, bracket_id, thuis_team_id, uit_team_id, veld (naam), fase (type, onderdeel (naam, seizoen_id)), organisatie (naam, slug, logo_url)";

export type Geopend = {
  db: Client;
  viaToken: boolean;
  wedstrijd: {
    id: string;
    organisatieId: string;
    status: Database["public"]["Enums"]["wedstrijd_status"];
    datum: string | null;
    starttijd: string | null;
    veld: string | null;
    knockout: boolean;
    onderdeel: string;
    seizoenId: string;
    thuis: string | null;
    uit: string | null;
    organisatie: { naam: string; slug: string; logo_url: string | null };
  };
};

/** Is de ingelogde gebruiker scheidsrechter of beheerder van deze organisatie? Geeft de client en organisatie terug. */
export async function vereisScheidsrechter(slug: string) {
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) return null;
  const db = await createClient();
  const { data: organisatie } = await db.from("organisatie").select("id, naam, slug, logo_url").eq("slug", slug).maybeSingle();
  if (!organisatie) return null;
  const { data: mag } = await db.rpc("is_lid", { p_organisatie_id: organisatie.id, p_rollen: ["scheidsrechter", "beheerder"] });
  return mag === true ? { db, organisatie, gebruiker } : null;
}

/** De wedstrijd achter een token of (ingelogd) een wedstrijd-id; null als er geen toegang is. */
export async function openWedstrijd(t: Toegang): Promise<Geopend | null> {
  let db: Client;
  let id: string;
  let orgId: string | null = null;
  if ("token" in t) {
    if (!/^[0-9a-f]{16,128}$/.test(t.token)) return null;
    db = createAdminClient();
    const { data } = await db.from("wedstrijd_token").select("wedstrijd_id").eq("token", t.token).maybeSingle();
    if (!data) return null;
    id = data.wedstrijd_id;
  } else {
    const ctx = await vereisScheidsrechter(t.org);
    if (!ctx || !/^[0-9a-f-]{36}$/.test(t.wedstrijd)) return null;
    db = ctx.db;
    id = t.wedstrijd;
    orgId = ctx.organisatie.id;
  }
  let q = db.from("wedstrijd").select(WEDSTRIJD).eq("id", id);
  if (orgId) q = q.eq("organisatie_id", orgId);
  const { data: w } = await q.maybeSingle();
  if (!w) return null;
  const fase = eerste(w.fase);
  const onderdeel = eerste(fase?.onderdeel);
  const organisatie = eerste(w.organisatie);
  if (!fase || !onderdeel || !organisatie) return null;
  return {
    db,
    viaToken: "token" in t,
    wedstrijd: {
      id: w.id,
      organisatieId: w.organisatie_id,
      status: w.status,
      datum: w.datum,
      starttijd: w.starttijd?.slice(0, 5) ?? null,
      veld: eerste(w.veld)?.naam ?? null,
      knockout: fase.type === "knockout",
      onderdeel: onderdeel.naam,
      seizoenId: onderdeel.seizoen_id,
      thuis: w.thuis_team_id,
      uit: w.uit_team_id,
      organisatie,
    },
  };
}

export interface Speler {
  id: string;
  naam: string;
  rugnummer: number | null;
}
export interface Ploeg {
  id: string;
  naam: string;
  spelers: Speler[];
  /** Spelers die de aanvoerder vooraf heeft doorgegeven (leeg: geen lijst, kies uit de hele selectie). */
  opLijst: string[];
}
export interface Gebeurtenis {
  id: string;
  type: EventType;
  teamId: string;
  spelerId: string | null;
  spelerNaam: string | null;
}

/** Alles wat het invoerscherm nodig heeft: beide teams met hun selectie, de events en de uitslag. */
export async function invoerGegevens(g: Geopend) {
  const { db, wedstrijd: w } = g;
  const teamIds = [w.thuis, w.uit].filter((x): x is string => !!x);
  const [{ data: teams }, { data: selectie }, { data: events }, { data: uitslag }, { data: lijst }] = await Promise.all([
    db.from("team").select("id, naam").in("id", teamIds),
    db.from("selectie").select("team_id, speler (id, naam, rugnummer)").eq("seizoen_id", w.seizoenId).in("team_id", teamIds),
    db.from("wedstrijd_event").select("id, type, team_id, speler_id, speler (naam)").eq("wedstrijd_id", w.id).order("aangemaakt_op"),
    db.from("wedstrijd_uitslag").select("score_thuis, score_uit, handmatig, winnaar_na_strafschoppen_team_id").eq("wedstrijd_id", w.id).maybeSingle(),
    db.from("spelerslijst").select("team_id, speler_id").eq("wedstrijd_id", w.id),
  ]);
  const ploeg = (id: string | null): Ploeg | null => {
    if (!id) return null;
    const spelers = (selectie ?? [])
      .filter((s) => s.team_id === id)
      .map((s) => eerste(s.speler))
      .filter((s): s is Speler => !!s)
      .sort((a, b) => (a.rugnummer ?? 999) - (b.rugnummer ?? 999) || a.naam.localeCompare(b.naam, "nl"));
    const opLijst = (lijst ?? []).filter((r) => r.team_id === id).map((r) => r.speler_id);
    return { id, naam: (teams ?? []).find((t) => t.id === id)?.naam ?? "?", spelers, opLijst };
  };
  return {
    thuis: ploeg(w.thuis),
    uit: ploeg(w.uit),
    events: (events ?? []).map(
      (e): Gebeurtenis => ({ id: e.id, type: e.type, teamId: e.team_id, spelerId: e.speler_id, spelerNaam: eerste(e.speler)?.naam ?? null }),
    ),
    handmatig: uitslag?.handmatig ?? false,
    strafschoppen: uitslag?.winnaar_na_strafschoppen_team_id ?? null,
  };
}

/** Waarom deze wedstrijd (nu) niet ingevoerd kan worden; null als het kan. */
export function nietInvoerbaar(w: Geopend["wedstrijd"], handmatig = false): string | null {
  if (!w.thuis || !w.uit) return "De teams van deze wedstrijd zijn nog niet bekend.";
  if (handmatig) return "Het bestuur heeft de uitslag van deze wedstrijd handmatig vastgesteld.";
  switch (w.status) {
    case "concept":
      return "Deze wedstrijd is nog niet gepubliceerd.";
    case "afgelast":
      return "Deze wedstrijd is afgelast. Er hoeft niets ingevuld te worden.";
    case "uitgesteld":
      return "Deze wedstrijd is uitgesteld. Het bestuur plant hem opnieuw in.";
    case "gestaakt":
      return "Deze wedstrijd is gestaakt. Het bestuur stelt de uitslag vast.";
    default:
      return null;
  }
}

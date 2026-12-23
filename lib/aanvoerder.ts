import "server-only";
// Aanvoerder: een speler met een login (organisatie_lid.rol = aanvoerder, met speler_id). Zijn team
// volgt uit de selectie van het lopende seizoen. Hij geeft per wedstrijd door welke spelers meedoen
// (tabel spelerslijst); RLS (is_aanvoerder_van) en de trigger spelerslijst_check dwingen af dat dat
// alleen voor het eigen team kan, met spelers uit de selectie, en niet meer na het bevestigen.
import { huidigeGebruiker } from "./auth";
import { eerste } from "./stand";
import { createClient } from "./supabase/server";

/** De ingelogde aanvoerder van deze club met zijn team in het lopende seizoen; null als dat niet zo is. */
export async function vereisAanvoerder(slug: string) {
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) return null;
  const db = await createClient();
  const { data: organisatie } = await db.from("organisatie").select("id, naam, slug, logo_url").eq("slug", slug).maybeSingle();
  if (!organisatie) return null;
  const { data: lid } = await db
    .from("organisatie_lid")
    .select("speler_id")
    .eq("organisatie_id", organisatie.id)
    .eq("user_id", gebruiker.id)
    .eq("rol", "aanvoerder")
    .maybeSingle();
  if (!lid) return null;
  const { data: seizoenen } = await db.from("seizoen").select("id, naam, status").eq("organisatie_id", organisatie.id).order("naam", { ascending: false });
  const seizoen = (seizoenen ?? []).find((s) => s.status === "actief") ?? seizoenen?.[0] ?? null;
  let team: { id: string; naam: string } | null = null;
  if (seizoen && lid.speler_id) {
    const { data } = await db.from("selectie").select("team (id, naam)").eq("seizoen_id", seizoen.id).eq("speler_id", lid.speler_id).maybeSingle();
    team = eerste(data?.team) ?? null;
  }
  return { db, organisatie, gebruiker, seizoen, team, gekoppeld: !!lid.speler_id };
}

export type Aanvoerder = NonNullable<Awaited<ReturnType<typeof vereisAanvoerder>>>;

/** Selectie van het team in het seizoen, op rugnummer. */
export async function selectieVan(a: Aanvoerder) {
  if (!a.team || !a.seizoen) return [];
  const { data } = await a.db.from("selectie").select("speler (id, naam, rugnummer)").eq("seizoen_id", a.seizoen.id).eq("team_id", a.team.id);
  return (data ?? [])
    .map((s) => eerste(s.speler))
    .filter((s): s is { id: string; naam: string; rugnummer: number | null } => !!s)
    .sort((x, y) => (x.rugnummer ?? 999) - (y.rugnummer ?? 999) || x.naam.localeCompare(y.naam, "nl"));
}

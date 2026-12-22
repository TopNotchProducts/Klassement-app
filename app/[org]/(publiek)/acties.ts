"use server";
// Favoriet team zonder account: functionele cookies per organisatie (zie lib/bezoek.ts).
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_DUUR, favorietCookie, vraagCookie } from "@/lib/bezoek";
import { createClient } from "@/lib/supabase/server";

const OPTIES = { maxAge: COOKIE_DUUR, sameSite: "lax" as const, path: "/", httpOnly: true };

async function teamVanClub(slug: string, teamId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("team").select("id, organisatie!inner (slug)").eq("id", teamId).eq("organisatie.slug", slug).maybeSingle();
  return !!data;
}

/** Favoriet zetten (knop op de teampagina of keuze in de popover). */
export async function zetFavoriet(slug: string, formData: FormData) {
  const team = String(formData.get("team") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(team) || !(await teamVanClub(slug, team))) return;
  const jar = await cookies();
  jar.set(favorietCookie(slug), team, OPTIES);
  jar.set(vraagCookie(slug), "1", { ...OPTIES, httpOnly: false });
  const terug = String(formData.get("terug") ?? "");
  if (terug.startsWith(`/${slug}`)) redirect(terug);
}

export async function wisFavoriet(slug: string, formData: FormData) {
  (await cookies()).delete(favorietCookie(slug));
  const terug = String(formData.get("terug") ?? "");
  if (terug.startsWith(`/${slug}`)) redirect(terug);
}

/** "Nee, bedankt" of sluiten: de popover komt nooit meer terug. */
export async function weigerVraag(slug: string) {
  (await cookies()).set(vraagCookie(slug), "1", { ...OPTIES, httpOnly: false });
}

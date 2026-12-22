"use server";
import { beheerActie, tekst, vinkje } from "@/lib/beheer";
import { foutmelding } from "@/lib/fouten";
import { terugMet } from "@/lib/navigatie";
import { createAdminClient } from "@/lib/supabase/admin";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Naam en logo van de club. Geen clubkleur: die wordt in de app niet gebruikt (docs/huisstijl.md). */
export async function wijzigClubgegevens(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const naam = tekst(formData, "naam");
  if (!naam) terugMet(pad, "fout", "De naam mag niet leeg zijn.");
  const wijziging: { naam: string; logo_url?: string | null } = { naam };

  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const ext = TYPES[logo.type];
    if (!ext) terugMet(pad, "fout", "Het logo moet een PNG-, JPG- of WebP-afbeelding zijn.");
    if (logo.size > 1024 * 1024) terugMet(pad, "fout", "Het logo mag maximaal 1 MB zijn.");
    // Service role: beheerActie heeft gecontroleerd dat de gebruiker beheerder is.
    const opslag = createAdminClient().storage.from("logo");
    const pad_ = `${organisatie.id}/logo-${Date.now()}.${ext}`;
    const { error } = await opslag.upload(pad_, logo, { contentType: logo.type, upsert: false });
    if (error) terugMet(pad, "fout", "Het uploaden van het logo is mislukt. Probeer het opnieuw.");
    wijziging.logo_url = opslag.getPublicUrl(pad_).data.publicUrl;
    // Oude clublogo's opruimen (teamlogo's in dezelfde map blijven staan).
    const { data: oud } = await opslag.list(organisatie.id);
    const weg = (oud ?? []).filter((f) => f.name.startsWith("logo-")).map((f) => `${organisatie.id}/${f.name}`).filter((p) => p !== pad_);
    if (weg.length) await opslag.remove(weg);
  } else if (vinkje(formData, "logo_weg")) {
    wijziging.logo_url = null;
  }

  const { error } = await supabase.from("organisatie").update(wijziging).eq("id", organisatie.id);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De clubgegevens zijn opgeslagen.");
}

"use server";
import { beheerActie, tekst, vinkje } from "@/lib/beheer";
import { normaliseer } from "@/lib/clubkleur";
import { foutmelding } from "@/lib/fouten";
import { terugMet } from "@/lib/navigatie";
import { createAdminClient } from "@/lib/supabase/admin";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export async function wijzigHuisstijl(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const naam = tekst(formData, "naam");
  // Een getypte kleurcode gaat voor de kleurkiezer (clubs kennen hun code vaak precies).
  const kies = (veld: string) => normaliseer(tekst(formData, `${veld}_code`).replace(/^([0-9a-f]{6})$/i, "#$1")) ?? normaliseer(tekst(formData, veld));
  const kleur1 = kies("kleur_primair");
  const kleur2 = vinkje(formData, "tweede_kleur") ? kies("kleur_secundair") : null;
  if (!naam) terugMet(pad, "fout", "De naam mag niet leeg zijn.");
  if (!kleur1) terugMet(pad, "fout", "Kies een geldige hoofdkleur, bijvoorbeeld #C8102E.");
  if (vinkje(formData, "tweede_kleur") && !kleur2) terugMet(pad, "fout", "Kies een geldige tweede kleur, of zet de tweede kleur uit.");

  const wijziging: { naam: string; kleur_primair: string; kleur_secundair: string | null; logo_url?: string | null } = {
    naam,
    kleur_primair: kleur1,
    kleur_secundair: kleur2,
  };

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
    // Oude logo's van deze organisatie opruimen.
    const { data: oud } = await opslag.list(organisatie.id);
    const weg = (oud ?? []).map((f) => `${organisatie.id}/${f.name}`).filter((p) => p !== pad_);
    if (weg.length) await opslag.remove(weg);
  } else if (formData.get("logo_weg") === "on") {
    wijziging.logo_url = null;
  }

  const { error } = await supabase.from("organisatie").update(wijziging).eq("id", organisatie.id);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De huisstijl is opgeslagen.");
}

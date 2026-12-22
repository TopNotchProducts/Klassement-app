"use server";
import { beheerActie, tekst, vinkje } from "@/lib/beheer";
import { normaliseer } from "@/lib/clubkleur";
import { foutmelding } from "@/lib/fouten";
import { terugMet } from "@/lib/navigatie";
import { createAdminClient } from "@/lib/supabase/admin";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Naam, logo en (optioneel) één clubkleur. De clubkleur wordt in v1 nog niet in de app getoond. */
export async function wijzigHuisstijl(formData: FormData) {
  const { supabase, organisatie, pad, klaar } = await beheerActie(formData);
  const naam = tekst(formData, "naam");
  if (!naam) terugMet(pad, "fout", "De naam mag niet leeg zijn.");
  // Een getypte kleurcode gaat voor de kleurkiezer (clubs kennen hun code vaak precies).
  const metKleur = vinkje(formData, "met_kleur");
  const kleur = metKleur
    ? normaliseer(tekst(formData, "kleur_code").replace(/^([0-9a-f]{6})$/i, "#$1")) ?? normaliseer(tekst(formData, "kleur"))
    : null;
  if (metKleur && !kleur) terugMet(pad, "fout", "Kies een geldige clubkleur, bijvoorbeeld #C8102E, of zet de clubkleur uit.");

  // Het veld voor een tweede kleur is vervallen (huisstijl model 2); een oude waarde ruimen we op.
  const wijziging: { naam: string; kleur_primair: string | null; kleur_secundair: null; logo_url?: string | null } = {
    naam,
    kleur_primair: kleur,
    kleur_secundair: null,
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
  } else if (vinkje(formData, "logo_weg")) {
    wijziging.logo_url = null;
  }

  const { error } = await supabase.from("organisatie").update(wijziging).eq("id", organisatie.id);
  if (error) terugMet(pad, "fout", foutmelding(error));
  klaar();
  terugMet(pad, "ok", "De huisstijl is opgeslagen.");
}

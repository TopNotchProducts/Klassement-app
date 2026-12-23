"use server";
// Spelerslijst opslaan (aanvoerder). Een action is een publiek endpoint: we controleren de login
// en het team opnieuw; RLS en de trigger dwingen het daarnaast af.
import { revalidatePath } from "next/cache";
import { foutmelding } from "./fouten";
import { terugMet } from "./navigatie";
import { selectieVan, vereisAanvoerder } from "./aanvoerder";

export async function slaSpelerslijstOp(slug: string, wedstrijdId: string, formData: FormData) {
  const pad = `/${slug}/aanvoerder/${wedstrijdId}`;
  const a = await vereisAanvoerder(slug);
  if (!a?.team) terugMet(`/${slug}/aanvoerder`, "fout", "Je bent niet (meer) ingelogd als aanvoerder van een team.");
  const { data: w } = await a.db
    .from("wedstrijd")
    .select("id, status, thuis_team_id, uit_team_id")
    .eq("id", wedstrijdId)
    .eq("organisatie_id", a.organisatie.id)
    .maybeSingle();
  if (!w || (w.thuis_team_id !== a.team.id && w.uit_team_id !== a.team.id)) terugMet(`/${slug}/aanvoerder`, "fout", "Deze wedstrijd is niet van jouw team.");
  if (!["gepland", "bezig"].includes(w.status)) terugMet(pad, "fout", "Deze wedstrijd is al gespeeld of gaat niet door; de spelerslijst ligt vast.");

  const selectie = new Set((await selectieVan(a)).map((s) => s.id));
  const gekozen = new Set(formData.getAll("speler").map(String).filter((id) => selectie.has(id)));
  const { data: huidig, error: leesFout } = await a.db.from("spelerslijst").select("id, speler_id").eq("wedstrijd_id", w.id).eq("team_id", a.team.id);
  if (leesFout) terugMet(pad, "fout", foutmelding(leesFout));
  const weg = (huidig ?? []).filter((r) => !gekozen.has(r.speler_id)).map((r) => r.id);
  const erbij = [...gekozen].filter((id) => !(huidig ?? []).some((r) => r.speler_id === id));
  if (weg.length) {
    const { error } = await a.db.from("spelerslijst").delete().in("id", weg);
    if (error) terugMet(pad, "fout", foutmelding(error));
  }
  if (erbij.length) {
    const { error } = await a.db
      .from("spelerslijst")
      .insert(erbij.map((speler_id) => ({ organisatie_id: a.organisatie.id, wedstrijd_id: w.id, team_id: a.team!.id, speler_id })));
    if (error) terugMet(pad, "fout", foutmelding(error));
  }
  revalidatePath(`/${slug}/aanvoerder`);
  terugMet(`/${slug}/aanvoerder`, "ok", gekozen.size === 0 ? "De spelerslijst is leeg gemaakt." : `Spelerslijst opgeslagen: ${gekozen.size} ${gekozen.size === 1 ? "speler" : "spelers"}.`);
}

import { notFound, redirect } from "next/navigation";
import { vereisBeheerder } from "@/lib/auth";

/**
 * Teams indelen gebeurt op het tabblad Teams van de competitie. Deze route blijft bestaan voor
 * de seizoenswizard (en oude links) en stuurt door, met de melding erbij.
 */
export default async function Indelen({ params, searchParams }: PageProps<"/[org]/beheer/seizoenen/[seizoen]/indelen">) {
  const { org, seizoen: seizoenId } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const { data: seizoen } = await supabase
    .from("seizoen")
    .select("id, onderdeel (vorm, volgorde, fase (id, volgorde, type))")
    .eq("id", seizoenId)
    .eq("organisatie_id", organisatie.id)
    .maybeSingle();
  if (!seizoen) notFound();
  const fase = [...seizoen.onderdeel]
    .sort((a, b) => Number(b.vorm === "competitie") - Number(a.vorm === "competitie") || a.volgorde - b.volgorde)
    .flatMap((o) => [...o.fase].sort((a, b) => a.volgorde - b.volgorde))
    .find((f) => f.type === "poule");
  const ok = typeof zoek.ok === "string" ? `?ok=${encodeURIComponent(zoek.ok)}` : "";
  redirect(fase ? `/${org}/beheer/fasen/${fase.id}/teams${ok}` : `/${org}/beheer/seizoenen/${seizoenId}${ok}`);
}

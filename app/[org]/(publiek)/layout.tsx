import { notFound } from "next/navigation";
import { clubThema } from "@/lib/clubkleur";
import { createClient } from "@/lib/supabase/server";
import { ClubKleuren, ClubVoet } from "@/components/club";

/** De publieke app van een club: in de clubkleur, met "via klassement" onderaan. */
export default async function PubliekLayout({ children, params }: LayoutProps<"/[org]">) {
  const { org } = await params;
  const supabase = await createClient();
  const { data: organisatie } = await supabase.from("organisatie").select("kleur_primair, kleur_secundair").eq("slug", org).maybeSingle();
  if (!organisatie) notFound();
  return (
    <ClubKleuren thema={clubThema(organisatie.kleur_primair, organisatie.kleur_secundair)} className="flex min-h-full flex-1 flex-col">
      <div className="flex-1">{children}</div>
      <ClubVoet />
    </ClubKleuren>
  );
}

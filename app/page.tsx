import Link from "next/link";
import { huidigeGebruiker, isPlatformBeheerder } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { KnopLink } from "@/components/ui";
import { Beeldmerk, KlassementKop } from "@/components/merk";

export default async function Start() {
  const gebruiker = await huidigeGebruiker();
  if (!gebruiker) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-nacht px-4 text-center text-white">
        <Beeldmerk className="size-16" />
        <h1 className="font-kop text-5xl font-bold tracking-tight">klassement</h1>
        <p className="text-white/80">Competitiebeheer voor clubs: programma, uitslagen en standen onder je eigen naam.</p>
        <KnopLink href="/login">Inloggen</KnopLink>
      </main>
    );
  }

  const supabase = await createClient();
  const [{ data: lidmaatschappen }, platform] = await Promise.all([
    supabase
      .from("organisatie_lid")
      .select("rol, organisatie:organisatie_id (naam, slug)")
      .eq("user_id", gebruiker.id),
    isPlatformBeheerder(),
  ]);
  const organisaties = new Map<string, { naam: string; rollen: string[] }>();
  for (const l of lidmaatschappen ?? []) {
    if (!l.organisatie) continue;
    const o = organisaties.get(l.organisatie.slug) ?? { naam: l.organisatie.naam, rollen: [] };
    o.rollen.push(l.rol);
    organisaties.set(l.organisatie.slug, o);
  }

  return (
    <>
    <KlassementKop
      rechts={
        <form action="/uitloggen" method="post">
          <button className="min-h-11 px-2 text-sm text-white/80 underline hover:text-white">Uitloggen</button>
        </form>
      }
    />
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <h1 className="mb-1 text-2xl tracking-tight">Je organisaties</h1>
      <p className="mb-4 text-leisteen">Ingelogd als {gebruiker.email}</p>
      <ul className="flex flex-col gap-3">
        {[...organisaties].map(([slug, o]) => (
          <li key={slug}>
            <Link
              href={o.rollen.includes("beheerder") ? `/${slug}/beheer` : o.rollen.includes("scheidsrechter") ? `/${slug}/scheidsrechter` : o.rollen.includes("aanvoerder") ? `/${slug}/aanvoerder` : `/${slug}`}
              className="flex min-h-14 items-center justify-between rounded-xl border border-lijn bg-white px-4 shadow-sm hover:border-nacht"
            >
              <span className="font-medium">{o.naam}</span>
              <span className="text-sm text-leisteen">{o.rollen.join(", ")}</span>
            </Link>
          </li>
        ))}
        {platform && (
          <li>
            <Link
              href="/platform"
              className="flex min-h-14 items-center rounded-xl border border-dashed border-leisteen/40 px-4 text-leisteen hover:border-nacht"
            >
              Platformbeheer: alle organisaties
            </Link>
          </li>
        )}
      </ul>
      {organisaties.size === 0 && !platform && (
        <p className="text-leisteen">Je bent nog geen lid van een organisatie. Vraag je bestuur om je toe te voegen.</p>
      )}
    </main>
    </>
  );
}

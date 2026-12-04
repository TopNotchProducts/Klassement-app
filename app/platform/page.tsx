import type { Metadata } from "next";
import Link from "next/link";
import { vereisPlatformBeheerder } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Invoer, Kaart, Knop, Melding, PaginaKop, Toevoegen } from "@/components/ui";
import { maakOrganisatie, voegBeheerderToe } from "./acties";
import { SlugVelden } from "./slug-velden";
import { KlassementKop } from "@/components/merk";

export const metadata: Metadata = { title: "Platformbeheer" };

export default async function Platform({ searchParams }: PageProps<"/platform">) {
  await vereisPlatformBeheerder();
  const zoek = await searchParams;
  const supabase = await createClient();
  const { data: organisaties } = await supabase.from("organisatie").select("id, naam, slug").order("naam");

  return (
    <>
    <KlassementKop achtervoegsel="platform" />
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="mb-4 inline-block text-sm text-leisteen underline">
        ← Start
      </Link>
      <PaginaKop titel="Platformbeheer" uitleg="Organisaties aanmaken en de eerste beheerder toevoegen." />
      <Melding zoek={zoek} />
      <div className="flex flex-col gap-4">
        {(organisaties ?? []).map((o) => (
          <Kaart key={o.id} titel={o.naam}>
            <p className="mb-3 text-sm text-leisteen">
              Webadres: <Link className="underline" href={`/${o.slug}/beheer`}>/{o.slug}</Link>
            </p>
            <Toevoegen label="Beheerder toevoegen">
              <form action={voegBeheerderToe} className="flex flex-col gap-3">
                <input type="hidden" name="organisatie_id" value={o.id} />
                <Invoer label="E-mailadres" name="email" type="email" required />
                <Knop className="sm:self-start">Toevoegen</Knop>
              </form>
            </Toevoegen>
          </Kaart>
        ))}
        <Toevoegen label="Organisatie toevoegen" open={(organisaties ?? []).length === 0}>
          <form action={maakOrganisatie} className="flex flex-col gap-4">
            <SlugVelden />
            <Knop className="sm:self-start">Organisatie aanmaken</Knop>
          </form>
        </Toevoegen>
      </div>
    </main>
    </>
  );
}

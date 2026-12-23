import type { Metadata } from "next";
import { openWedstrijd } from "@/lib/scheidsrechter";
import { ScheidsKop, WedstrijdInvoer } from "@/components/scheidsrechter-pagina";
import { KlassementKop } from "@/components/merk";

export const metadata: Metadata = { title: "Uitslag invoeren", robots: { index: false, follow: false } };

/**
 * Scheidsrechter via een token-link (zonder login): alleen deze ene wedstrijd. Het token is het
 * geheim; de server controleert het bij elke actie opnieuw.
 */
export default async function TokenPagina({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const g = await openWedstrijd({ token });
  if (!g) {
    return (
      <>
        <KlassementKop />
        <main className="mx-auto w-full max-w-lg px-4 py-8">
          <h1 className="text-2xl text-nacht">Link niet gevonden</h1>
          <p className="mt-2 text-leisteen">Deze link is ongeldig of vervangen. Vraag het bestuur om de juiste link.</p>
        </main>
      </>
    );
  }
  return (
    <>
      <ScheidsKop organisatie={g.wedstrijd.organisatie} />
      <main className="mx-auto w-full max-w-lg px-4 py-4">
        <WedstrijdInvoer g={g} toegang={{ token }} terug={null} />
      </main>
    </>
  );
}

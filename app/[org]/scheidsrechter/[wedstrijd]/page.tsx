import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { openWedstrijd } from "@/lib/scheidsrechter";
import { WedstrijdInvoer } from "@/components/scheidsrechter-pagina";

export const metadata: Metadata = { title: "Uitslag invoeren" };

export default async function ScheidsWedstrijd({ params }: PageProps<"/[org]/scheidsrechter/[wedstrijd]">) {
  const { org, wedstrijd } = await params;
  const g = await openWedstrijd({ org, wedstrijd });
  if (!g) notFound();
  return <WedstrijdInvoer g={g} toegang={{ org, wedstrijd }} terug={`/${org}/scheidsrechter`} />;
}

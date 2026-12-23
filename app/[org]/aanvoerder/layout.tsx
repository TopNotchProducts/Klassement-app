import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { huidigeGebruiker } from "@/lib/auth";
import { vereisAanvoerder } from "@/lib/aanvoerder";
import { ScheidsKop } from "@/components/scheidsrechter-pagina";

/** Ingelogde aanvoerder: eigen weergave zonder de publieke of beheernavigatie (zoals de scheidsrechter). */
export default async function AanvoerderLayout({ children, params }: LayoutProps<"/[org]/aanvoerder">) {
  const { org } = await params;
  if (!(await huidigeGebruiker())) redirect(`/login?volgende=${encodeURIComponent(`/${org}/aanvoerder`)}`);
  const a = await vereisAanvoerder(org);
  if (!a) notFound();
  return (
    <>
      <ScheidsKop
        organisatie={a.organisatie}
        rol={a.team ? `aanvoerder · ${a.team.naam}` : "aanvoerder"}
        rechts={
          <Link href="/" className="inline-flex min-h-11 items-center text-sm text-white/80 underline">
            Start
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-4">{children}</main>
    </>
  );
}

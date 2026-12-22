import Link from "next/link";
import { notFound } from "next/navigation";
import { huidigeGebruiker } from "@/lib/auth";
import { vereisScheidsrechter } from "@/lib/scheidsrechter";
import { ScheidsKop } from "@/components/scheidsrechter-pagina";
import { redirect } from "next/navigation";

/** Ingelogde scheidsrechter (of beheerder): eigen weergave zonder de publieke of beheernavigatie. */
export default async function ScheidsLayout({ children, params }: LayoutProps<"/[org]/scheidsrechter">) {
  const { org } = await params;
  if (!(await huidigeGebruiker())) redirect(`/login?volgende=${encodeURIComponent(`/${org}/scheidsrechter`)}`);
  const ctx = await vereisScheidsrechter(org);
  if (!ctx) notFound();
  return (
    <>
      <ScheidsKop
        organisatie={ctx.organisatie}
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

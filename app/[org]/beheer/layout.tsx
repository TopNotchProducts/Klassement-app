import Link from "next/link";
import { vereisBeheerder } from "@/lib/auth";
import { KLASSEMENT, normaliseer } from "@/lib/clubkleur";
import { ClubChip, Woordmerk } from "@/components/merk";
import { BeheerNav } from "./nav";

/** Het beheer is van Klassement (nachtblauw + kalklijn), met een chip van de club die je beheert. */
export default async function BeheerLayout({ children, params }: LayoutProps<"/[org]/beheer">) {
  const { org } = await params;
  const { organisatie } = await vereisBeheerder(org);
  const clubkleur = normaliseer(organisatie.kleur_primair) ?? KLASSEMENT.nacht;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="bg-nacht text-white">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-3 px-4 pt-2 sm:py-3">
          <Link href="/" aria-label="Klassement, start" className="inline-flex min-h-11 items-center">
            <Woordmerk achtervoegsel="beheer" />
          </Link>
          {/* Op een telefoon staat de chip op een eigen regel, zodat de clubnaam leesbaar blijft. */}
          <div className="order-last flex w-full min-w-0 pb-1 sm:order-none sm:w-auto sm:flex-1 sm:justify-end sm:pb-0">
            <ClubChip naam={organisatie.naam} kleur={clubkleur} />
          </div>
          <Link href={`/${org}`} className="inline-flex min-h-11 shrink-0 items-center text-sm text-white/80 underline hover:text-white">
            Publieke site
          </Link>
        </div>
        <BeheerNav slug={org} />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

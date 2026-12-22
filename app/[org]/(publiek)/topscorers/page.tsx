import type { Metadata } from "next";
import Link from "next/link";
import { faseIds, laadClub, topscorers } from "@/lib/publiek";
import { LeegBericht, PaginaTitel, Paneel, TeamLogo } from "@/components/publiek";
import { kiesOnderdeel, OnderdeelPillen } from "../onderdeel-pillen";

export const metadata: Metadata = { title: "Topscorers" };

/** Topscorers van het seizoen of per onderdeel (alleen bevestigde wedstrijden, geen eigen doelpunten). */
export default async function Topscorers({ params, searchParams }: PageProps<"/[org]/topscorers">) {
  const { org } = await params;
  const club = await laadClub(org);
  const gekozen = kiesOnderdeel(club, (await searchParams).o);
  const lijst = await topscorers(club, faseIds(club, gekozen ?? undefined));
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  // Gedeelde plaats bij evenveel doelpunten: 1, 2, 2, 4.
  const posities = lijst.map((s) => lijst.findIndex((x) => x.doelpunten === s.doelpunten) + 1);
  return (
    <>
      <PaginaTitel>Topscorers</PaginaTitel>
      <OnderdeelPillen club={club} pad={`/${org}/topscorers`} gekozen={gekozen} />
      {lijst.length === 0 ? (
        <LeegBericht>Er zijn nog geen doelpunten.</LeegBericht>
      ) : (
        <Paneel>
          <ol className="divide-y divide-lijn">
            {lijst.slice(0, 50).map((s, i) => {
              return (
                <li key={`${s.spelerId}-${s.teamId}`} className="flex min-h-12 items-center gap-3 py-2">
                  <span className="w-6 shrink-0 text-sm text-leisteen tabular-nums">{posities[i]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.naam}</span>
                    <Link href={`/${org}/teams/${s.teamId}`} className="flex min-w-0 items-center gap-1.5 text-sm text-leisteen hover:underline">
                      <TeamLogo team={teams.get(s.teamId)} />
                      <span className="truncate">{teams.get(s.teamId)?.naam}</span>
                    </Link>
                  </span>
                  <span className="cijfers font-kop text-2xl font-bold text-nacht">{s.doelpunten}</span>
                </li>
              );
            })}
          </ol>
        </Paneel>
      )}
    </>
  );
}

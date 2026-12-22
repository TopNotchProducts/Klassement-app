import type { Metadata } from "next";
import Link from "next/link";
import { laadClub } from "@/lib/publiek";
import { LeegBericht, PaginaTitel, Paneel, TeamLogo } from "@/components/publiek";

export const metadata: Metadata = { title: "Teams" };

/** Alle teams van het seizoen, per klasse; teams buiten een klasse onderaan. */
export default async function Teams({ params }: PageProps<"/[org]/teams">) {
  const { org } = await params;
  const club = await laadClub(org);
  const klassen = club.onderdelen.filter((o) => o.vorm === "competitie").flatMap((o) => o.fasen.filter((f) => f.type === "poule").flatMap((f) => f.poules));
  const { data: inschrijvingen } = klassen.length
    ? await club.supabase.from("inschrijving").select("poule_id, team_id").in("poule_id", klassen.map((k) => k.id))
    : { data: [] };
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  const ingedeeld = new Set((inschrijvingen ?? []).map((i) => i.team_id));
  const groepen = [
    ...klassen.map((k) => ({ naam: k.naam, teams: (inschrijvingen ?? []).filter((i) => i.poule_id === k.id).map((i) => teams.get(i.team_id)!).filter(Boolean) })),
    { naam: klassen.length ? "Overige teams" : "Teams", teams: club.teams.filter((t) => !ingedeeld.has(t.id)) },
  ].filter((g) => g.teams.length);
  return (
    <>
      <PaginaTitel>Teams</PaginaTitel>
      {groepen.length === 0 && <LeegBericht>Er zijn nog geen teams.</LeegBericht>}
      {groepen.map((g) => (
        <Paneel key={g.naam} titel={g.naam}>
          <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {[...g.teams].sort((a, b) => a.naam.localeCompare(b.naam, "nl")).map((t) => (
              <li key={t.id}>
                <Link href={`/${org}/teams/${t.id}`} className="flex min-h-12 items-center gap-3 border-b border-lijn py-2 hover:bg-zaal">
                  <TeamLogo team={t} />
                  <span className="truncate font-medium">{t.naam}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Paneel>
      ))}
    </>
  );
}

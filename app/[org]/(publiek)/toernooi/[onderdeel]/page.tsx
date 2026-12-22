import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { favoriet, laadClub, wedstrijden } from "@/lib/publiek";
import { laadStand } from "@/lib/stand";
import { LiveVerversen } from "@/components/publiek-client";
import { Boom, LeegBericht, PaginaTitel, Paneel, StandTabel } from "@/components/publiek";

export async function generateMetadata({ params }: PageProps<"/[org]/toernooi/[onderdeel]">): Promise<Metadata> {
  const { org, onderdeel } = await params;
  return { title: (await laadClub(org)).onderdelen.find((o) => o.id === onderdeel)?.naam ?? "Toernooi" };
}

/** Toernooipagina (beker, supercup): ranglijst of poulestanden, en de knockoutschema's met placeholders. */
export default async function Toernooi({ params }: PageProps<"/[org]/toernooi/[onderdeel]">) {
  const { org, onderdeel: id } = await params;
  const club = await laadClub(org);
  const onderdeel = club.onderdelen.find((o) => o.id === id && o.vorm === "toernooi");
  if (!onderdeel) notFound();
  const fav = await favoriet(club);
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  const basis = `/${org}`;
  const lijst = await wedstrijden(club, onderdeel.fasen.map((f) => f.id));
  const standen = new Map(
    await Promise.all(onderdeel.fasen.filter((f) => f.type !== "knockout").map(async (f) => [f.id, await laadStand(club.supabase, f.id)] as const)),
  );

  return (
    <>
      <LiveVerversen actief={lijst.some((w) => w.status === "bezig")} />
      <PaginaTitel>{onderdeel.naam}</PaginaTitel>
      {onderdeel.fasen.length === 0 && <LeegBericht>De opzet van dit toernooi volgt nog.</LeegBericht>}
      {onderdeel.fasen.map((f) =>
        f.type === "knockout" ? (
          f.brackets.map((b) => {
            const ws = lijst.filter((w) => w.bracketId === b.id);
            return (
              <Paneel key={b.id} titel={b.naam === onderdeel.naam ? "Knockout" : b.naam}>
                {ws.length ? <Boom wedstrijden={ws} naam={b.naam} teams={teams} basis={basis} /> : <p className="text-leisteen">Het schema volgt na de vorige ronde.</p>}
              </Paneel>
            );
          })
        ) : (
          (standen.get(f.id)?.groepen ?? []).map((g) => (
            <Paneel key={`${f.id}-${g.pouleId}`} titel={g.pouleId ? (g.naam === "Alle teams" ? "Ranglijst" : g.naam) : "Ranglijst"}>
              <StandTabel groep={g} teams={teams} favoriet={fav} basis={basis} uitgebreid={false} />
            </Paneel>
          ))
        ),
      )}
    </>
  );
}

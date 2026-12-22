import type { Metadata } from "next";
import Link from "next/link";
import { datumKop } from "@/lib/fase";
import { faseIds, labels, laadClub, vandaag, wedstrijden } from "@/lib/publiek";
import { LiveVerversen } from "@/components/publiek-client";
import { LeegBericht, Paneel, WedstrijdRij } from "@/components/publiek";

export async function generateMetadata({ params }: PageProps<"/[org]">): Promise<Metadata> {
  const { org } = await params;
  return { title: (await laadClub(org)).organisatie.naam };
}

/** Overzicht: de laatste uitslagen, de komende speeldag en het laatste nieuws. */
export default async function Overzicht({ params }: PageProps<"/[org]">) {
  const { org } = await params;
  const club = await laadClub(org);
  const basis = `/${org}`;
  const alle = (await wedstrijden(club, faseIds(club))).filter((w) => w.datum);
  const nu = vandaag();
  const komend = alle.find((w) => w.datum! >= nu && w.status !== "bevestigd")?.datum ?? null;
  const vorige = [...alle].reverse().find((w) => w.datum! < nu && ["bevestigd", "gestaakt"].includes(w.status))?.datum ?? null;
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  const label = labels(club);
  const { data: nieuws } = await club.supabase.from("nieuws").select("id, titel, datum").eq("organisatie_id", club.organisatie.id).order("datum", { ascending: false }).limit(1);

  return (
    <>
      <LiveVerversen actief={alle.some((w) => w.status === "bezig")} />
      {!komend && !vorige && <LeegBericht>Er is nog geen programma.</LeegBericht>}
      {[vorige, komend]
        .filter((d): d is string => !!d)
        .map((d) => (
          <Paneel key={d} titel={d === komend ? (d === nu ? "Vandaag" : "Komende speeldag") : "Laatste uitslagen"} sub={datumKop(d)}>
            <ul className="divide-y divide-lijn">
              {alle
                .filter((w) => w.datum === d)
                .map((w) => (
                  <WedstrijdRij key={w.id} w={w} teams={teams} label={label(w)} basis={basis} />
                ))}
            </ul>
            <Link href={d === komend ? `${basis}/programma` : `${basis}/uitslagen`} className="mt-2 inline-flex min-h-11 items-center text-kalk-donker underline">
              {d === komend ? "Het hele programma" : "Alle uitslagen"}
            </Link>
          </Paneel>
        ))}
      {nieuws?.[0] && (
        <Paneel titel="Nieuws" sub={datumKop(nieuws[0].datum)}>
          <Link href={`${basis}/nieuws`} className="inline-flex min-h-11 items-center font-medium text-nacht underline">
            {nieuws[0].titel}
          </Link>
        </Paneel>
      )}
    </>
  );
}

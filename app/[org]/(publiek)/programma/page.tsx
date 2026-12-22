import type { Metadata } from "next";
import { faseIds, labels, laadClub, vandaag, wedstrijden } from "@/lib/publiek";
import { LiveVerversen } from "@/components/publiek-client";
import { DagLijst, PaginaTitel } from "@/components/publiek";
import { kiesOnderdeel, OnderdeelPillen } from "../onderdeel-pillen";

export const metadata: Metadata = { title: "Programma" };

/** Alle wedstrijden die nog gespeeld moeten worden, per datum, met tijd en veld. */
export default async function Programma({ params, searchParams }: PageProps<"/[org]/programma">) {
  const { org } = await params;
  const club = await laadClub(org);
  const gekozen = kiesOnderdeel(club, (await searchParams).o);
  const nu = vandaag();
  const lijst = (await wedstrijden(club, faseIds(club, gekozen ?? undefined))).filter(
    (w) => (w.datum === null || w.datum >= nu) && !["bevestigd", "gestaakt"].includes(w.status),
  );
  return (
    <>
      <LiveVerversen actief={lijst.some((w) => w.status === "bezig")} />
      <PaginaTitel>Programma</PaginaTitel>
      <OnderdeelPillen club={club} pad={`/${org}/programma`} gekozen={gekozen} />
      <DagLijst wedstrijden={lijst} teams={new Map(club.teams.map((t) => [t.id, t]))} label={labels(club)} basis={`/${org}`} leeg="Er staan geen wedstrijden meer gepland." />
    </>
  );
}

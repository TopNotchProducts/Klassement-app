import type { Metadata } from "next";
import { faseIds, labels, laadClub, vandaag, wedstrijden } from "@/lib/publiek";
import { LiveVerversen } from "@/components/publiek-client";
import { DagLijst, PaginaTitel } from "@/components/publiek";
import { kiesOnderdeel, OnderdeelPillen } from "../onderdeel-pillen";

export const metadata: Metadata = { title: "Uitslagen" };

/** Gespeelde wedstrijden (en afgelaste of uitgestelde), de nieuwste datum bovenaan. */
export default async function Uitslagen({ params, searchParams }: PageProps<"/[org]/uitslagen">) {
  const { org } = await params;
  const club = await laadClub(org);
  const gekozen = kiesOnderdeel(club, (await searchParams).o);
  const nu = vandaag();
  const lijst = (await wedstrijden(club, faseIds(club, gekozen ?? undefined))).filter(
    (w) => w.datum !== null && (["bevestigd", "gestaakt", "bezig"].includes(w.status) || (w.datum < nu && ["afgelast", "uitgesteld"].includes(w.status))),
  );
  return (
    <>
      <LiveVerversen actief={lijst.some((w) => w.status === "bezig")} />
      <PaginaTitel>Uitslagen</PaginaTitel>
      <OnderdeelPillen club={club} pad={`/${org}/uitslagen`} gekozen={gekozen} />
      <DagLijst wedstrijden={lijst} teams={new Map(club.teams.map((t) => [t.id, t]))} label={labels(club)} basis={`/${org}`} nieuwsteEerst leeg="Er zijn nog geen uitslagen." />
    </>
  );
}

import type { Metadata } from "next";
import { favoriet, laadClub } from "@/lib/publiek";
import { leesRegelset, TIEBREAKER_TEKST } from "@/lib/regelset";
import { laadStand } from "@/lib/stand";
import { Pillen } from "@/components/club";
import { LeegBericht, PaginaTitel, Paneel, StandTabel } from "@/components/publiek";

export const metadata: Metadata = { title: "Stand" };

/** Competitiestand per klasse. Het favoriete team (cookie) is gemarkeerd. */
export default async function Stand({ params, searchParams }: PageProps<"/[org]/stand">) {
  const { org } = await params;
  const club = await laadClub(org);
  const zoek = await searchParams;
  const fav = await favoriet(club);
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  const fasen = club.onderdelen.filter((o) => o.vorm === "competitie").flatMap((o) => o.fasen.filter((f) => f.type !== "knockout").map((f) => ({ ...f, onderdeel: o })));
  const klassen = fasen.flatMap((f) => f.poules.map((p) => ({ ...p, faseId: f.id })));
  const gekozen = typeof zoek.k === "string" && klassen.some((k) => k.id === zoek.k) ? zoek.k : null;
  const standen = await Promise.all(fasen.map(async (f) => ({ fase: f, stand: await laadStand(club.supabase, f.id) })));
  const groepen = standen.flatMap(({ fase, stand }) => (stand?.groepen ?? []).map((g) => ({ ...g, fase, regelset: stand!.regelset })));
  const zichtbaar = groepen.filter((g) => !gekozen || g.pouleId === gekozen);
  const tiebreakers = leesRegelset(fasen[0]?.regelset).tiebreakers.map((t) => TIEBREAKER_TEKST[t]);

  return (
    <>
      <PaginaTitel>Stand</PaginaTitel>
      {klassen.length > 1 && (
        <Pillen
          label="Klasse"
          items={[{ label: "Alle klassen", href: `/${org}/stand`, actief: !gekozen }, ...klassen.map((k) => ({ label: k.naam, href: `/${org}/stand?k=${k.id}`, actief: gekozen === k.id }))]}
        />
      )}
      {zichtbaar.length === 0 && <LeegBericht>Er is nog geen stand.</LeegBericht>}
      {zichtbaar.map((g) => (
        <Paneel key={`${g.fase.id}-${g.pouleId}`} titel={g.pouleId ? g.naam : g.fase.onderdeel.naam}>
          <StandTabel groep={g} teams={teams} favoriet={fav} basis={`/${org}`} />
        </Paneel>
      ))}
      {zichtbaar.length > 0 && (
        <p className="text-sm text-leisteen">
          G = gespeeld, W = gewonnen, GL = gelijk, V = verloren, +/- = doelsaldo, P = punten. Bij gelijke punten beslist eerst {zinVan(tiebreakers)}.
          {groepen.some((g) => g.regels.some((r) => r.correctie !== 0)) && " * Inclusief puntencorrectie."}
        </p>
      )}
    </>
  );
}

/** ["doelsaldo", "onderling resultaat", "loting"] → "doelsaldo, dan onderling resultaat en daarna loting". */
function zinVan(delen: string[]): string {
  if (delen.length <= 1) return delen[0] ?? "loting";
  return `${delen.slice(0, -1).join(", dan ")} en daarna ${delen.at(-1)}`;
}

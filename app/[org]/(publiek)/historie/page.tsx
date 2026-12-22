import type { Metadata } from "next";
import { laadClub } from "@/lib/publiek";
import { LeegBericht, PaginaTitel, Paneel } from "@/components/publiek";

export const metadata: Metadata = { title: "Historie" };

/** Archief van vóór de app: eindstanden, bekerwinnaars en topscorers per seizoen. */
export default async function Historie({ params }: PageProps<"/[org]/historie">) {
  const { org } = await params;
  const club = await laadClub(org);
  const id = club.organisatie.id;
  const [{ data: standen }, { data: bekers }, { data: scorers }] = await Promise.all([
    club.supabase.from("historie_eindstand").select("seizoen_naam, onderdeel_naam, positie, team_naam, gespeeld, punten").eq("organisatie_id", id),
    club.supabase.from("historie_bekerwinnaar").select("seizoen_naam, beker_naam, winnaar_team_naam, finalist_team_naam, uitslag").eq("organisatie_id", id),
    club.supabase.from("historie_topscorer").select("seizoen_naam, onderdeel_naam, speler_naam, team_naam, doelpunten").eq("organisatie_id", id),
  ]);
  const seizoenen = [...new Set([...(standen ?? []), ...(bekers ?? []), ...(scorers ?? [])].map((r) => r.seizoen_naam))].sort().reverse();
  return (
    <>
      <PaginaTitel>Historie</PaginaTitel>
      {seizoenen.length === 0 && <LeegBericht>Er is nog geen historie.</LeegBericht>}
      {seizoenen.map((s) => {
        const eind = (standen ?? []).filter((r) => r.seizoen_naam === s);
        const onderdelen = [...new Set(eind.map((r) => r.onderdeel_naam))];
        return (
          <Paneel key={s} titel={`Seizoen ${s}`}>
            {(bekers ?? [])
              .filter((b) => b.seizoen_naam === s)
              .map((b) => (
                <p key={b.beker_naam} className="mb-2">
                  <span className="font-semibold">{b.beker_naam}:</span> {b.winnaar_team_naam}
                  {b.finalist_team_naam && <span className="text-leisteen"> (finale tegen {b.finalist_team_naam}{b.uitslag ? `, ${b.uitslag}` : ""})</span>}
                </p>
              ))}
            {(scorers ?? [])
              .filter((t) => t.seizoen_naam === s)
              .map((t) => (
                <p key={`${t.onderdeel_naam}-${t.speler_naam}`} className="mb-2">
                  <span className="font-semibold">Topscorer{t.onderdeel_naam ? ` ${t.onderdeel_naam.toLowerCase()}` : ""}:</span> {t.speler_naam}
                  {t.team_naam && <span className="text-leisteen"> ({t.team_naam})</span>} · {t.doelpunten} doelpunten
                </p>
              ))}
            {onderdelen.map((o) => (
              <div key={o} className="mt-3">
                <h3 className="mb-1 text-base text-leisteen">Eindstand {o}</h3>
                <table className="w-full text-sm">
                  <tbody>
                    {eind
                      .filter((r) => r.onderdeel_naam === o)
                      .sort((a, b) => a.positie - b.positie)
                      .map((r) => (
                        <tr key={r.positie} className="border-t border-lijn">
                          <td className="w-8 py-2 text-leisteen">{r.positie}</td>
                          <td className="py-2">{r.team_naam}</td>
                          <td className="w-10 py-2 text-right text-leisteen">{r.gespeeld ?? ""}</td>
                          <td className="w-10 py-2 text-right font-kop text-base font-bold">{r.punten ?? ""}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ))}
          </Paneel>
        );
      })}
    </>
  );
}

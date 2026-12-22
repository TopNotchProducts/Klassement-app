import type { Metadata } from "next";
import { datumKop } from "@/lib/fase";
import { laadClub } from "@/lib/publiek";
import { LeegBericht, PaginaTitel, Paneel } from "@/components/publiek";

export const metadata: Metadata = { title: "Nieuws" };

/** Nieuwsberichten, het nieuwste bovenaan. Titels volgen "Label: naam". */
export default async function Nieuws({ params }: PageProps<"/[org]/nieuws">) {
  const { org } = await params;
  const club = await laadClub(org);
  const { data } = await club.supabase.from("nieuws").select("id, titel, datum, inhoud").eq("organisatie_id", club.organisatie.id).order("datum", { ascending: false });
  return (
    <>
      <PaginaTitel>Nieuws</PaginaTitel>
      {(data ?? []).length === 0 && <LeegBericht>Er is nog geen nieuws.</LeegBericht>}
      {(data ?? []).map((n) => {
        const [label, ...rest] = n.titel.split(": ");
        return (
          <Paneel key={n.id}>
            <p className="text-sm text-leisteen">{datumKop(n.datum)}</p>
            <h2 className="text-xl text-nacht">
              {rest.length ? (
                <>
                  <span className="text-kalk-donker">{label}:</span> {rest.join(": ")}
                </>
              ) : (
                n.titel
              )}
            </h2>
            {n.inhoud && <p className="mt-2 whitespace-pre-line">{n.inhoud}</p>}
          </Paneel>
        );
      })}
    </>
  );
}

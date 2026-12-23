import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { vandaag } from "@/lib/publiek";
import { vereisAanvoerder } from "@/lib/aanvoerder";
import { eerste } from "@/lib/stand";
import { Melding } from "@/components/ui";

export const metadata: Metadata = { title: "Aanvoerder" };

/** De komende wedstrijden van het team van de aanvoerder, met per wedstrijd of de spelerslijst al is doorgegeven. */
export default async function AanvoerderOverzicht({ params, searchParams }: PageProps<"/[org]/aanvoerder">) {
  const { org } = await params;
  const zoek = await searchParams;
  const a = await vereisAanvoerder(org);
  if (!a) notFound();
  if (!a.team) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl text-nacht">Aanvoerder</h1>
        <Melding zoek={zoek} />
        <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">
          {a.gekoppeld
            ? `Je zit ${a.seizoen ? `in ${a.seizoen.naam} ` : ""}nog niet in de selectie van een team. Vraag het bestuur om je aan een team toe te voegen.`
            : "Je account is nog niet aan een speler gekoppeld. Vraag het bestuur om dat te doen (Beheer → Leden)."}
        </p>
      </div>
    );
  }
  const team = a.team;
  const { data: rijen } = await a.db
    .from("wedstrijd")
    .select("id, datum, starttijd, status, thuis_team_id, uit_team_id, veld (naam), fase!inner (onderdeel!inner (naam, seizoen_id))")
    .eq("organisatie_id", a.organisatie.id)
    .eq("fase.onderdeel.seizoen_id", a.seizoen!.id)
    .or(`thuis_team_id.eq.${team.id},uit_team_id.eq.${team.id}`)
    .in("status", ["gepland", "bezig"])
    .gte("datum", vandaag())
    .order("datum")
    .order("starttijd")
    .limit(12);
  const lijst = rijen ?? [];
  const tegenIds = lijst.map((w) => (w.thuis_team_id === team.id ? w.uit_team_id : w.thuis_team_id)).filter((x): x is string => !!x);
  const [{ data: teams }, { data: opgegeven }] = await Promise.all([
    tegenIds.length ? a.db.from("team").select("id, naam").in("id", tegenIds) : Promise.resolve({ data: [] as { id: string; naam: string }[] }),
    lijst.length ? a.db.from("spelerslijst").select("wedstrijd_id").eq("team_id", team.id).in("wedstrijd_id", lijst.map((w) => w.id)) : Promise.resolve({ data: [] as { wedstrijd_id: string }[] }),
  ]);
  const naam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const aantal = new Map<string, number>();
  for (const r of opgegeven ?? []) aantal.set(r.wedstrijd_id, (aantal.get(r.wedstrijd_id) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl text-nacht">{team.naam}</h1>
        <p className="text-leisteen">Geef per wedstrijd door welke spelers meedoen. De scheidsrechter kiest de doelpuntenmakers dan uit die lijst. Niet verplicht.</p>
      </div>
      <Melding zoek={zoek} />
      {lijst.length === 0 && <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">Er staan geen wedstrijden meer gepland.</p>}
      <ul className="flex flex-col gap-2">
        {lijst.map((w) => {
          const thuis = w.thuis_team_id === team.id;
          const tegen = naam.get((thuis ? w.uit_team_id : w.thuis_team_id) ?? "") ?? "Nog onbekend";
          const n = aantal.get(w.id) ?? 0;
          return (
            <li key={w.id}>
              <Link href={`/${org}/aanvoerder/${w.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border border-lijn bg-white p-3 active:bg-zaal">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-leisteen">
                    {[datumKop(w.datum!), w.starttijd?.slice(0, 5), eerste(w.veld)?.naam, eerste(eerste(w.fase)?.onderdeel)?.naam].filter(Boolean).join(" · ")}
                  </span>
                  <span className="block truncate font-semibold">
                    {thuis ? "Thuis" : "Uit"} tegen {tegen}
                  </span>
                </span>
                {n > 0 ? (
                  <span className="shrink-0 rounded-full bg-kalk-tint px-2.5 py-1 text-xs font-semibold text-nacht">✓ {n} spelers</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-zaal px-2.5 py-1 text-xs font-medium text-leisteen">Nog doorgeven</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

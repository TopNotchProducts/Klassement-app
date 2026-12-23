import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { vandaag, type PubliekeWedstrijd } from "@/lib/publiek";
import { vereisAanvoerder } from "@/lib/aanvoerder";
import { eerste } from "@/lib/stand";
import { Melding } from "@/components/ui";
import { Paneel, WedstrijdRij } from "@/components/publiek";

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
    .select("id, fase_id, datum, starttijd, status, thuis_team_id, uit_team_id, veld (naam), fase!inner (onderdeel!inner (naam, seizoen_id))")
    .eq("organisatie_id", a.organisatie.id)
    .eq("fase.onderdeel.seizoen_id", a.seizoen!.id)
    .or(`thuis_team_id.eq.${team.id},uit_team_id.eq.${team.id}`)
    .in("status", ["gepland", "bezig"])
    .gte("datum", vandaag())
    .order("datum")
    .order("starttijd")
    .limit(12);
  const lijst = rijen ?? [];
  const ids = [...new Set(lijst.flatMap((w) => [w.thuis_team_id, w.uit_team_id]).filter((x): x is string => !!x))];
  const [{ data: teams }, { data: opgegeven }] = await Promise.all([
    ids.length ? a.db.from("team").select("id, naam").in("id", ids) : Promise.resolve({ data: [] as { id: string; naam: string }[] }),
    lijst.length
      ? a.db.from("spelerslijst").select("wedstrijd_id").eq("team_id", team.id).in("wedstrijd_id", lijst.map((w) => w.id))
      : Promise.resolve({ data: [] as { wedstrijd_id: string }[] }),
  ]);
  const teamMap = new Map((teams ?? []).map((t) => [t.id, t]));
  const aantal = new Map<string, number>();
  for (const r of opgegeven ?? []) aantal.set(r.wedstrijd_id, (aantal.get(r.wedstrijd_id) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl text-nacht">{team.naam}</h1>
        <p className="text-leisteen">Geef per wedstrijd door welke spelers meedoen, tot de wedstrijd begint. De scheidsrechter kiest de doelpuntenmakers en kaarten dan uit die lijst. Niet verplicht.</p>
      </div>
      <Melding zoek={zoek} />
      {lijst.length === 0 ? (
        <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">Er staan geen wedstrijden meer gepland.</p>
      ) : (
        <Paneel titel="Programma">
          <ul className="divide-y divide-lijn">
            {lijst.map((w) => {
              const n = aantal.get(w.id) ?? 0;
              const pw: PubliekeWedstrijd = {
                id: w.id,
                faseId: w.fase_id,
                pouleId: null,
                bracketId: null,
                ronde: null,
                slot: null,
                datum: w.datum,
                starttijd: w.starttijd?.slice(0, 5) ?? null,
                status: w.status,
                thuis: w.thuis_team_id,
                uit: w.uit_team_id,
                veld: eerste(w.veld)?.naam ?? null,
                scoreThuis: null,
                scoreUit: null,
                strafschoppen: null,
                winnaarNaar: null,
                winnaarSlot: null,
              };
              return (
                <WedstrijdRij
                  key={w.id}
                  w={pw}
                  teams={teamMap}
                  basis={`/${org}`}
                  href={`/${org}/aanvoerder/${w.id}`}
                  boven={[kortDatum(w.datum!), pw.starttijd, eerste(eerste(w.fase)?.onderdeel)?.naam, pw.veld].filter(Boolean).join(" · ")}
                  onder={
                    w.status !== "gepland" ? (
                      <span className="rounded-full bg-zaal px-2.5 py-0.5 text-xs font-medium text-leisteen">Begonnen: lijst ligt vast</span>
                    ) : n > 0 ? (
                      <span className="rounded-full bg-kalk-tint px-2.5 py-0.5 text-xs font-semibold text-nacht">✓ {n} spelers doorgegeven</span>
                    ) : (
                      <span className="rounded-full bg-zaal px-2.5 py-0.5 text-xs font-medium text-leisteen">Spelerslijst nog doorgeven</span>
                    )
                  }
                />
              );
            })}
          </ul>
        </Paneel>
      )}
    </div>
  );
}

const kortDatum = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });

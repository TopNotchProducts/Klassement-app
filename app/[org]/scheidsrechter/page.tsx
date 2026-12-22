import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { vandaag } from "@/lib/publiek";
import { vereisScheidsrechter } from "@/lib/scheidsrechter";
import { eerste } from "@/lib/stand";
import { LivePil } from "@/components/club";

export const metadata: Metadata = { title: "Scheidsrechter" };

/**
 * Wedstrijden voor de ingelogde scheidsrechter: standaard die van vandaag (op tijd), met
 * "Toon alle wedstrijden" om een verplaatste wedstrijd of een oude uitslag te openen.
 */
export default async function ScheidsOverzicht({ params, searchParams }: PageProps<"/[org]/scheidsrechter">) {
  const { org } = await params;
  const alle = (await searchParams).alle === "1";
  const ctx = await vereisScheidsrechter(org);
  if (!ctx) notFound();
  const nu = vandaag();
  let q = ctx.db
    .from("wedstrijd")
    .select("id, datum, starttijd, status, thuis_team_id, uit_team_id, veld (naam), wedstrijd_uitslag (score_thuis, score_uit)")
    .eq("organisatie_id", ctx.organisatie.id)
    .in("status", ["gepland", "bezig", "bevestigd"])
    .not("thuis_team_id", "is", null)
    .not("uit_team_id", "is", null)
    .not("datum", "is", null);
  q = alle ? q.gte("datum", plusDagen(nu, -60)).lte("datum", plusDagen(nu, 60)) : q.eq("datum", nu);
  const [{ data: rijen }, { data: teams }] = await Promise.all([
    q.order("datum").order("starttijd").limit(1000),
    ctx.db.from("team").select("id, naam").eq("organisatie_id", ctx.organisatie.id),
  ]);
  const naam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const lijst = rijen ?? [];
  const secties = alle
    ? [
        { titel: "Komende wedstrijden", ws: lijst.filter((w) => w.datum! >= nu) },
        { titel: "Gespeelde wedstrijden", ws: lijst.filter((w) => w.datum! < nu).reverse() },
      ]
    : [{ titel: null, ws: lijst }];
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl text-nacht">{alle ? "Alle wedstrijden" : "Wedstrijden vandaag"}</h1>
      {lijst.length === 0 && <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">{alle ? "Geen wedstrijden gevonden." : "Vandaag staan er geen wedstrijden gepland."}</p>}
      {secties
        .filter((s) => s.ws.length)
        .map((s) => (
          <section key={s.titel ?? "vandaag"} className="flex flex-col gap-2">
            {s.titel && <h2 className="text-xl text-nacht">{s.titel}</h2>}
            {[...new Set(s.ws.map((w) => w.datum!))].map((d) => (
              <div key={d} className="flex flex-col gap-2">
                {alle && <h3 className="text-base text-leisteen">{datumKop(d)}</h3>}
                <ul className="flex flex-col gap-2">
                  {s.ws
                    .filter((w) => w.datum === d)
                    .map((w) => {
                      const u = eerste(w.wedstrijd_uitslag);
                      return (
                        <li key={w.id}>
                          <Link href={`/${org}/scheidsrechter/${w.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border border-lijn bg-white p-3 active:bg-zaal">
                            <span className="w-12 shrink-0">
                              <span className="block font-kop text-lg font-bold text-nacht tabular-nums">{w.starttijd?.slice(0, 5)}</span>
                              <span className="block text-xs text-leisteen">{eerste(w.veld)?.naam}</span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold">{naam.get(w.thuis_team_id!)}</span>
                              <span className="block truncate font-semibold">{naam.get(w.uit_team_id!)}</span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              {w.status === "bezig" && <LivePil />}
                              {w.status === "bevestigd" && <span className="text-xs text-kalk-donker">Bevestigd</span>}
                              {u && w.status !== "gepland" && (
                                <span className="cijfers font-kop text-xl font-bold">
                                  {u.score_thuis}–{u.score_uit}
                                </span>
                              )}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </section>
        ))}
      <Link
        href={alle ? `/${org}/scheidsrechter` : `/${org}/scheidsrechter?alle=1`}
        className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-lijn bg-white text-lg font-semibold text-nacht active:bg-zaal"
      >
        {alle ? "Alleen vandaag tonen" : "Toon alle wedstrijden"}
      </Link>
    </div>
  );
}

function plusDagen(d: string, n: number) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

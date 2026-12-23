import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { vandaag } from "@/lib/publiek";
import { vereisScheidsrechter } from "@/lib/scheidsrechter";
import { eerste } from "@/lib/stand";
import { LivePil, Pillen } from "@/components/club";

export const metadata: Metadata = { title: "Scheidsrechter" };

/**
 * Wedstrijden voor de ingelogde scheidsrechter, in twee tabs:
 * - Komend: standaard alleen de eerstvolgende speeldag (vandaag als er vandaag gespeeld wordt);
 *   "Ook latere speeldagen tonen" laat de rest zien.
 * - Gespeeld: eerdere speeldagen, nieuwste eerst (om een uitslag achteraf aan te passen).
 */
export default async function ScheidsOverzicht({ params, searchParams }: PageProps<"/[org]/scheidsrechter">) {
  const { org } = await params;
  const zoek = await searchParams;
  const gespeeld = zoek.tab === "gespeeld";
  const alle = zoek.alle === "1";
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
  q = gespeeld ? q.lt("datum", nu).gte("datum", plusDagen(nu, -120)) : q.gte("datum", nu).lte("datum", plusDagen(nu, 120));
  const [{ data: rijen }, { data: teams }] = await Promise.all([
    q.order("datum", { ascending: !gespeeld }).order("starttijd").limit(1000),
    ctx.db.from("team").select("id, naam").eq("organisatie_id", ctx.organisatie.id),
  ]);
  const naam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const lijst = rijen ?? [];
  const datums = [...new Set(lijst.map((w) => w.datum!))];
  const getoond = gespeeld || alle ? datums : datums.slice(0, 1);
  const basis = `/${org}/scheidsrechter`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl text-nacht">Wedstrijden</h1>
      <Pillen
        label="Welke wedstrijden"
        items={[
          { label: "Komend", href: basis, actief: !gespeeld },
          { label: "Gespeeld", href: `${basis}?tab=gespeeld`, actief: gespeeld },
        ]}
      />
      {lijst.length === 0 && (
        <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">{gespeeld ? "Nog geen gespeelde wedstrijden." : "Er staan geen wedstrijden meer gepland."}</p>
      )}
      {getoond.map((d, i) => {
        const ws = lijst.filter((w) => w.datum === d);
        return (
          <section key={d} className="flex flex-col gap-2">
            <h2 className="text-xl text-nacht">
              {d === nu ? "Vandaag" : datumKop(d)}
              {!gespeeld && i === 0 && d !== nu && <span className="font-sans text-base font-normal text-leisteen"> · eerstvolgende speeldag</span>}
              {d === nu && <span className="font-sans text-base font-normal text-leisteen"> · {datumKop(d)}</span>}
            </h2>
            <ul className="flex flex-col gap-2">
              {ws.map((w) => {
                const u = eerste(w.wedstrijd_uitslag);
                const open = gespeeld && w.status !== "bevestigd";
                return (
                  <li key={w.id}>
                    <Link
                      href={`${basis}/${w.id}`}
                      className={`flex min-h-16 items-center gap-3 rounded-2xl border bg-white p-3 active:bg-zaal ${w.status === "bezig" ? "border-nacht" : open ? "border-amber-300" : "border-lijn"}`}
                    >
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
                        {w.status === "bevestigd" && <span className="text-xs font-medium text-kalk-donker">✓ Bevestigd</span>}
                        {open && <span className="text-xs font-medium text-amber-900">Nog invullen</span>}
                        {u && w.status !== "gepland" && (
                          <span className="cijfers font-kop text-xl font-bold text-nacht">
                            {u.score_thuis}–{u.score_uit}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!gespeeld && datums.length > 1 && (
        <Link
          href={alle ? basis : `${basis}?alle=1`}
          className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-lijn bg-white font-semibold text-nacht active:bg-zaal"
        >
          {alle ? "Alleen de eerstvolgende speeldag" : `Ook latere speeldagen tonen (${datums.length - 1})`}
        </Link>
      )}
    </div>
  );
}

function plusDagen(d: string, n: number) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

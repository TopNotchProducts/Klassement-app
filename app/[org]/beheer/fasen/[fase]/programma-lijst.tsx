// Programma per datum → per veld → tijden. Tik op een wedstrijd voor de bewerkpagina (verplaatsen,
// ruilen). Per speeldag kun je de hele dag in één keer verplaatsen.
import Link from "next/link";
import { datumKop, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";

export interface LijstWedstrijd {
  id: string;
  status: string;
  starttijd: string | null;
  thuis: string;
  uit: string;
  klasse: string | null;
  score: string | null;
}

export interface LijstDag {
  datum: string | null;
  velden: { veldId: string | null; naam: string | null; wedstrijden: LijstWedstrijd[] }[];
}

const STATUS_KLEUR: Record<string, string> = {
  bezig: "bg-blue-100 text-blue-900",
  bevestigd: "bg-green-100 text-green-900",
  afgelast: "bg-red-100 text-red-900",
  uitgesteld: "bg-orange-100 text-orange-900",
  gestaakt: "bg-red-100 text-red-900",
};

const verplaatsbaar = (w: LijstWedstrijd) => ["concept", "gepland", "uitgesteld"].includes(w.status);

export function ProgrammaLijst({ dagen, basis }: { dagen: LijstDag[]; basis: string }) {
  return (
    <div className="flex flex-col gap-4">
      {dagen.map((dag) => (
        <section key={dag.datum ?? "zonder"} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-lg font-semibold text-zinc-900">{dag.datum ? datumKop(dag.datum) : "Nog zonder datum"}</h2>
            {dag.datum &&
              (dag.velden.some((v) => v.wedstrijden.some(verplaatsbaar)) ? (
                <Link href={`${basis}/speeldag/${dag.datum}`} className="inline-flex min-h-11 items-center text-sm text-zinc-600 underline">
                  Speeldag verplaatsen
                </Link>
              ) : (
                <span aria-disabled className="inline-flex min-h-11 cursor-not-allowed items-center text-sm text-zinc-400" title="Alles op deze dag is al gespeeld">
                  Speeldag verplaatsen
                </span>
              ))}
          </div>
          <div className="flex flex-col gap-3">
            {dag.velden.map((veld) => (
              <div key={veld.veldId ?? "geen"}>
                {(veld.naam || dag.velden.length > 1) && <h3 className="mb-1 text-sm font-semibold text-zinc-600">{veld.naam ?? "Nog geen veld"}</h3>}
                <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
                  {veld.wedstrijden.map((w) => (
                    <li key={w.id}>
                      <Link href={`${basis}/wedstrijd/${w.id}`} className="flex min-h-11 items-center gap-3 py-1.5 hover:bg-zinc-50">
                        <span className="w-16 shrink-0 self-start pt-0.5 sm:w-12 sm:self-center sm:pt-0">
                          <span className="block tabular-nums text-zinc-500">{w.starttijd?.slice(0, 5) ?? "—"}</span>
                          {w.klasse && <span className="block truncate text-xs text-zinc-500 sm:hidden">{w.klasse}</span>}
                        </span>
                        {w.klasse && <span className="hidden w-28 shrink-0 truncate text-sm text-zinc-500 sm:block">{w.klasse}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block sm:inline">{w.thuis}</span>
                          <span className="hidden text-zinc-400 sm:inline"> – </span>
                          <span className="block sm:inline">{w.uit}</span>
                        </span>
                        {w.score && <span className="font-semibold tabular-nums">{w.score}</span>}
                        {STATUS_KLEUR[w.status] && (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_KLEUR[w.status]}`}>
                            {WEDSTRIJD_STATUS_TEKST[w.status as keyof typeof WEDSTRIJD_STATUS_TEKST]}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

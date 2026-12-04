import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { eerste, laadStand } from "@/lib/stand";
import { createClient } from "@/lib/supabase/server";
import { ClubKop, LivePil } from "@/components/club";

/**
 * Startpagina van een club (publiek, zonder login): het programma van de eerstvolgende speeldag
 * met de laatste uitslagen, en de standen. De volledige publieke pagina's volgen in Fase 4.
 */
export async function generateMetadata({ params }: PageProps<"/[org]">): Promise<Metadata> {
  const { org } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("organisatie").select("naam").eq("slug", org).maybeSingle();
  return { title: data?.naam ?? "Club" };
}

type Rij = {
  id: string;
  datum: string | null;
  starttijd: string | null;
  status: string;
  thuis_team_id: string | null;
  uit_team_id: string | null;
  veld: { naam: string } | { naam: string }[] | null;
  wedstrijd_uitslag: { score_thuis: number; score_uit: number } | { score_thuis: number; score_uit: number }[] | null;
};

export default async function ClubStart({ params, searchParams }: PageProps<"/[org]">) {
  const { org } = await params;
  const zoek = await searchParams;
  const tab = zoek.tab === "stand" ? "stand" : "programma";
  const mijnTeam = typeof zoek.team === "string" ? zoek.team : null;
  const supabase = await createClient();
  const { data: organisatie } = await supabase.from("organisatie").select("id, naam, logo_url").eq("slug", org).maybeSingle();
  if (!organisatie) notFound();

  // Het lopende seizoen: actief, anders het nieuwste.
  const { data: seizoenen } = await supabase
    .from("seizoen")
    .select("id, naam, status, onderdeel (id, naam, vorm, volgorde, fase (id, type, volgorde))")
    .eq("organisatie_id", organisatie.id)
    .order("naam", { ascending: false });
  const seizoen = (seizoenen ?? []).find((s) => s.status === "actief") ?? seizoenen?.[0] ?? null;
  const fasen = seizoen
    ? [...seizoen.onderdeel]
        .sort((a, b) => Number(b.vorm === "competitie") - Number(a.vorm === "competitie") || a.volgorde - b.volgorde)
        .flatMap((o) => [...o.fase].sort((a, b) => a.volgorde - b.volgorde).map((f) => ({ ...f, onderdeel: o })))
    : [];
  const faseIds = fasen.map((f) => f.id);

  const { data: teams } = await supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam");
  const teamNaam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const naam = (id: string | null) => (id ? teamNaam.get(id) ?? "?" : "nog onbekend");

  const basis = `/${org}`;
  const metTeam = (extra: string) => `${basis}?${extra}${mijnTeam ? `&team=${mijnTeam}` : ""}`;
  const tabs = [
    { label: "Programma", href: metTeam("tab=programma"), actief: tab === "programma" },
    { label: "Stand", href: metTeam("tab=stand"), actief: tab === "stand" },
  ];

  return (
    <>
      <ClubKop naam={organisatie.naam} logo={organisatie.logo_url} ondertitel={seizoen?.naam} tabs={tabs} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-xs">
            <span className="text-sm font-medium text-inkt">Mijn team</span>
            <select
              name="team"
              defaultValue={mijnTeam ?? ""}
              className="min-h-11 w-full rounded-knop border border-leisteen/40 bg-white px-3 text-base text-inkt"
            >
              <option value="">Geen</option>
              {(teams ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.naam}
                </option>
              ))}
            </select>
          </label>
          <button className="inline-flex min-h-11 items-center justify-center rounded-knop bg-club px-4 font-semibold text-club-tekst hover:brightness-95">
            Tonen
          </button>
        </form>

        {!seizoen || faseIds.length === 0 ? (
          <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">Er is nog geen programma.</p>
        ) : tab === "programma" ? (
          <Programma supabase={supabase} faseIds={faseIds} naam={naam} mijnTeam={mijnTeam} />
        ) : (
          <Standen supabase={supabase} fasen={fasen.filter((f) => f.type !== "knockout")} mijnTeam={mijnTeam} />
        )}
      </main>
    </>
  );
}

type Supa = Awaited<ReturnType<typeof createClient>>;

async function Programma({
  supabase,
  faseIds,
  naam,
  mijnTeam,
}: {
  supabase: Supa;
  faseIds: string[];
  naam: (id: string | null) => string;
  mijnTeam: string | null;
}) {
  const { data } = await supabase
    .from("wedstrijd")
    .select("id, datum, starttijd, status, thuis_team_id, uit_team_id, veld (naam), wedstrijd_uitslag (score_thuis, score_uit)")
    .in("fase_id", faseIds)
    .neq("status", "concept")
    .not("datum", "is", null)
    .order("datum")
    .order("starttijd");
  const alle = (data ?? []) as Rij[];
  const vandaag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
  const komend = alle.find((w) => w.datum! >= vandaag)?.datum ?? null;
  const vorige = [...alle].reverse().find((w) => w.datum! < vandaag && ["bevestigd", "gestaakt"].includes(w.status))?.datum ?? null;
  const dagen = [vorige, komend].filter((d): d is string => !!d);
  if (dagen.length === 0) return <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">Er is nog geen programma.</p>;

  return (
    <>
      {dagen.map((d) => (
        <section key={d} className="rounded-xl border border-lijn bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-xl">
            {d === komend ? "Komende speeldag" : "Laatste uitslagen"} <span className="font-sans text-base font-normal text-leisteen">· {datumKop(d)}</span>
          </h2>
          <ul className="divide-y divide-lijn">
            {alle
              .filter((w) => w.datum === d)
              .map((w) => {
                const u = eerste(w.wedstrijd_uitslag);
                const eigen = mijnTeam && (w.thuis_team_id === mijnTeam || w.uit_team_id === mijnTeam);
                return (
                  <li
                    key={w.id}
                    className={`flex min-h-12 items-center gap-3 py-2 ${eigen ? "-mx-2 border-l-[3px] border-club-streep bg-club-tint px-2" : ""}`}
                  >
                    <span className="w-12 shrink-0 text-sm text-leisteen tabular-nums">{w.starttijd?.slice(0, 5)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block">{naam(w.thuis_team_id)}</span>
                      <span className="block">{naam(w.uit_team_id)}</span>
                    </span>
                    {w.status === "bezig" && <LivePil />}
                    {u && ["bezig", "bevestigd", "gestaakt"].includes(w.status) ? (
                      <span className="font-kop text-xl font-bold tabular-nums">
                        {u.score_thuis}–{u.score_uit}
                      </span>
                    ) : (
                      <span className="text-sm text-leisteen">{eerste(w.veld)?.naam}</span>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}

async function Standen({
  supabase,
  fasen,
  mijnTeam,
}: {
  supabase: Supa;
  fasen: { id: string; onderdeel: { naam: string } }[];
  mijnTeam: string | null;
}) {
  const standen = await Promise.all(fasen.map(async (f) => ({ fase: f, stand: await laadStand(supabase, f.id) })));
  return (
    <>
      {standen.flatMap(({ fase, stand }) =>
        (stand?.groepen ?? []).map((g) => (
          <section key={`${fase.id}-${g.pouleId}`} className="rounded-xl border border-lijn bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-xl">
              {g.pouleId && g.naam !== fase.onderdeel.naam ? `${fase.onderdeel.naam} · ${g.naam}` : fase.onderdeel.naam}
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-leisteen">
                  <th className="w-8 py-1 font-medium">#</th>
                  <th className="py-1 font-medium">Team</th>
                  <th className="w-8 py-1 text-right font-medium">G</th>
                  <th className="w-10 py-1 text-right font-medium">+/-</th>
                  <th className="w-10 py-1 text-right font-medium">P</th>
                </tr>
              </thead>
              <tbody>
                {g.regels.map((r) => {
                  const eigen = r.teamId === mijnTeam;
                  return (
                    <tr key={r.teamId} className={`border-t border-lijn ${eigen ? "bg-club-tint" : ""}`}>
                      <td className={`py-2 pl-1 text-leisteen ${eigen ? "border-l-[3px] border-club-streep" : ""}`}>{r.positie}</td>
                      <td className={`py-2 ${eigen ? "font-semibold" : ""}`}>{r.naam}</td>
                      <td className="py-2 text-right">{r.gespeeld}</td>
                      <td className="py-2 text-right">{r.saldo > 0 ? `+${r.saldo}` : r.saldo}</td>
                      <td className="py-2 text-right font-kop text-base font-bold">{r.punten}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )),
      )}
      <p className="text-sm text-leisteen">
        G = gespeeld, +/- = doelsaldo, P = punten. <Link href="?tab=programma" className="underline">Naar het programma</Link>
      </p>
    </>
  );
}

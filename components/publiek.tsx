// Bouwstenen van de publieke pagina's (server components, werken zonder JavaScript).
// Klassement-stijl (docs/huisstijl.md); favoriet team alleen gemarkeerd in de stand.
import Link from "next/link";
import type { ReactNode } from "react";
import { datumKop, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";
import { rondeNaam } from "@/lib/knockout";
import type { PubliekeWedstrijd, Team } from "@/lib/publiek";
import type { StandGroep } from "@/lib/stand";
import { FAVORIET_STREEP, LivePil } from "./club";
import { initialen } from "./merk";

export function Paneel({ titel, sub, children, className = "" }: { titel?: ReactNode; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-lijn bg-white p-4 shadow-sm ${className}`}>
      {titel && (
        <h2 className="mb-2 text-xl text-nacht">
          {titel} {sub && <span className="font-sans text-base font-normal text-leisteen">· {sub}</span>}
        </h2>
      )}
      {children}
    </section>
  );
}

export function LeegBericht({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-lijn bg-white p-4 text-leisteen">{children}</p>;
}

export function PaginaTitel({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-1">
      <h1 className="text-2xl text-nacht">{children}</h1>
      {sub && <p className="text-leisteen">{sub}</p>}
    </div>
  );
}

/** Teamlogo (met toestemming) of initialen; klein in lijsten, groot op de teampagina. */
export function TeamLogo({ team, groot = false }: { team: Team | undefined; groot?: boolean }) {
  const maat = groot ? "size-20 rounded-2xl text-xl" : "size-7 rounded-md text-[10px]";
  if (team?.logo) {
    // eslint-disable-next-line @next/next/no-img-element -- logo uit Supabase Storage, wisselend formaat
    return <img src={team.logo} alt="" className={`${maat} shrink-0 border border-lijn bg-white object-contain p-0.5`} />;
  }
  return (
    <span aria-hidden className={`${maat} inline-flex shrink-0 items-center justify-center bg-zaal font-bold text-leisteen`}>
      {initialen(team?.naam ?? "?")}
    </span>
  );
}

const BIJZONDER: Partial<Record<PubliekeWedstrijd["status"], string>> = {
  afgelast: "bg-red-50 text-red-800",
  uitgesteld: "bg-orange-50 text-orange-900",
  gestaakt: "bg-red-50 text-red-800",
};

/** Programma of uitslagen per datum: tijd, teams (elk op een eigen regel), score of veld. */
export function DagLijst({
  wedstrijden,
  teams,
  label,
  basis,
  nieuwsteEerst = false,
  leeg,
}: {
  wedstrijden: PubliekeWedstrijd[];
  teams: Map<string, Team>;
  label?: (w: PubliekeWedstrijd) => string;
  basis: string;
  nieuwsteEerst?: boolean;
  leeg: string;
}) {
  const datums = [...new Set(wedstrijden.map((w) => w.datum))].sort((a, b) => (a ?? "9999").localeCompare(b ?? "9999"));
  if (nieuwsteEerst) datums.reverse();
  if (datums.length === 0) return <LeegBericht>{leeg}</LeegBericht>;
  return (
    <>
      {datums.map((d) => (
        <Paneel key={d ?? "zonder"} titel={d ? datumKop(d) : "Nog geen datum"}>
          <ul className="divide-y divide-lijn">
            {wedstrijden
              .filter((w) => w.datum === d)
              .map((w) => (
                <WedstrijdRij key={w.id} w={w} teams={teams} label={label?.(w)} basis={basis} />
              ))}
          </ul>
        </Paneel>
      ))}
    </>
  );
}

export function WedstrijdRij({ w, teams, label, basis }: { w: PubliekeWedstrijd; teams: Map<string, Team>; label?: string; basis: string }) {
  const team = (id: string | null) =>
    id ? (
      <Link href={`${basis}/teams/${id}`} className="flex min-w-0 items-center gap-2 hover:underline">
        <TeamLogo team={teams.get(id)} />
        <span className="truncate">{teams.get(id)?.naam ?? "?"}</span>
      </Link>
    ) : (
      <span className="text-leisteen">Nog onbekend</span>
    );
  const winnaar = w.status === "bevestigd" && w.scoreThuis !== null ? (w.scoreThuis > w.scoreUit! ? w.thuis : w.scoreUit! > w.scoreThuis ? w.uit : w.strafschoppen) : null;
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <span className="w-11 shrink-0 text-sm text-leisteen tabular-nums">{w.starttijd ?? "–"}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={winnaar && winnaar === w.thuis ? "font-semibold" : undefined}>{team(w.thuis)}</span>
        <span className={winnaar && winnaar === w.uit ? "font-semibold" : undefined}>{team(w.uit)}</span>
        {(label || w.veld) && <span className="text-xs text-leisteen">{[label, w.veld].filter(Boolean).join(" · ")}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {w.status === "bezig" && <LivePil />}
        {BIJZONDER[w.status] && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BIJZONDER[w.status]}`}>{WEDSTRIJD_STATUS_TEKST[w.status]}</span>}
        {w.scoreThuis !== null && (
          <span className="cijfers flex flex-col items-end font-kop text-xl leading-tight font-bold text-nacht">
            <span>{w.scoreThuis}</span>
            <span>{w.scoreUit}</span>
          </span>
        )}
        {w.strafschoppen && <span className="text-xs text-leisteen">n.s.</span>}
      </span>
    </li>
  );
}

/** Stand van één klasse/poule. Het favoriete team: kalklijn-tint met een nachtblauwe streep. */
export function StandTabel({ groep, teams, favoriet, basis, uitgebreid = true }: { groep: StandGroep; teams: Map<string, Team>; favoriet: string | null; basis: string; uitgebreid?: boolean }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-leisteen">
          <th className="w-7 py-1 pl-1 font-medium">#</th>
          <th className="py-1 font-medium">Team</th>
          <th className="w-7 py-1 text-right font-medium">G</th>
          {uitgebreid && (
            <>
              <th className="hidden w-7 py-1 text-right font-medium sm:table-cell">W</th>
              <th className="hidden w-7 py-1 text-right font-medium sm:table-cell">GL</th>
              <th className="hidden w-7 py-1 text-right font-medium sm:table-cell">V</th>
              <th className="hidden w-14 py-1 text-right font-medium sm:table-cell">Doelp.</th>
            </>
          )}
          <th className="w-9 py-1 text-right font-medium">+/-</th>
          <th className="w-9 py-1 pr-1 text-right font-medium">P</th>
        </tr>
      </thead>
      <tbody>
        {groep.regels.map((r) => {
          const fav = r.teamId === favoriet;
          return (
            <tr key={r.teamId} className={`border-t border-lijn ${fav ? "bg-kalk-tint text-nacht" : ""}`} aria-current={fav ? "true" : undefined}>
              <td className={`py-2 pl-2 text-leisteen ${fav ? `${FAVORIET_STREEP} text-nacht` : ""}`}>{r.positie}</td>
              <td className="py-2">
                <Link href={`${basis}/teams/${r.teamId}`} className={`flex min-w-0 items-center gap-2 hover:underline ${fav ? "font-semibold" : ""}`}>
                  <TeamLogo team={teams.get(r.teamId)} />
                  <span className="truncate">{r.naam}</span>
                </Link>
              </td>
              <td className="py-2 text-right">{r.gespeeld}</td>
              {uitgebreid && (
                <>
                  <td className="hidden py-2 text-right sm:table-cell">{r.gewonnen}</td>
                  <td className="hidden py-2 text-right sm:table-cell">{r.gelijk}</td>
                  <td className="hidden py-2 text-right sm:table-cell">{r.verloren}</td>
                  <td className="hidden py-2 text-right sm:table-cell">
                    {r.voor}–{r.tegen}
                  </td>
                </>
              )}
              <td className="py-2 text-right">{r.saldo > 0 ? `+${r.saldo}` : r.saldo}</td>
              <td className="py-2 pr-1 text-right font-kop text-base font-bold">
                {r.punten}
                {r.correctie !== 0 && <span className="ml-0.5 align-super text-[10px] font-normal text-leisteen">*</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Knockoutschema: op een telefoon rondes onder elkaar, op een breed scherm als boom.
 * Lege plekken tonen waar het team vandaan komt ("Winnaar kwartfinale 1").
 */
export function Boom({ wedstrijden, naam: bracketNaam, teams, basis }: { wedstrijden: PubliekeWedstrijd[]; naam: string; teams: Map<string, Team>; basis: string }) {
  const aantalRondes = Math.max(1, ...wedstrijden.map((w) => w.ronde ?? 1));
  const naam = (w: PubliekeWedstrijd) => {
    if (wedstrijden.length === 1) return bracketNaam;
    const ronde = rondeNaam(w.ronde ?? 1, aantalRondes);
    return (w.ronde ?? 1) === aantalRondes ? ronde : `${ronde} ${w.slot}`;
  };
  const herkomst = (w: PubliekeWedstrijd, kant: "thuis" | "uit") => {
    const bron = wedstrijden.find((x) => x.winnaarNaar === w.id && x.winnaarSlot === kant);
    return bron ? `Winnaar ${naam(bron).toLowerCase()}` : "Nog onbekend";
  };
  const winnaar = (w: PubliekeWedstrijd) => {
    if (w.status !== "bevestigd" || w.scoreThuis === null) return null;
    if (w.scoreThuis !== w.scoreUit) return w.scoreThuis > w.scoreUit! ? w.thuis : w.uit;
    return w.strafschoppen;
  };
  const rondes = Array.from({ length: aantalRondes }, (_, i) => wedstrijden.filter((w) => (w.ronde ?? 1) === i + 1).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)));
  const kaart = (w: PubliekeWedstrijd) => (
    <div className="rounded-xl border border-lijn bg-white p-3">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-leisteen">
        <span className="font-semibold">{naam(w)}</span>
        {w.status === "bezig" ? <LivePil /> : <span>{[w.datum ? kortDatum(w.datum) : null, w.starttijd].filter(Boolean).join(" · ")}</span>}
      </div>
      {(["thuis", "uit"] as const).map((kant) => {
        const id = w[kant];
        const score = kant === "thuis" ? w.scoreThuis : w.scoreUit;
        return (
          <div key={kant} className="flex items-center justify-between gap-2 border-t border-lijn py-1.5 first-of-type:border-t-0">
            {id ? (
              <Link href={`${basis}/teams/${id}`} className={`flex min-w-0 items-center gap-2 hover:underline ${winnaar(w) === id ? "font-semibold" : ""}`}>
                <TeamLogo team={teams.get(id)} />
                <span className="truncate">{teams.get(id)?.naam}</span>
              </Link>
            ) : (
              <span className="text-sm text-leisteen">{herkomst(w, kant)}</span>
            )}
            {score !== null && (
              <span className="cijfers font-kop text-lg font-bold text-nacht">
                {score}
                {w.strafschoppen && w.strafschoppen === id && <span className="ml-1 font-sans text-xs font-normal text-leisteen">n.s.</span>}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
  return (
    <>
      <div className="flex flex-col gap-4 md:hidden">
        {rondes.map((ronde, i) => (
          <section key={i}>
            {wedstrijden.length > 1 && <h3 className="mb-2 text-base text-leisteen">{rondeNaam(i + 1, aantalRondes)}</h3>}
            <ul className="flex flex-col gap-2">
              {ronde.map((w) => (
                <li key={w.id}>{kaart(w)}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="hidden overflow-x-auto pb-2 md:block">
        <div className="flex min-w-max gap-4">
          {rondes.map((ronde, i) => (
            <div key={i} className="flex w-60 flex-col">
              <h3 className="mb-2 text-base text-leisteen">{wedstrijden.length > 1 ? rondeNaam(i + 1, aantalRondes) : bracketNaam}</h3>
              <ol className="flex flex-1 flex-col justify-around gap-3">
                {ronde.map((w) => (
                  <li key={w.id}>{kaart(w)}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

const kortDatum = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });

// Bouwstenen van de publieke pagina's (server components, werken zonder JavaScript).
// Klassement-stijl (docs/huisstijl.md); favoriet team alleen gemarkeerd in de stand.
import Link from "next/link";
import type { ReactNode } from "react";
import { datumKop, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";
import { rondeNaam } from "@/lib/knockout";
import type { PubliekeWedstrijd, Team } from "@/lib/publiek";
import type { StandGroep } from "@/lib/stand";
import { FAVORIET_STREEP, LivePil } from "./club";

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

const BIJZONDER: Partial<Record<PubliekeWedstrijd["status"], string>> = {
  afgelast: "bg-red-50 text-red-800",
  uitgesteld: "bg-orange-50 text-orange-900",
  gestaakt: "bg-red-50 text-red-800",
};

/** Programma of uitslagen per datum; binnen een datum per veld, op starttijd (zoals de zaal het speelt). */
export function DagLijst({
  wedstrijden,
  teams,
  basis,
  nieuwsteEerst = false,
  leeg,
  titel,
  meer,
}: {
  wedstrijden: PubliekeWedstrijd[];
  teams: Map<string, Team>;
  basis: string;
  nieuwsteEerst?: boolean;
  leeg: string;
  /** Eigen kop per datum (bijv. "Komende speeldag"); standaard de datum. */
  titel?: (datum: string | null) => { titel: ReactNode; sub?: ReactNode };
  meer?: ReactNode;
}) {
  const datums = [...new Set(wedstrijden.map((w) => w.datum))].sort((a, b) => (a ?? "9999").localeCompare(b ?? "9999"));
  if (nieuwsteEerst) datums.reverse();
  if (datums.length === 0) return <LeegBericht>{leeg}</LeegBericht>;
  return (
    <>
      {datums.map((d) => {
        const vandaag = wedstrijden.filter((w) => w.datum === d);
        const velden = [...new Set(vandaag.map((w) => w.veld))].sort((a, b) => (a ?? "~").localeCompare(b ?? "~", "nl", { numeric: true }));
        const kop = titel?.(d) ?? { titel: d ? datumKop(d) : "Nog geen datum" };
        return (
          <Paneel key={d ?? "zonder"} titel={kop.titel} sub={kop.sub}>
            <div className="flex flex-col gap-3">
              {velden.map((v) => (
                <div key={v ?? "geen"}>
                  {velden.length > 1 || v ? <h3 className="mb-1 font-sans text-xs font-semibold tracking-wide text-leisteen uppercase">{v ?? "Veld nog onbekend"}</h3> : null}
                  <ul className="divide-y divide-lijn">
                    {vandaag
                      .filter((w) => w.veld === v)
                      .sort((a, b) => (a.starttijd ?? "99").localeCompare(b.starttijd ?? "99"))
                      .map((w) => (
                        <WedstrijdRij key={w.id} w={w} teams={teams} basis={basis} />
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            {meer}
          </Paneel>
        );
      })}
    </>
  );
}

/**
 * Eén wedstrijd op twee regels: boven (gecentreerd, boven de score) de tijd of LIVE en eventueel
 * de status of een label; daaronder thuis · score (of "vs") · uit over de volle breedte. Beide
 * namen links uitgelijnd; ze kappen pas af als ze echt niet passen.
 */
export function WedstrijdRij({
  w,
  teams,
  basis,
  boven,
  href,
  onder,
}: {
  w: PubliekeWedstrijd;
  teams: Map<string, Pick<Team, "id" | "naam">>;
  basis: string;
  boven?: string;
  /** De hele regel is één link (bijv. naar de spelerslijst); de teamnamen linken dan niet los. */
  href?: string;
  /** Extra regel eronder, gecentreerd (bijv. een status). */
  onder?: ReactNode;
}) {
  const winnaar =
    w.status === "bevestigd" && w.scoreThuis !== null ? (w.scoreThuis > w.scoreUit! ? w.thuis : w.scoreUit! > w.scoreThuis ? w.uit : w.strafschoppen) : null;
  const team = (id: string | null) => {
    if (id && href) {
      return <span className={`truncate ${winnaar === id ? "font-bold text-nacht" : "font-medium"}`}>{teams.get(id)?.naam ?? "?"}</span>;
    }
    return id ? (
      <Link href={`${basis}/teams/${id}`} className={`flex min-w-0 items-center gap-1 hover:underline ${winnaar === id ? "font-bold text-nacht" : "font-medium"}`}>
        <span className="truncate">{teams.get(id)?.naam ?? "?"}</span>
        {w.strafschoppen === id && <span className="shrink-0 text-[10px] font-normal text-leisteen">(n.s.)</span>}
      </Link>
    ) : (
      <span className="truncate text-leisteen">Nog onbekend</span>
    );
  };
  const midden =
    w.scoreThuis !== null && !BIJZONDER[w.status] ? (
      <span className={`cijfers rounded-md px-1.5 py-0.5 font-kop text-base font-bold whitespace-nowrap ${w.status === "bezig" ? "bg-nacht text-kalk" : "bg-zaal text-nacht"}`}>
        {w.scoreThuis}–{w.scoreUit}
      </span>
    ) : (
      <span className="px-0.5 text-xs text-leisteen">vs</span>
    );
  const tijd = w.status === "bezig" ? <LivePil /> : boven ? null : <span className="tabular-nums">{w.starttijd ?? "Tijd nog onbekend"}</span>;
  const inhoud = (
    <>
      <span className="flex min-w-0 items-center justify-center gap-1.5 text-xs leading-tight text-leisteen">
        {tijd}
        {boven && <span className="truncate">{boven}</span>}
        {BIJZONDER[w.status] && (
          <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${BIJZONDER[w.status]}`}>{WEDSTRIJD_STATUS_TEKST[w.status].toLowerCase()}</span>
        )}
      </span>
      <span className="grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_minmax(2rem,auto)_minmax(0,1fr)] items-center gap-x-1.5">
        {team(w.thuis)}
        <span className="flex justify-center">{midden}</span>
        {team(w.uit)}
      </span>
      {onder && <span className="flex justify-center pt-0.5">{onder}</span>}
    </>
  );
  return (
    <li className="text-sm">
      {href ? (
        <Link href={href} className="-mx-2 flex flex-col gap-0.5 rounded-lg px-2 py-2 hover:bg-zaal active:bg-zaal">
          {inhoud}
        </Link>
      ) : (
        <div className="flex flex-col gap-0.5 py-2">{inhoud}</div>
      )}
    </li>
  );
}

/**
 * Stand van één klasse/poule. Op een smal scherm staan G, P en +/- direct in beeld; W, GL, V en
 * doelpunten haal je erbij door naar links te vegen (# en team blijven staan). Het favoriete team:
 * kalklijn-tint met een nachtblauwe streep.
 */
export function StandTabel({ groep, favoriet, basis, uitgebreid = true }: { groep: StandGroep; favoriet: string | null; basis: string; uitgebreid?: boolean }) {
  const vast = (fav: boolean) => (fav ? "bg-kalk-tint" : "bg-white");
  return (
    <div>
      <div className="-mx-4 overflow-x-auto px-4">
        <table className={`text-sm ${uitgebreid ? "w-max min-w-full" : "w-full"}`}>
          <thead>
            <tr className="text-left text-xs text-leisteen">
              <th className="sticky left-0 z-10 w-7 bg-white py-1 pl-1 font-medium">#</th>
              <th className="sticky left-7 z-10 bg-white py-1 pr-2 font-medium shadow-[6px_0_6px_-6px_var(--k-lijn)]">Team</th>
              <th className="w-8 py-1 text-right font-medium" title="Gespeeld">G</th>
              <th className="w-12 py-1 text-right font-medium" title="Punten">P</th>
              <th className="w-10 py-1 text-right font-medium" title="Doelsaldo">+/-</th>
              {uitgebreid && (
                <>
                  <th className="w-8 py-1 text-right font-medium" title="Gewonnen">W</th>
                  <th className="w-8 py-1 text-right font-medium" title="Gelijk">GL</th>
                  <th className="w-8 py-1 text-right font-medium" title="Verloren">V</th>
                  <th className="w-16 py-1 pr-1 text-right font-medium" title="Doelpunten voor–tegen">Doelp.</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {groep.regels.map((r) => {
              const fav = r.teamId === favoriet;
              return (
                <tr key={r.teamId} className={`border-t border-lijn ${fav ? "bg-kalk-tint text-nacht" : ""}`} aria-current={fav ? "true" : undefined}>
                  <td className={`sticky left-0 z-10 py-2 pl-2 ${vast(fav)} ${fav ? `${FAVORIET_STREEP} text-nacht` : "text-leisteen"}`}>{r.positie}</td>
                  <td className={`sticky left-7 z-10 py-2 pr-2 shadow-[6px_0_6px_-6px_var(--k-lijn)] ${vast(fav)}`}>
                    <Link href={`${basis}/teams/${r.teamId}`} className={`flex min-w-0 hover:underline ${fav ? "font-semibold" : ""}`}>
                      <span className={`truncate ${uitgebreid ? "w-[7.5rem] sm:w-56" : ""}`}>{r.naam}</span>
                    </Link>
                  </td>
                  <td className="py-2 text-right">{r.gespeeld}</td>
                  <td className="py-2 text-right font-kop text-base font-bold whitespace-nowrap">
                    {r.correctie !== 0 && (
                      <span className={`mr-1 font-sans text-xs font-semibold ${r.correctie < 0 ? "text-red-700" : "text-kalk-donker"}`} title="Puntencorrectie">
                        {r.correctie > 0 ? `+${r.correctie}` : r.correctie}
                      </span>
                    )}
                    {r.punten}
                  </td>
                  <td className="py-2 text-right">{r.saldo > 0 ? `+${r.saldo}` : r.saldo}</td>
                  {uitgebreid && (
                    <>
                      <td className="py-2 text-right">{r.gewonnen}</td>
                      <td className="py-2 text-right">{r.gelijk}</td>
                      <td className="py-2 text-right">{r.verloren}</td>
                      <td className="py-2 pr-1 text-right whitespace-nowrap">
                        {r.voor}–{r.tegen}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {uitgebreid && <p className="mt-2 text-xs text-leisteen sm:hidden">Veeg de tabel naar links voor winst, gelijk, verlies en doelpunten →</p>}
    </div>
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
              <Link href={`${basis}/teams/${id}`} className={`flex min-w-0 hover:underline ${winnaar(w) === id ? "font-bold text-nacht" : ""}`}>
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

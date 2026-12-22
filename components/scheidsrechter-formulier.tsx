"use client";
// Live invoer voor de scheidsrechter: groot scorebord, grote tikvlakken, een paneel onderin om
// de speler te kiezen. Elke tik is meteen opgeslagen (de score volgt uit de doelpunten).
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Gebeurtenis, Ploeg, Toegang } from "@/lib/scheidsrechter";
import {
  bevestigUitslag,
  startWedstrijd,
  verwijderEvent,
  voegDoelpuntToe,
  voegKaartToe,
  wijsDoelpuntToe,
  type Antwoord,
  type DoelpuntKeuze,
} from "@/lib/scheidsrechter-acties";
import { LivePil } from "./club";

type Kaart = "geel" | "groen" | "rood";
type Paneel = { soort: "doelpunt"; ploeg: Ploeg } | { soort: "invullen"; ploeg: Ploeg; event: string } | { soort: "kaart"; ploeg: Ploeg } | { soort: "bevestigen" };

const KAART_TEKST: Record<Kaart, string> = { geel: "Geel", groen: "Groen", rood: "Rood" };
const KAART_KLEUR: Record<Kaart, string> = { geel: "bg-yellow-300", groen: "bg-emerald-500", rood: "bg-red-600" };

export function ScheidsrechterFormulier({
  toegang,
  status,
  thuis,
  uit,
  events,
  knockout,
  strafschoppen,
  terug,
}: {
  toegang: Toegang;
  status: "gepland" | "bezig" | "bevestigd";
  thuis: Ploeg;
  uit: Ploeg;
  events: Gebeurtenis[];
  knockout: boolean;
  strafschoppen: string | null;
  /** Na bevestigen terug naar het overzicht (ingelogd); bij een token-link blijft de pagina staan. */
  terug: string | null;
}) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [paneel, setPaneel] = useState<Paneel | null>(null);
  const [kaart, setKaart] = useState<Kaart>("geel");
  const [winnaar, setWinnaar] = useState<string | null>(strafschoppen);
  const [fout, setFout] = useState<string | null>(null);

  const ploegen = [thuis, uit];
  const ploegVan = (id: string) => (id === thuis.id ? thuis : uit);
  const doelpunten = events.filter((e) => ["doelpunt", "eigen_doelpunt", "doelpunt_onbekend"].includes(e.type));
  const kaarten = events.filter((e) => ["geel", "groen", "rood"].includes(e.type));
  const stand = (id: string) => doelpunten.filter((e) => e.teamId === id).length;
  const onbekend = doelpunten.filter((e) => e.type === "doelpunt_onbekend").length;
  const gelijk = stand(thuis.id) === stand(uit.id);

  function doe(actie: () => Promise<Antwoord>, daarna?: () => void) {
    setFout(null);
    setPaneel(null);
    start(async () => {
      const r = await actie();
      if (!r.ok) setFout(r.fout);
      else daarna?.();
      router.refresh();
    });
  }
  const kiesDoelpunt = (keuze: DoelpuntKeuze) => {
    if (paneel?.soort === "doelpunt") doe(() => voegDoelpuntToe(toegang, paneel.ploeg.id, keuze));
    if (paneel?.soort === "invullen") doe(() => wijsDoelpuntToe(toegang, paneel.event, keuze));
  };

  return (
    <div className="flex flex-col gap-6 pb-10">
      <div className="rounded-2xl bg-nacht p-4 text-white">
        <div className="mb-2 flex justify-center">
          {status === "bezig" ? (
            <LivePil />
          ) : (
            <span className="rounded-full bg-nacht-2 px-2.5 py-0.5 text-xs font-bold tracking-wide">{status === "bevestigd" ? "BEVESTIGD" : "NOG NIET BEGONNEN"}</span>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <span className="text-right leading-tight font-semibold break-words">{thuis.naam}</span>
          <span className="cijfers font-kop text-5xl font-bold">
            {stand(thuis.id)}–{stand(uit.id)}
          </span>
          <span className="leading-tight font-semibold break-words">{uit.naam}</span>
        </div>
      </div>

      {status === "gepland" && (
        <button
          type="button"
          disabled={bezig}
          onClick={() => doe(() => startWedstrijd(toegang))}
          className="min-h-14 rounded-2xl border-2 border-nacht text-lg font-semibold text-nacht disabled:opacity-40"
        >
          Start wedstrijd
        </button>
      )}

      {fout && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">
          {fout}
        </p>
      )}

      <section>
        <h2 className="mb-3 text-xl text-nacht">Doelpunten</h2>
        <div className="grid grid-cols-2 gap-3">
          {ploegen.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={bezig}
              onClick={() => setPaneel({ soort: "doelpunt", ploeg: p })}
              className="flex min-h-20 min-w-0 flex-col items-center justify-center rounded-2xl bg-nacht px-2 py-3 text-white active:bg-nacht-2 disabled:opacity-40"
            >
              <span className="text-2xl leading-none font-bold">+ Doelpunt</span>
              <span className="mt-1 w-full truncate text-sm text-white/80">{p.naam}</span>
            </button>
          ))}
        </div>
        {doelpunten.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {doelpunten.map((e) => (
              <li key={e.id} className={`flex items-center gap-2 rounded-xl border p-2 pl-3 ${e.type === "doelpunt_onbekend" ? "border-amber-300 bg-amber-50" : "border-lijn bg-white"}`}>
                <div className="min-w-0 flex-1">
                  {e.type === "doelpunt_onbekend" ? (
                    <button type="button" onClick={() => setPaneel({ soort: "invullen", ploeg: ploegVan(e.teamId), event: e.id })} className="min-h-11 text-left font-semibold text-amber-900 underline">
                      Onbekend: tik om in te vullen
                    </button>
                  ) : (
                    <span className="block truncate font-semibold">{e.type === "eigen_doelpunt" ? "Eigen doelpunt tegenstander" : (e.spelerNaam ?? "Speler")}</span>
                  )}
                  <span className="block truncate text-sm text-leisteen">voor {ploegVan(e.teamId).naam}</span>
                </div>
                <Weg label="Doelpunt verwijderen" disabled={bezig} onClick={() => doe(() => verwijderEvent(toegang, e.id))} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl text-nacht">Kaarten</h2>
        <div className="grid grid-cols-2 gap-3">
          {ploegen.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={bezig}
              onClick={() => setPaneel({ soort: "kaart", ploeg: p })}
              className="flex min-h-16 min-w-0 flex-col items-center justify-center rounded-2xl border-2 border-lijn bg-white px-2 py-2 active:bg-zaal disabled:opacity-40"
            >
              <span className="text-xl leading-none font-bold text-nacht">+ Kaart</span>
              <span className="mt-1 w-full truncate text-sm text-leisteen">{p.naam}</span>
            </button>
          ))}
        </div>
        {kaarten.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {kaarten.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-xl border border-lijn bg-white p-2 pl-3">
                <span className={`h-7 w-5 shrink-0 rounded-sm ${KAART_KLEUR[e.type as Kaart]}`} aria-label={KAART_TEKST[e.type as Kaart]} />
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{e.spelerNaam ?? "Speler"}</span>
                  <span className="block truncate text-sm text-leisteen">
                    {KAART_TEKST[e.type as Kaart]} · {ploegVan(e.teamId).naam}
                  </span>
                </div>
                <Weg label="Kaart verwijderen" disabled={bezig} onClick={() => doe(() => verwijderEvent(toegang, e.id))} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <button
          type="button"
          disabled={bezig || onbekend > 0}
          onClick={() => setPaneel({ soort: "bevestigen" })}
          className="min-h-16 rounded-2xl bg-nacht text-xl font-bold text-white active:bg-nacht-2 disabled:bg-lijn disabled:text-leisteen"
        >
          {status === "bevestigd" ? "Wijzigingen bevestigen" : "Uitslag bevestigen"}
        </button>
        {onbekend > 0 && (
          <p className="text-center text-amber-900">Eerst {onbekend === 1 ? "het onbekende doelpunt" : `de ${onbekend} onbekende doelpunten`} invullen.</p>
        )}
        {status === "bevestigd" && <p className="text-center text-sm text-leisteen">De uitslag is bevestigd. Je kunt hem nog altijd aanpassen.</p>}
      </section>

      {paneel && (
        <Onderpaneel onSluit={() => setPaneel(null)}>
          {paneel.soort === "bevestigen" ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-xl text-nacht">{status === "bevestigd" ? "Wijzigingen bevestigen?" : "Uitslag bevestigen?"}</h3>
              <p>
                {thuis.naam} – {uit.naam}:{" "}
                <span className="cijfers font-kop text-lg font-bold">
                  {stand(thuis.id)}–{stand(uit.id)}
                </span>
                . Daarna telt de uitslag mee in de stand en de topscorers.
              </p>
              {knockout && gelijk && (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 font-semibold">Gelijk: wie won na strafschoppen?</legend>
                  {ploegen.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={winnaar === p.id}
                      onClick={() => setWinnaar(p.id)}
                      className={`min-h-12 rounded-xl border-2 px-3 text-left font-semibold ${winnaar === p.id ? "border-nacht bg-nacht text-white" : "border-lijn bg-white text-inkt"}`}
                    >
                      {p.naam}
                    </button>
                  ))}
                </fieldset>
              )}
              <button
                type="button"
                disabled={knockout && gelijk && !winnaar}
                onClick={() => doe(() => bevestigUitslag(toegang, knockout && gelijk ? winnaar : null), () => terug && router.push(terug))}
                className="min-h-14 rounded-2xl bg-nacht text-lg font-bold text-white disabled:bg-lijn disabled:text-leisteen"
              >
                Ja, bevestigen
              </button>
              <Annuleer onClick={() => setPaneel(null)} />
            </div>
          ) : paneel.soort === "kaart" ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-xl text-nacht">Kaart voor {paneel.ploeg.naam}</h3>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Kleur">
                {(["geel", "groen", "rood"] as Kaart[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kaart === k}
                    onClick={() => setKaart(k)}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 font-semibold ${kaart === k ? "border-nacht bg-zaal" : "border-lijn bg-white"}`}
                  >
                    <span className={`h-6 w-4 rounded-sm ${KAART_KLEUR[k]}`} aria-hidden />
                    {KAART_TEKST[k]}
                  </button>
                ))}
              </div>
              <SpelerLijst ploeg={paneel.ploeg} kies={(speler) => doe(() => voegKaartToe(toegang, paneel.ploeg.id, speler, kaart))} />
              <Annuleer onClick={() => setPaneel(null)} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h3 className="text-xl text-nacht">Doelpunt voor {paneel.ploeg.naam}</h3>
              <SpelerLijst ploeg={paneel.ploeg} kies={(speler) => kiesDoelpunt({ soort: "speler", speler })} />
              <button type="button" onClick={() => kiesDoelpunt({ soort: "eigen" })} className="min-h-12 rounded-xl border-2 border-lijn bg-white px-3 text-left font-semibold">
                Eigen doelpunt van de tegenstander
              </button>
              {paneel.soort === "doelpunt" && status !== "bevestigd" && (
                <button type="button" onClick={() => kiesDoelpunt({ soort: "onbekend" })} className="min-h-12 rounded-xl border-2 border-dashed border-leisteen/40 bg-white px-3 text-left text-leisteen">
                  Weet ik nog niet (later invullen)
                </button>
              )}
              <Annuleer onClick={() => setPaneel(null)} />
            </div>
          )}
        </Onderpaneel>
      )}
    </div>
  );
}

function SpelerLijst({ ploeg, kies }: { ploeg: Ploeg; kies: (speler: string) => void }) {
  if (ploeg.spelers.length === 0) return <p className="text-leisteen">Dit team heeft nog geen spelers in de selectie.</p>;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {ploeg.spelers.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => kies(s.id)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 border-lijn bg-white px-3 text-left active:bg-zaal">
            <span className="w-7 text-right font-kop text-lg font-bold text-leisteen tabular-nums">{s.rugnummer ?? ""}</span>
            <span className="font-semibold">{s.naam}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Onderpaneel({ children, onSluit }: { children: ReactNode; onSluit: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-nacht/40" onClick={onSluit}>
      <div role="dialog" aria-modal="true" className="mx-auto max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function Annuleer({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-12 rounded-xl text-leisteen underline">
      Annuleren
    </button>
  );
}

function Weg({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-leisteen hover:bg-zaal disabled:opacity-40">
      ×
    </button>
  );
}

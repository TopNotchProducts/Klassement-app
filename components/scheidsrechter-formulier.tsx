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
type Paneel =
  | { soort: "doelpunt"; ploeg: Ploeg }
  | { soort: "invullen"; ploeg: Ploeg; event: string }
  | { soort: "kaart"; ploeg: Ploeg }
  | { soort: "bevestigen" };

const KAART_TEKST: Record<Kaart, string> = {
  geel: "Geel",
  groen: "Groen",
  rood: "Rood",
};
const KAART_KLEUR: Record<Kaart, string> = {
  geel: "bg-yellow-300",
  groen: "bg-emerald-500",
  rood: "bg-red-600",
};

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
  const doelpunten = events.filter((e) =>
    ["doelpunt", "eigen_doelpunt", "doelpunt_onbekend"].includes(e.type),
  );
  const kaarten = events.filter((e) =>
    ["geel", "groen", "rood"].includes(e.type),
  );
  const stand = (id: string) =>
    doelpunten.filter((e) => e.teamId === id).length;
  const onbekend = doelpunten.filter(
    (e) => e.type === "doelpunt_onbekend",
  ).length;
  const gelijk = stand(thuis.id) === stand(uit.id);
  /** Knockout en (nog) gelijk: in plaats van "Bevestigen" vragen we om de winnaar na strafschoppen. */
  const strafschoppenNodig = knockout && gelijk;
  /** Doelpunten en kaarten pas na "Start wedstrijd" (dan staat hij LIVE). */
  const gestart = status !== "gepland";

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
    if (paneel?.soort === "doelpunt")
      doe(() => voegDoelpuntToe(toegang, paneel.ploeg.id, keuze));
    if (paneel?.soort === "invullen")
      doe(() => wijsDoelpuntToe(toegang, paneel.event, keuze));
  };

  return (
    <div className="flex flex-col gap-6 pb-10">
      <section
        aria-label="Scorebord"
        className="rounded-3xl bg-nacht px-3 pt-3 pb-4 text-white"
      >
        <div className="mb-3 flex justify-center">
          {status === "bezig" ? (
            <LivePil />
          ) : (
            <span className="inline-flex h-5 items-center rounded-full bg-nacht-2 px-2.5 text-[11px] leading-none font-bold tracking-wide text-white/85">
              {status === "bevestigd" ? "BEVESTIGD" : "NOG NIET BEGONNEN"}
            </span>
          )}
        </div>
        {/* Per team een kolom: naam, stand en daaronder de knoppen, recht onder het eigen cijfer. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-2">
          <span className="self-end text-center text-sm leading-tight font-semibold hyphens-auto">
            {thuis.naam}
          </span>
          <span />
          <span className="self-end text-center text-sm leading-tight font-semibold hyphens-auto">
            {uit.naam}
          </span>
          <span className="cijfers text-center font-kop text-6xl leading-none font-bold text-kalk">
            {stand(thuis.id)}
          </span>
          <span className="font-kop text-4xl leading-none font-bold text-white/40">
            –
          </span>
          <span className="cijfers text-center font-kop text-6xl leading-none font-bold text-kalk">
            {stand(uit.id)}
          </span>
          {status === "gepland" && (
            <button
              type="button"
              disabled={bezig}
              onClick={() => doe(() => startWedstrijd(toegang))}
              className="col-span-3 mt-1 min-h-14 rounded-2xl bg-kalk text-lg font-bold text-nacht active:brightness-95 disabled:opacity-60"
            >
              Start wedstrijd
            </button>
          )}
          {ploegen.map((p, i) => (
            <div
              key={p.id}
              className={`flex flex-col gap-2 ${i === 0 ? "col-start-1" : "col-start-3"}`}
            >
              <button
                type="button"
                disabled={bezig || !gestart}
                onClick={() => setPaneel({ soort: "doelpunt", ploeg: p })}
                aria-label={`Doelpunt voor ${p.naam}`}
                className="mx-auto flex min-h-12 w-full max-w-36 items-center justify-center gap-2 rounded-xl bg-kalk px-2 font-semibold text-nacht active:brightness-95 disabled:bg-nacht-2 disabled:text-white/40"
              >
                <span aria-hidden>⚽</span> Doelpunt
              </button>
              <button
                type="button"
                disabled={bezig || !gestart}
                onClick={() => setPaneel({ soort: "kaart", ploeg: p })}
                aria-label={`Kaart voor ${p.naam}`}
                className="group mx-auto flex min-h-12 w-full max-w-36 items-center justify-center gap-2 rounded-xl bg-nacht-2 px-2 font-semibold text-white active:bg-white/15 disabled:text-white/40"
              >
                <KaartIcoon /> Kaart
              </button>
            </div>
          ))}
        </div>
        {!gestart && (
          <p className="mt-3 text-center text-sm text-white/70">
            Doelpunten en kaarten kun je invoeren zodra de wedstrijd is gestart.
            Daarna staat hij als LIVE op de website.
          </p>
        )}
      </section>

      {fout && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">
          {fout}
        </p>
      )}

      {doelpunten.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl text-nacht">Doelpunten</h2>
          <ul className="flex flex-col gap-2">
            {doelpunten.map((e) => (
              <li
                key={e.id}
                className={`flex items-center gap-2 rounded-xl border p-2 pl-3 ${e.type === "doelpunt_onbekend" ? "border-amber-300 bg-amber-50" : "border-lijn bg-white"}`}
              >
                <span aria-hidden className="w-6 shrink-0 text-center text-lg">
                  ⚽
                </span>
                <div className="min-w-0 flex-1">
                  {e.type === "doelpunt_onbekend" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPaneel({
                          soort: "invullen",
                          ploeg: ploegVan(e.teamId),
                          event: e.id,
                        })
                      }
                      className="min-h-11 text-left font-semibold text-amber-900 underline"
                    >
                      Onbekend: tik om in te vullen
                    </button>
                  ) : (
                    <span className="block truncate font-semibold">
                      {e.type === "eigen_doelpunt"
                        ? "Eigen doelpunt tegenstander"
                        : (e.spelerNaam ?? "Speler")}
                    </span>
                  )}
                  <span className="block truncate text-sm text-leisteen">
                    voor {ploegVan(e.teamId).naam}
                  </span>
                </div>
                <Weg
                  label="Doelpunt verwijderen"
                  disabled={bezig}
                  onClick={() => doe(() => verwijderEvent(toegang, e.id))}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {kaarten.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl text-nacht">Kaarten</h2>
          {
            <ul className="flex flex-col gap-2">
              {kaarten.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 rounded-xl border border-lijn bg-white p-2 pl-3"
                >
                  <span
                    className={`h-7 w-5 shrink-0 rounded-sm ${KAART_KLEUR[e.type as Kaart]}`}
                    aria-label={KAART_TEKST[e.type as Kaart]}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {e.spelerNaam ?? "Speler"}
                    </span>
                    <span className="block truncate text-sm text-leisteen">
                      {KAART_TEKST[e.type as Kaart]} · {ploegVan(e.teamId).naam}
                    </span>
                  </div>
                  <Weg
                    label="Kaart verwijderen"
                    disabled={bezig}
                    onClick={() => doe(() => verwijderEvent(toegang, e.id))}
                  />
                </li>
              ))}
            </ul>
          }
        </section>
      )}

      <section className="flex flex-col gap-2">
        <button
          type="button"
          disabled={bezig || onbekend > 0 || !gestart}
          onClick={() => setPaneel({ soort: "bevestigen" })}
          className="group flex min-h-16 flex-col items-center justify-center rounded-2xl bg-nacht py-2 text-white active:bg-nacht-2 disabled:bg-lijn disabled:text-leisteen"
        >
          <span className="text-xl font-bold">
            {status === "bevestigd"
              ? "Wijzigingen bevestigen"
              : strafschoppenNodig
                ? "Bevestigen"
                : "Uitslag bevestigen"}
          </span>
          {strafschoppenNodig && (
            <span className="text-sm text-kalk group-disabled:text-leisteen">
              Door naar strafschoppen
            </span>
          )}
        </button>
        {onbekend > 0 && (
          <p className="text-center text-amber-900">
            Eerst{" "}
            {onbekend === 1
              ? "het onbekende doelpunt"
              : `de ${onbekend} onbekende doelpunten`}{" "}
            invullen.
          </p>
        )}
        {status === "bevestigd" && (
          <p className="text-center text-sm text-leisteen">
            De uitslag is bevestigd. Je kunt hem nog altijd aanpassen.
          </p>
        )}
      </section>

      {paneel && (
        <Onderpaneel onSluit={() => setPaneel(null)}>
          {paneel.soort === "bevestigen" ? (
            <div className="flex flex-col gap-4">
              <h3 className="text-xl text-nacht">
                {strafschoppenNodig
                  ? "Wie won de strafschoppen?"
                  : status === "bevestigd"
                    ? "Wijzigingen bevestigen?"
                    : "Uitslag bevestigen?"}
              </h3>
              <div className="rounded-2xl bg-nacht p-4 text-white">
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                  <span className="text-right text-sm leading-tight font-semibold hyphens-auto">
                    {thuis.naam}
                  </span>
                  <span className="cijfers font-kop text-4xl leading-none font-bold text-kalk">
                    {stand(thuis.id)}
                    <span className="px-1 text-white/40">–</span>
                    {stand(uit.id)}
                  </span>
                  <span className="text-sm leading-tight font-semibold hyphens-auto">
                    {uit.naam}
                  </span>
                </div>
                {strafschoppenNodig && winnaar && (
                  <p className="mt-2 text-center text-sm text-white/80">
                    <span className="font-semibold text-kalk">
                      {ploegVan(winnaar).naam}
                    </span>{" "}
                    wint na strafschoppen
                  </p>
                )}
              </div>
              {strafschoppenNodig && (
                <div
                  className="flex flex-col gap-2"
                  role="radiogroup"
                  aria-label="Winnaar na strafschoppen"
                >
                  {ploegen.map((p) => {
                    const gekozen = winnaar === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={gekozen}
                        onClick={() => setWinnaar(p.id)}
                        className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 text-left font-semibold ${gekozen ? "bg-kalk text-nacht" : "border-2 border-lijn bg-white text-inkt"}`}
                      >
                        <span
                          aria-hidden
                          className={`flex size-6 shrink-0 items-center justify-center rounded-full ${gekozen ? "bg-nacht text-kalk" : "border-2 border-lijn"}`}
                        >
                          {gekozen ? "✓" : ""}
                        </span>
                        <span className="min-w-0 break-words">{p.naam}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-leisteen">
                Na bevestigen telt de uitslag mee in de stand
                {knockout
                  ? " en gaat de winnaar door naar de volgende ronde"
                  : " en de topscorers"}
                . Je kunt hem later nog aanpassen.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaneel(null)}
                  className="min-h-14 rounded-2xl border-2 border-nacht bg-white text-lg font-semibold text-nacht active:bg-zaal"
                >
                  Nee, terug
                </button>
                <button
                  type="button"
                  disabled={strafschoppenNodig && !winnaar}
                  onClick={() =>
                    doe(
                      () =>
                        bevestigUitslag(
                          toegang,
                          strafschoppenNodig ? winnaar : null,
                        ),
                      () => terug && router.push(terug),
                    )
                  }
                  className="min-h-14 rounded-2xl bg-nacht text-lg font-bold text-white active:bg-nacht-2 disabled:bg-lijn disabled:text-leisteen"
                >
                  Ja, bevestigen
                </button>
              </div>
            </div>
          ) : paneel.soort === "kaart" ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-xl text-nacht">
                Kaart voor {paneel.ploeg.naam}
              </h3>
              <div
                className="grid grid-cols-3 gap-2"
                role="radiogroup"
                aria-label="Kleur"
              >
                {(["geel", "groen", "rood"] as Kaart[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kaart === k}
                    onClick={() => setKaart(k)}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 font-semibold ${kaart === k ? "border-nacht bg-zaal" : "border-lijn bg-white"}`}
                  >
                    <span
                      className={`h-6 w-4 rounded-sm ${KAART_KLEUR[k]}`}
                      aria-hidden
                    />
                    {KAART_TEKST[k]}
                  </button>
                ))}
              </div>
              <SpelerLijst
                ploeg={paneel.ploeg}
                kies={(speler) =>
                  doe(() =>
                    voegKaartToe(toegang, paneel.ploeg.id, speler, kaart),
                  )
                }
              />
              <Annuleer onClick={() => setPaneel(null)} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h3 className="text-xl text-nacht">
                Doelpunt voor {paneel.ploeg.naam}
              </h3>
              <SpelerLijst
                ploeg={paneel.ploeg}
                kies={(speler) => kiesDoelpunt({ soort: "speler", speler })}
              />
              <button
                type="button"
                onClick={() => kiesDoelpunt({ soort: "eigen" })}
                className="min-h-12 rounded-xl border-2 border-lijn bg-white px-3 text-left font-semibold"
              >
                Eigen doelpunt van de tegenstander
              </button>
              {paneel.soort === "doelpunt" && status !== "bevestigd" && (
                <button
                  type="button"
                  onClick={() => kiesDoelpunt({ soort: "onbekend" })}
                  className="min-h-12 rounded-xl border-2 border-dashed border-leisteen/40 bg-white px-3 text-left text-leisteen"
                >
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

/** Spelers om uit te kiezen: eerst de spelerslijst van de aanvoerder (als die er is), de rest van de selectie erachter. */
function SpelerLijst({
  ploeg,
  kies,
}: {
  ploeg: Ploeg;
  kies: (speler: string) => void;
}) {
  const [rest, setRest] = useState(false);
  if (ploeg.spelers.length === 0)
    return (
      <p className="text-leisteen">
        Dit team heeft nog geen spelers in de selectie.
      </p>
    );
  const lijst = ploeg.spelers.filter((s) => ploeg.opLijst.includes(s.id));
  const overig = lijst.length
    ? ploeg.spelers.filter((s) => !ploeg.opLijst.includes(s.id))
    : [];
  const knop = (s: Ploeg["spelers"][number]) => (
    <li key={s.id}>
      <button
        type="button"
        onClick={() => kies(s.id)}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 border-lijn bg-white px-3 text-left active:bg-zaal"
      >
        <span className="w-7 text-right font-kop text-lg font-bold text-leisteen tabular-nums">
          {s.rugnummer ?? ""}
        </span>
        <span className="font-semibold">{s.naam}</span>
      </button>
    </li>
  );
  return (
    <div className="flex flex-col gap-2">
      {lijst.length > 0 && (
        <p className="text-sm text-leisteen">Doorgegeven door de aanvoerder:</p>
      )}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(lijst.length ? lijst : ploeg.spelers).map(knop)}
      </ul>
      {overig.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={rest}
            onClick={() => setRest(!rest)}
            className="min-h-11 self-start text-left font-medium text-kalk-donker underline"
          >
            {rest
              ? "Andere spelers verbergen"
              : `Andere spelers uit de selectie (${overig.length})`}
          </button>
          {rest && (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {overig.map(knop)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Onderpaneel({
  children,
  onSluit,
}: {
  children: ReactNode;
  onSluit: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end bg-nacht/40"
      onClick={onSluit}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="mx-auto max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function Annuleer({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-12 rounded-xl text-leisteen underline"
    >
      Annuleren
    </button>
  );
}

/** Twee schuin gestoken kaarten (geel en rood). */
function KaartIcoon() {
  return (
    <span aria-hidden className="relative inline-block h-4 w-4 group-disabled:opacity-40">
      <span className="absolute top-0 left-0 h-4 w-3 -rotate-12 rounded-[2px] bg-yellow-300" />
      <span className="absolute top-0 left-1.5 h-4 w-3 rotate-12 rounded-[2px] bg-red-600" />
    </span>
  );
}

function Weg({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-leisteen hover:bg-zaal disabled:opacity-40"
    >
      ×
    </button>
  );
}

// Weergave van het programma in het beheer: lijst per datum, conceptbalk en knockoutboom.
// Alles werkt zonder JavaScript: een wedstrijd aantikken opent zijn bewerkpagina.
import Link from "next/link";
import { datumTekst, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";
import { rondeNaam } from "@/lib/knockout";
import { eerste } from "@/lib/stand";
import { aantal } from "@/lib/tekst";
import type { Database } from "@/lib/supabase/database.types";
import { ActieVelden, Kaart, Knop, VerwijderKnop } from "@/components/ui";
import { publiceer, verwijderConcept } from "../acties";

type Uitslag = { score_thuis: number; score_uit: number; winnaar_na_strafschoppen_team_id: string | null };
export type Wedstrijd = {
  id: string;
  ronde: number | null;
  slot: number | null;
  datum: string | null;
  starttijd: string | null;
  veld_id: string | null;
  status: Database["public"]["Enums"]["wedstrijd_status"];
  poule_id: string | null;
  bracket_id: string | null;
  thuis_team_id: string | null;
  uit_team_id: string | null;
  winnaar_naar_wedstrijd_id: string | null;
  winnaar_naar_slot: "thuis" | "uit" | null;
  wedstrijd_uitslag: Uitslag | Uitslag[] | null;
};
export const WEDSTRIJD_VELDEN =
  "id, ronde, slot, datum, starttijd, veld_id, status, poule_id, bracket_id, thuis_team_id, uit_team_id, winnaar_naar_wedstrijd_id, winnaar_naar_slot, wedstrijd_uitslag (score_thuis, score_uit, winnaar_na_strafschoppen_team_id)";

export type Optie = { id: string; naam: string };
type Av = { org: string; terug: string };

const STATUS_KLEUR: Record<Wedstrijd["status"], string> = {
  concept: "bg-amber-100 text-amber-900",
  gepland: "bg-zinc-100 text-zinc-700",
  bezig: "bg-blue-100 text-blue-900",
  bevestigd: "bg-green-100 text-green-900",
  afgelast: "bg-red-100 text-red-900",
  uitgesteld: "bg-orange-100 text-orange-900",
  gestaakt: "bg-red-100 text-red-900",
};

export function StatusLabel({ status }: { status: Wedstrijd["status"] }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_KLEUR[status]}`}>{WEDSTRIJD_STATUS_TEKST[status]}</span>;
}

function Score({ w }: { w: Wedstrijd }) {
  const u = eerste(w.wedstrijd_uitslag);
  if (!u || !["bezig", "bevestigd", "gestaakt"].includes(w.status)) return null;
  return (
    <span className="font-semibold tabular-nums">
      {u.score_thuis}–{u.score_uit}
      {u.winnaar_na_strafschoppen_team_id && <span className="ml-1 text-xs font-normal text-zinc-500">(n.s.)</span>}
    </span>
  );
}

export function ConceptBalk({ wedstrijden, faseId, av }: { wedstrijden: Wedstrijd[]; faseId: string; av: Av }) {
  const concept = wedstrijden.filter((w) => w.status === "concept");
  if (concept.length === 0) return null;
  const zonderDatum = concept.filter((w) => !w.datum).length;
  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium text-amber-950">
          {aantal(concept.length, "wedstrijd staat", "wedstrijden staan")} in concept
        </p>
        <p className="text-sm text-amber-900">
          Nog niet zichtbaar voor publiek en scheidsrechters. Schuif waar nodig en publiceer dan.
          {zonderDatum > 0 && ` ${aantal(zonderDatum, "wedstrijd heeft", "wedstrijden hebben")} nog geen datum.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <form action={publiceer}>
          <ActieVelden {...av} fase_id={faseId} />
          <Knop>Publiceren</Knop>
        </form>
        <VerwijderKnop actie={verwijderConcept} vraag="Alle conceptwedstrijden van deze fase verwijderen?">
          <ActieVelden {...av} fase_id={faseId} />
        </VerwijderKnop>
      </div>
    </div>
  );
}

const korteDatum = (datum: string) =>
  new Date(`${datum}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });

/** Wedstrijdnamen in een knockout: "Kwartfinale 2"; de finale (en een losse wedstrijd) zonder nummer. */
export function knockoutNamen(wedstrijden: Wedstrijd[], bracketNaam: string) {
  const aantalRondes = Math.max(1, ...wedstrijden.map((w) => w.ronde ?? 1));
  const naam = (w: Wedstrijd) => {
    if (wedstrijden.length === 1) return bracketNaam;
    const ronde = rondeNaam(w.ronde ?? 1, aantalRondes);
    return (w.ronde ?? 1) === aantalRondes ? ronde : `${ronde} ${w.slot}`;
  };
  const herkomst = (w: Wedstrijd, kant: "thuis" | "uit") => {
    const bron = wedstrijden.find((x) => x.winnaar_naar_wedstrijd_id === w.id && x.winnaar_naar_slot === kant);
    return bron ? `Winnaar ${naam(bron).toLowerCase()}` : "Nog onbekend";
  };
  return { aantalRondes, naam, herkomst };
}

/**
 * Programma per datum, en per datum een kopje per zaal/veld met de tijden onder elkaar.
 * Een wedstrijd aantikken opent de bewerkpagina. Wedstrijden zonder datum onderaan.
 */
export function WedstrijdLijst({
  wedstrijden,
  teamNaam,
  velden,
  pouleNaam,
  basis,
}: {
  wedstrijden: Wedstrijd[];
  teamNaam: Map<string, string>;
  velden: Optie[];
  pouleNaam?: Map<string, string>;
  basis: string;
}) {
  const veldVolgorde = new Map(velden.map((v, i) => [v.id, i]));
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const perDatum = new Map<string, Map<string, Wedstrijd[]>>();
  const gesorteerd = [...wedstrijden].sort(
    (a, b) =>
      (a.datum ?? "9999").localeCompare(b.datum ?? "9999") ||
      (veldVolgorde.get(a.veld_id ?? "") ?? 999) - (veldVolgorde.get(b.veld_id ?? "") ?? 999) ||
      (a.starttijd ?? "99").localeCompare(b.starttijd ?? "99") ||
      (a.ronde ?? 0) - (b.ronde ?? 0),
  );
  for (const w of gesorteerd) {
    const dag = perDatum.get(w.datum ?? "") ?? new Map<string, Wedstrijd[]>();
    dag.set(w.veld_id ?? "", [...(dag.get(w.veld_id ?? "") ?? []), w]);
    perDatum.set(w.datum ?? "", dag);
  }

  return (
    <div className="flex flex-col gap-4">
      {[...perDatum].map(([datum, perVeld]) => (
        <Kaart key={datum || "zonder"} titel={datum ? <span className="capitalize">{datumTekst(datum)}</span> : "Nog zonder datum"}>
          <div className="flex flex-col gap-3">
            {[...perVeld].map(([veld, lijst]) => (
              <section key={veld || "geen"}>
                {(veld || perVeld.size > 1) && (
                  <h3 className="mb-1 text-sm font-semibold text-zinc-600">{veld ? veldNaam.get(veld) ?? "?" : "Nog geen veld"}</h3>
                )}
                <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
                  {lijst.map((w) => (
                    <li key={w.id}>
                      <Link href={`${basis}/wedstrijd/${w.id}`} className="flex min-h-11 items-center gap-3 py-1.5 hover:bg-zinc-50">
                        <span className="w-11 shrink-0 tabular-nums text-zinc-500">{w.starttijd?.slice(0, 5) ?? "—"}</span>
                        <span className="min-w-0 flex-1">
                          {teamNaam.get(w.thuis_team_id ?? "") ?? "?"} – {teamNaam.get(w.uit_team_id ?? "") ?? "?"}
                          {w.poule_id && pouleNaam?.get(w.poule_id) && (
                            <span className="ml-2 text-xs text-zinc-500">{pouleNaam.get(w.poule_id)}</span>
                          )}
                        </span>
                        <Score w={w} />
                        {!["concept", "gepland"].includes(w.status) && <StatusLabel status={w.status} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Kaart>
      ))}
    </div>
  );
}

function Wanneer({ w, veldNaam }: { w: Wedstrijd; veldNaam: Map<string, string> }) {
  return (
    <>
      {[w.datum ? korteDatum(w.datum) : null, w.starttijd?.slice(0, 5), w.veld_id ? veldNaam.get(w.veld_id) : null].filter(Boolean).join(" · ") ||
        "Nog niet ingepland"}
    </>
  );
}

/**
 * Knockoutschema van één bracket. Op een breed scherm als boom (kolommen per ronde), op een
 * telefoon als lijst per ronde: “Halve finale 1: winnaar kwartfinale 1 – winnaar kwartfinale 2”.
 * Een wedstrijd aantikken opent de bewerkpagina.
 */
export function Boom({
  wedstrijden,
  bracketNaam,
  teamNaam,
  velden,
  basis,
}: {
  wedstrijden: Wedstrijd[];
  bracketNaam: string;
  teamNaam: Map<string, string>;
  velden: Optie[];
  basis: string;
}) {
  const { aantalRondes, naam, herkomst } = knockoutNamen(wedstrijden, bracketNaam);
  const rondes = Array.from({ length: aantalRondes }, (_, i) =>
    wedstrijden.filter((w) => (w.ronde ?? 1) === i + 1).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
  );
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const team = (w: Wedstrijd, kant: "thuis" | "uit") => {
    const id = w[`${kant}_team_id`];
    return id ? <span className="font-medium">{teamNaam.get(id)}</span> : <span className="text-zinc-500">{herkomst(w, kant)}</span>;
  };
  const score = (w: Wedstrijd, kant: "thuis" | "uit") => {
    const u = eerste(w.wedstrijd_uitslag);
    if (!u || !["bezig", "bevestigd", "gestaakt"].includes(w.status)) return null;
    const winnaar = u.winnaar_na_strafschoppen_team_id && u.winnaar_na_strafschoppen_team_id === w[`${kant}_team_id`];
    return (
      <span className="tabular-nums">
        {kant === "thuis" ? u.score_thuis : u.score_uit}
        {winnaar && <span className="ml-1 text-xs text-zinc-500">(n.s.)</span>}
      </span>
    );
  };

  return (
    <>
      {/* Telefoon: rondes onder elkaar. */}
      <div className="flex flex-col gap-4 md:hidden">
        {rondes.map((ronde, i) => (
          <section key={i}>
            {wedstrijden.length > 1 && <h3 className="mb-1 text-sm font-semibold text-zinc-600">{rondeNaam(i + 1, aantalRondes)}</h3>}
            <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
              {ronde.map((w) => (
                <li key={w.id}>
                  <Link href={`${basis}/wedstrijd/${w.id}`} className="block py-2 hover:bg-zinc-50">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-zinc-700">{naam(w)}</span>
                      <span className="text-zinc-500">
                        <Wanneer w={w} veldNaam={veldNaam} />
                      </span>
                    </span>
                    <span className="mt-0.5 block">
                      {team(w, "thuis")} {score(w, "thuis")} <span className="text-zinc-400">–</span> {team(w, "uit")} {score(w, "uit")}
                    </span>
                    {!["concept", "gepland"].includes(w.status) && (
                      <span className="mt-1 block">
                        <StatusLabel status={w.status} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Breed scherm: de boom. */}
      <div className="hidden overflow-x-auto pb-2 md:block">
        <div className="flex min-w-max gap-4">
          {rondes.map((ronde, i) => (
            <div key={i} className="flex w-56 flex-col">
              <h3 className="mb-2 text-sm font-semibold text-zinc-600">{wedstrijden.length > 1 ? rondeNaam(i + 1, aantalRondes) : bracketNaam}</h3>
              <ol className="flex flex-1 flex-col justify-around gap-3">
                {ronde.map((w) => (
                  <li key={w.id}>
                    <Link href={`${basis}/wedstrijd/${w.id}`} className="block rounded-lg border border-zinc-200 p-3 hover:border-[var(--merk)]">
                      <span className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-zinc-700">{naam(w)}</span>
                        {!["concept", "gepland"].includes(w.status) && <StatusLabel status={w.status} />}
                      </span>
                      <span className="mb-1 block text-xs text-zinc-500">
                        <Wanneer w={w} veldNaam={veldNaam} />
                      </span>
                      {(["thuis", "uit"] as const).map((kant) => (
                        <span key={kant} className="flex justify-between gap-2 border-t border-zinc-100 py-1 text-sm first-of-type:border-t-0">
                          {team(w, kant)}
                          {score(w, kant)}
                        </span>
                      ))}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

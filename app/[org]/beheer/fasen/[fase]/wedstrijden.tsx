// Weergave van het programma in het beheer: lijst per datum, conceptbalk en knockoutboom.
// Alles werkt zonder JavaScript: bewerken gaat via een uitklapbaar formulier per wedstrijd.
import { datumTekst, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";
import { rondeNaam } from "@/lib/knockout";
import { eerste } from "@/lib/stand";
import { aantal } from "@/lib/tekst";
import type { Database } from "@/lib/supabase/database.types";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, VerwijderKnop } from "@/components/ui";
import { publiceer, verwijderConcept, verwijderWedstrijd, wijzigWedstrijd } from "../acties";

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

type Optie = { id: string; naam: string };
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

/** Uitklapbaar formulier: datum, tijd en veld; bij een knockout ook de teams. */
function Bewerk({ w, velden, teams, av }: { w: Wedstrijd; velden: Optie[]; teams?: Optie[]; av: Av }) {
  const gespeeld = !["concept", "gepland", "uitgesteld"].includes(w.status);
  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-[var(--merk)]">Aanpassen</summary>
      <form action={wijzigWedstrijd} className="mt-2 flex flex-col gap-3 rounded-lg bg-zinc-50 p-3">
        <ActieVelden {...av} id={w.id} />
        {teams && !gespeeld && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(["thuis", "uit"] as const).map((kant) => (
              <Keuze key={kant} label={kant === "thuis" ? "Thuis" : "Uit"} name={`${kant}_team_id`} defaultValue={w[`${kant}_team_id`] ?? ""}>
                <option value="">Nog onbekend</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.naam}
                  </option>
                ))}
              </Keuze>
            ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Invoer label="Datum" name="datum" type="date" defaultValue={w.datum ?? ""} />
          <Invoer label="Tijd" name="starttijd" type="time" defaultValue={w.starttijd?.slice(0, 5) ?? ""} />
          <Keuze label="Veld" name="veld_id" defaultValue={w.veld_id ?? ""}>
            <option value="">Nog geen veld</option>
            {velden.map((v) => (
              <option key={v.id} value={v.id}>
                {v.naam}
              </option>
            ))}
          </Keuze>
        </div>
        <Knop soort="secundair">Opslaan</Knop>
      </form>
      {["concept", "gepland"].includes(w.status) && !w.bracket_id && (
        <VerwijderKnop actie={verwijderWedstrijd} vraag="Deze wedstrijd verwijderen?">
          <ActieVelden {...av} id={w.id} />
        </VerwijderKnop>
      )}
    </details>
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

/** Programma per datum; wedstrijden zonder datum onderaan. */
export function WedstrijdLijst({
  wedstrijden,
  teamNaam,
  velden,
  pouleNaam,
  av,
}: {
  wedstrijden: Wedstrijd[];
  teamNaam: Map<string, string>;
  velden: Optie[];
  pouleNaam?: Map<string, string>;
  av: Av;
}) {
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const perDatum = new Map<string, Wedstrijd[]>();
  const gesorteerd = [...wedstrijden].sort(
    (a, b) =>
      (a.datum ?? "9999").localeCompare(b.datum ?? "9999") ||
      (a.starttijd ?? "").localeCompare(b.starttijd ?? "") ||
      (veldNaam.get(a.veld_id ?? "") ?? "").localeCompare(veldNaam.get(b.veld_id ?? "") ?? "") ||
      (a.ronde ?? 0) - (b.ronde ?? 0),
  );
  for (const w of gesorteerd) perDatum.set(w.datum ?? "", [...(perDatum.get(w.datum ?? "") ?? []), w]);

  return (
    <div className="flex flex-col gap-4">
      {[...perDatum].map(([datum, lijst]) => (
        <Kaart key={datum || "zonder"} titel={datum ? <span className="capitalize">{datumTekst(datum)}</span> : "Nog zonder datum"}>
          <ul className="flex flex-col divide-y divide-zinc-100">
            {lijst.map((w) => (
              <li key={w.id} className="py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="font-medium">
                    {teamNaam.get(w.thuis_team_id ?? "") ?? "?"} – {teamNaam.get(w.uit_team_id ?? "") ?? "?"} <Score w={w} />
                  </p>
                  <StatusLabel status={w.status} />
                </div>
                <p className="text-sm text-zinc-600">
                  {[
                    w.starttijd?.slice(0, 5),
                    w.veld_id ? veldNaam.get(w.veld_id) : null,
                    w.poule_id ? pouleNaam?.get(w.poule_id) : null,
                    w.ronde ? `ronde ${w.ronde}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <Bewerk w={w} velden={velden} av={av} />
              </li>
            ))}
          </ul>
        </Kaart>
      ))}
    </div>
  );
}

/** Knockoutboom van één bracket: kolommen per ronde, lege plekken met hun herkomst. */
export function Boom({
  wedstrijden,
  teamNaam,
  teams,
  velden,
  av,
}: {
  wedstrijden: Wedstrijd[];
  teamNaam: Map<string, string>;
  teams: Optie[];
  velden: Optie[];
  av: Av;
}) {
  const aantalRondes = Math.max(...wedstrijden.map((w) => w.ronde ?? 1));
  const rondes = Array.from({ length: aantalRondes }, (_, i) =>
    wedstrijden.filter((w) => w.ronde === i + 1).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
  );
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const herkomst = (w: Wedstrijd, kant: "thuis" | "uit") => {
    const bron = wedstrijden.find((x) => x.winnaar_naar_wedstrijd_id === w.id && x.winnaar_naar_slot === kant);
    return bron ? `Winnaar ${naamVan(bron).toLowerCase()}` : "Nog onbekend";
  };
  /** "Kwartfinale 2"; de finale heeft geen nummer. */
  const naamVan = (w: Wedstrijd) => {
    const ronde = rondeNaam(w.ronde ?? 1, aantalRondes);
    return (w.ronde ?? 1) === aantalRondes ? ronde : `${ronde} ${w.slot}`;
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:px-5">
      <div className="flex min-w-max gap-4">
        {rondes.map((ronde, i) => (
          <div key={i} className="flex w-48 flex-col">
            <h3 className="mb-2 text-sm font-semibold text-zinc-600">{rondeNaam(i + 1, aantalRondes)}</h3>
            <ol className="flex flex-1 flex-col justify-around gap-3">
              {ronde.map((w) => (
                <li key={w.id} className="rounded-lg border border-zinc-200 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-700">{naamVan(w)}</span>
                    <StatusLabel status={w.status} />
                  </div>
                  <div className="mb-2 text-xs text-zinc-500">
                    <span>
                      {[w.datum ? new Date(`${w.datum}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }) : null, w.starttijd?.slice(0, 5), w.veld_id ? veldNaam.get(w.veld_id) : null]
                        .filter(Boolean)
                        .join(" · ") || "Nog niet ingepland"}
                    </span>
                  </div>
                  {(["thuis", "uit"] as const).map((kant) => {
                    const team = w[`${kant}_team_id`];
                    const u = eerste(w.wedstrijd_uitslag);
                    const gespeeld = u && ["bezig", "bevestigd"].includes(w.status);
                    return (
                      <p key={kant} className="flex justify-between gap-2 border-t border-zinc-100 py-1 text-sm first-of-type:border-t-0">
                        <span className={team ? "font-medium" : "text-zinc-500"}>{team ? teamNaam.get(team) : herkomst(w, kant)}</span>
                        {gespeeld && <span className="tabular-nums">{kant === "thuis" ? u.score_thuis : u.score_uit}</span>}
                      </p>
                    );
                  })}
                  <Bewerk w={w} velden={velden} teams={teams} av={av} />
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

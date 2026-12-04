// Speelschema van een fase: wekelijks doorlopend vanaf de eerste speeldag (met datums zonder
// wedstrijden), of alleen op gekozen speeldagen (bijvoorbeeld de bekeravonden). De keuze tussen
// die twee is een schakelaar zonder JavaScript (CSS :has); wat je daarna opslaat bepaalt het schema.
import { datumKop, datumTekst } from "@/lib/fase";
import type { Planning } from "@/lib/regelset";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, KlapKaart, Knop, Toevoegen } from "@/components/ui";
import { wijzigPlanning } from "../acties";

export function Speelschema({
  av,
  faseId,
  planning,
  schema,
  standaardBegin,
  overslaan,
  dagInfo,
  toernooi,
  dicht,
}: {
  av: { org: string; terug: string };
  faseId: string;
  planning: Planning;
  schema: "wekelijks" | "data";
  standaardBegin: string;
  /** Dagen die een competitie sowieso overslaat (speeldagen van toernooien). */
  overslaan: string[];
  /** Per gekozen speeldag: competitiewedstrijden die er al staan en het aantal tijdslots. */
  dagInfo: Map<string, { competitie: number; slots: number }>;
  toernooi: boolean;
  dicht: boolean;
}) {
  const velden = (doe: string, extra: Record<string, string> = {}) => <ActieVelden {...av} fase_id={faseId} doe={doe} {...extra} />;
  const samenvatting =
    schema === "data"
      ? planning.datums.length
        ? aantal(planning.datums.length, "speeldag", "speeldagen")
        : "nog geen speeldagen"
      : planning.begindatum
        ? `wekelijks vanaf ${datumTekst(planning.begindatum)}`
        : "wekelijks";
  return (
    <KlapKaart titel={`Speelschema: ${samenvatting}`} dicht={dicht} className="mb-4">
      <div className="flex flex-col gap-3 [&:has(#schema-data:checked)_.schema-wekelijks]:hidden [&:has(#schema-wekelijks:checked)_.schema-data]:hidden">
        <fieldset className="flex flex-col">
          <legend className="sr-only">Speelschema</legend>
          {[
            { id: "schema-wekelijks", waarde: "wekelijks", label: "Wekelijks doorlopend", hulp: "Elke week op de speelmomenten, tot alle wedstrijden gespeeld zijn." },
            { id: "schema-data", waarde: "data", label: "Op gekozen speeldagen", hulp: "Bijvoorbeeld de bekeravonden, verspreid over het seizoen." },
          ].map((k) => (
            <label key={k.id} className="flex min-h-11 items-start gap-3 py-1">
              <input type="radio" id={k.id} name="speelschema" value={k.waarde} defaultChecked={schema === k.waarde} className="mt-1 size-5 accent-[var(--merk)]" />
              <span>
                {k.label}
                <span className="block text-sm text-zinc-500">{k.hulp}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="schema-wekelijks flex flex-col gap-3 border-t border-zinc-100 pt-3">
          <form action={wijzigPlanning} className="flex flex-wrap items-end gap-2">
            {velden("begin")}
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <Invoer label="Eerste speeldag" name="van" type="date" required defaultValue={planning.begindatum ?? standaardBegin} />
            </div>
            <Knop soort="secundair">Opslaan</Knop>
          </form>
          <div>
            <h3 className="text-sm font-medium text-zinc-800">Geen wedstrijden op</h3>
            <p className="text-sm text-zinc-500">Bijvoorbeeld feestdagen of vakanties. Het programma schuift dan een week op.</p>
            {planning.zonder.length > 0 && (
              <ul className="mt-2 divide-y divide-zinc-100 border-y border-zinc-100">
                {planning.zonder.map((d) => (
                  <li key={d} className="flex min-h-11 items-center justify-between gap-3">
                    {datumKop(d)}
                    <form action={wijzigPlanning}>
                      {velden("zonder_weg", { datum: d })}
                      <button className="min-h-11 px-2 text-sm text-zinc-600 underline">weghalen</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <Toevoegen label="Datum zonder wedstrijden toevoegen">
              <form action={wijzigPlanning} className="flex flex-wrap items-end gap-2">
                {velden("zonder_erbij")}
                <div className="min-w-0 flex-1 sm:max-w-xs">
                  <Invoer label="Datum" name="datum" type="date" required />
                </div>
                <Knop>Toevoegen</Knop>
              </form>
            </Toevoegen>
            {overslaan.length > 0 && (
              <p className="mt-2 text-sm text-zinc-500">Speeldagen van toernooien worden vanzelf overgeslagen: {overslaan.map((d) => datumTekst(d)).join(", ")}.</p>
            )}
          </div>
        </div>

        <div className="schema-data flex flex-col gap-3 border-t border-zinc-100 pt-3">
          <div>
            <h3 className="text-sm font-medium text-zinc-800">Speeldagen</h3>
            {planning.datums.length === 0 ? (
              <p className="text-sm text-zinc-500">Nog geen speeldagen. Voeg ze hieronder toe.</p>
            ) : (
              <ul className="mt-2 divide-y divide-zinc-100 border-y border-zinc-100">
                {planning.datums.map((d) => {
                  const info = dagInfo.get(d);
                  return (
                    <li key={d} className="flex min-h-11 items-center justify-between gap-3 py-1">
                      <span>
                        {datumKop(d)}
                        {info?.slots === 0 && <span className="block text-sm text-red-700">Geen speelmoment op deze dag: voeg er een toe bij het seizoen.</span>}
                        {toernooi && info && info.competitie > 0 && (
                          <span className="block text-sm text-amber-800">
                            Let op: er {info.competitie === 1 ? "staat" : "staan"} al {aantal(info.competitie, "competitiewedstrijd", "competitiewedstrijden")}{" "}
                            op deze dag.{planning.geen_competitie && " Genereer de competitie opnieuw of verplaats die speeldag."}
                          </span>
                        )}
                      </span>
                      <form action={wijzigPlanning}>
                        {velden("dag_weg", { datum: d })}
                        <button className="min-h-11 px-2 text-sm text-zinc-600 underline">weghalen</button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
            <Toevoegen label="Speeldag toevoegen" open={planning.datums.length === 0}>
              <form action={wijzigPlanning} className="flex flex-wrap items-end gap-2">
                {velden("dag_erbij")}
                <div className="min-w-0 flex-1 sm:max-w-xs">
                  <Invoer label="Datum" name="datum" type="date" required />
                </div>
                <Knop>Toevoegen</Knop>
              </form>
            </Toevoegen>
          </div>
          {toernooi && (
            <form action={wijzigPlanning} className="flex flex-wrap items-center gap-x-3 border-t border-zinc-100 pt-3">
              {velden("geen_competitie")}
              <label className="flex min-h-11 flex-1 items-start gap-3 py-1">
                <input type="checkbox" name="geen_competitie" defaultChecked={planning.geen_competitie} className="mt-1 size-5 accent-[var(--merk)]" />
                <span>
                  Geen competitie op deze speeldagen
                  <span className="block text-sm text-zinc-500">
                    De competitie slaat deze dagen over. Zet uit als het toernooi naast de competitie speelt, op vrije tijdslots.
                  </span>
                </span>
              </label>
              <Knop soort="secundair">Opslaan</Knop>
            </form>
          )}
        </div>
      </div>
    </KlapKaart>
  );
}

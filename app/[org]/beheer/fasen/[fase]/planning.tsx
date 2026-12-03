// Planningsvelden bij genereren en loten: de eerste speeldag en datums zonder wedstrijden.
// Zonder JavaScript: bewaarde datums zijn vinkjes, plus een paar lege datumvelden voor nieuwe.
import { datumKop, datumTekst } from "@/lib/fase";
import { Invoer } from "@/components/ui";

export function PlanningVelden({
  planning,
  standaardBegin,
  verplicht,
  overslaan,
}: {
  planning: { begindatum?: string; zonder: string[] };
  standaardBegin: string;
  verplicht: boolean;
  /** Avonden die sowieso worden overgeslagen (toernooiavonden bij een competitie). */
  overslaan: string[];
}) {
  return (
    <>
      <Invoer
        label="Eerste speeldag"
        name="van"
        type="date"
        required={verplicht}
        defaultValue={planning.begindatum ?? standaardBegin}
        hulp={verplicht ? undefined : "Leeg laten: zonder datum, dan plan je zelf."}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-zinc-800">Geen wedstrijden op</legend>
        <p className="mb-1 text-sm text-zinc-500">Bijvoorbeeld feestdagen of vakanties. Het programma schuift dan een week op.</p>
        {planning.zonder.map((d) => (
          <label key={d} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="zonder" value={d} defaultChecked className="size-5 accent-[var(--merk)]" />
            <span>{datumKop(d)}</span>
          </label>
        ))}
        <div className="grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              type="date"
              name="zonder"
              aria-label="Datum zonder wedstrijden"
              className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base"
            />
          ))}
        </div>
        {overslaan.length > 0 && (
          <p className="mt-1 text-sm text-zinc-500">
            Toernooiavonden worden vanzelf overgeslagen: {overslaan.map((d) => datumTekst(d)).join(", ")}.
          </p>
        )}
      </fieldset>
    </>
  );
}

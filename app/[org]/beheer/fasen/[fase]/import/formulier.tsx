"use client";
import { useActionState } from "react";
import { BESTAND, Knop, Tekstvak } from "@/components/ui";
import { importeerWedstrijden, type ImportUitkomst } from "../../acties";

const BEGIN: ImportUitkomst = { fouten: [], waarschuwingen: [] };

export function WedstrijdImport({ org, faseId, pouleId }: { org: string; faseId: string; pouleId: string }) {
  const [uitkomst, actie, bezig] = useActionState(importeerWedstrijden, BEGIN);
  return (
    <form action={actie} className="flex flex-col gap-4">
      <input type="hidden" name="org" value={org} />
      <input type="hidden" name="fase_id" value={faseId} />
      <input type="hidden" name="poule_id" value={pouleId} />
      {uitkomst.ok && (
        <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-green-800">
          {uitkomst.ok}
        </p>
      )}
      {uitkomst.waarschuwingen.length > 0 && (
        <div role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">
          <p className="font-medium">Let op (de wedstrijden zijn wel toegevoegd):</p>
          <ul className="list-inside list-disc">
            {uitkomst.waarschuwingen.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {uitkomst.fouten.length > 0 && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
          <p className="font-medium">{uitkomst.ok ? "Deze regels zijn overgeslagen:" : "Er is niets toegevoegd:"}</p>
          <ul className="list-inside list-disc">
            {uitkomst.fouten.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-800">Bestand (.csv)</span>
        <input type="file" name="bestand" accept=".csv,text/csv,text/plain" className={BESTAND} />
      </label>
      <Tekstvak
        label="Of plak de regels hier"
        name="tekst"
        key={uitkomst.ok ?? "invoer"}
        placeholder={"thuis;uit;datum;tijd;veld\nDe Kampioenen;FC Vrienden;31-01-2027;19:30;Veld 1"}
      />
      <Knop className="sm:self-start" disabled={bezig}>
        {bezig ? "Bezig…" : "Importeren"}
      </Knop>
    </form>
  );
}

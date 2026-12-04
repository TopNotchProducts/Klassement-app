import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { avondVerplaatsen } from "@/lib/programma";
import { ActieVelden, Invoer, Kaart, Knop, Leeg, Melding, PaginaKop } from "@/components/ui";
import { verplaatsHeleAvond } from "../../../acties";
import { laadFase, laadVelden } from "../../kop";

/** Morgen in Europe/Amsterdam (YYYY-MM-DD): eerder heeft verplaatsen geen zin. */
function morgen(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(d);
}

/**
 * Een hele speelavond verplaatsen (bijvoorbeeld als de zaal niet beschikbaar is): alle wedstrijden
 * die nog niet gespeeld zijn gaan in één keer naar een vrije avond, op dezelfde tijd en hetzelfde veld.
 */
export default async function AvondVerplaatsen({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/avond/[datum]">) {
  const { org, fase: faseId, datum } = await params;
  const zoek = await searchParams;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) notFound();
  const data = await laadFase(org, faseId);
  const { supabase, organisatie } = data;
  const [{ wedstrijden, verplaatsbaar, keuzes }, { data: teams }, velden] = await Promise.all([
    avondVerplaatsen(supabase, faseId, datum, morgen()),
    supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id),
    laadVelden(data),
  ]);
  if (wedstrijden.length === 0) notFound();
  const teamNaam = new Map((teams ?? []).map((t) => [t.id, t.naam]));
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const basis = `/${org}/beheer/fasen/${faseId}`;
  const terug = `${basis}/avond/${datum}`;
  const gespeeld = wedstrijden.length - verplaatsbaar.length;
  const lijst = [...wedstrijden].sort(
    (a, b) => (a.starttijd ?? "").localeCompare(b.starttijd ?? "") || (veldNaam.get(a.veld_id ?? "") ?? "").localeCompare(veldNaam.get(b.veld_id ?? "") ?? ""),
  );

  return (
    <>
      <Link href={basis} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {data.naam}
      </Link>
      <PaginaKop titel="Avond verplaatsen" uitleg={datumKop(datum)} />
      <Melding zoek={zoek} />
      <Kaart titel="Nieuwe datum" className="mb-4">
        {verplaatsbaar.length === 0 ? (
          <Leeg>Alle wedstrijden van deze avond zijn al gespeeld.</Leeg>
        ) : (
          <form action={verplaatsHeleAvond} className="flex flex-col gap-3">
            <ActieVelden org={org} terug={terug} naar={basis} fase_id={faseId} van={datum} />
            <p className="text-zinc-600">
              {verplaatsbaar.length === 1 ? "De wedstrijd gaat" : `Alle ${verplaatsbaar.length} wedstrijden gaan`} naar de nieuwe datum, op
              dezelfde tijd en hetzelfde veld. Dat kan alleen naar een avond waarop nog niets gepland is.
              {gespeeld > 0 && ` ${gespeeld === 1 ? "Eén wedstrijd is" : `${gespeeld} wedstrijden zijn`} al gespeeld en blijft staan.`}
            </p>
            <fieldset className="flex flex-col">
              <legend className="mb-1 text-sm font-medium text-zinc-800">Verplaatsen naar</legend>
              {keuzes.map((k, i) => (
                <label key={k.datum} className="flex min-h-11 items-start gap-3 py-1">
                  <input type="radio" name="nieuwe_datum" value={k.datum} defaultChecked={i === 0} className="mt-1 size-5 accent-[var(--merk)]" />
                  <span>
                    {datumKop(k.datum)}
                    <span className="block text-sm text-zinc-500">
                      {k.soort === "vrij" ? "Ingestelde datum zonder wedstrijden" : "Eerste speelavond na de laatste speelronde"}
                    </span>
                  </span>
                </label>
              ))}
              <label className="flex min-h-11 items-start gap-3 py-1">
                <input type="radio" name="nieuwe_datum" value="" defaultChecked={keuzes.length === 0} className="mt-1 size-5 accent-[var(--merk)]" />
                <span>Een andere datum</span>
              </label>
            </fieldset>
            <div className="max-w-xs">
              <Invoer label="Andere datum" name="andere_datum" type="date" hulp="Alleen nodig als je hierboven “Een andere datum” kiest." />
            </div>
            <div className="flex flex-wrap gap-2">
              <Knop>Avond verplaatsen</Knop>
              <Link href={basis} className="inline-flex min-h-11 items-center px-3 text-zinc-600 underline">
                Annuleren
              </Link>
            </div>
          </form>
        )}
      </Kaart>
      <Kaart titel="Wedstrijden op deze avond">
        <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
          {lijst.map((w) => (
            <li key={w.id} className="flex min-h-11 items-center gap-3 py-1.5">
              <span className="w-12 shrink-0 tabular-nums text-zinc-500">{w.starttijd?.slice(0, 5) ?? "—"}</span>
              <span className="min-w-0 flex-1">
                <span className="block sm:inline">{teamNaam.get(w.thuis_team_id ?? "") ?? "?"}</span>
                <span className="hidden text-zinc-400 sm:inline"> – </span>
                <span className="block sm:inline">{teamNaam.get(w.uit_team_id ?? "") ?? "?"}</span>
              </span>
              <span className="shrink-0 text-sm text-zinc-500">{veldNaam.get(w.veld_id ?? "") ?? ""}</span>
            </li>
          ))}
        </ul>
      </Kaart>
    </>
  );
}

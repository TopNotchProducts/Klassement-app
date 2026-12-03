import Link from "next/link";
import { notFound } from "next/navigation";
import { ActieVelden, Kaart, Knop, Leeg } from "@/components/ui";
import { deelKlassenIn } from "../../../seizoenen/acties";
import { FaseKop, laadFase } from "../kop";

/** Welke teams doen mee aan deze fase, en in welke poule. */
export default async function Teams({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/teams">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, organisatie, fase } = data;
  if (fase.type === "knockout") notFound();
  const [{ data: teams }, { data: inschrijvingen }] = await Promise.all([
    supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam"),
    supabase.from("inschrijving").select("team_id, poule_id").in("poule_id", fase.poules.map((p) => p.id)),
  ]);
  const indeling = new Map((inschrijvingen ?? []).map((i) => [i.team_id, i.poule_id]));
  const enkel = fase.poules.length === 1;

  return (
    <>
      <FaseKop org={org} data={data} actief="teams" zoek={zoek} />
      {(teams ?? []).length === 0 ? (
        <Leeg>
          Er zijn nog geen teams. <Link className="underline" href={`/${org}/beheer/teams`}>Voeg eerst teams toe</Link>.
        </Leeg>
      ) : (
        <>
        {enkel && indeling.size < (teams ?? []).length && (
          <form action={deelKlassenIn} className="mb-4">
            <ActieVelden org={org} terug={`/${org}/beheer/fasen/${faseId}/teams`} fase_id={faseId} />
            {(teams ?? []).map((t) => (
              <input key={t.id} type="hidden" name={`team:${t.id}`} value={fase.poules[0].id} />
            ))}
            <Knop soort="secundair">Alle {(teams ?? []).length} teams doen mee</Knop>
          </form>
        )}
        <form action={deelKlassenIn} className="flex flex-col gap-4">
          <ActieVelden org={org} terug={`/${org}/beheer/fasen/${faseId}/teams`} fase_id={faseId} />
          <Kaart>
            <p className="mb-3 text-sm text-zinc-600">
              {enkel
                ? `${[...indeling.values()].length} van de ${(teams ?? []).length} teams doen mee.${fase.type === "handmatig" ? " Bij het invoeren of importeren van wedstrijden worden teams ook automatisch toegevoegd." : ""}`
                : fase.poules.map((p) => `${p.naam}: ${[...indeling.values()].filter((v) => v === p.id).length}`).join(" · ")}
            </p>
            <ul className="flex flex-col divide-y divide-zinc-100">
              {(teams ?? []).map((t) => (
                <li key={t.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <label htmlFor={`team-${t.id}`} className="font-medium">
                    {t.naam}
                  </label>
                  <select
                    id={`team-${t.id}`}
                    name={`team:${t.id}`}
                    defaultValue={indeling.get(t.id) ?? ""}
                    className="min-h-11 rounded-lg border border-zinc-300 bg-white px-3 sm:w-64"
                  >
                    <option value="">Doet niet mee</option>
                    {fase.poules.map((p) => (
                      <option key={p.id} value={p.id}>
                        {enkel ? "Doet mee" : p.naam}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </Kaart>
          <Knop className="sm:self-start">Opslaan</Knop>
        </form>
        </>
      )}
    </>
  );
}

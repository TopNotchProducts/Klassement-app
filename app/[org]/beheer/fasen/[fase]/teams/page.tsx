import Link from "next/link";
import { notFound } from "next/navigation";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Bewerkbaar, Invoer, Kaart, Knop, Leeg, Toevoegen, VerwijderKnop } from "@/components/ui";
import { deelKlassenIn, maakKlasse, verwijderKlasse, wijzigKlasse } from "../../../seizoenen/acties";
import { FaseKop, laadFase } from "../kop";

/** Welke teams doen mee aan deze fase, en in welke poule. */
export default async function Teams({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/teams">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, organisatie, fase, onderdeel } = data;
  if (fase.type === "knockout") notFound();
  const [{ data: teams }, { data: inschrijvingen }] = await Promise.all([
    supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam"),
    supabase.from("inschrijving").select("team_id, poule_id").in("poule_id", fase.poules.map((p) => p.id)),
  ]);
  const indeling = new Map((inschrijvingen ?? []).map((i) => [i.team_id, i.poule_id]));
  const enkel = fase.poules.length === 1;
  const terug = `/${org}/beheer/fasen/${faseId}/teams`;
  const av = { org, terug };
  const [een, meer] = onderdeel.vorm === "competitie" ? ["Klasse", "Klassen"] : ["Poule", "Poules"];
  const perPoule = new Map<string, number>();
  for (const p of indeling.values()) perPoule.set(p, (perPoule.get(p) ?? 0) + 1);

  return (
    <>
      <FaseKop org={org} data={data} actief="teams" zoek={zoek} />
      {fase.type === "poule" && (
        <Kaart titel={meer} className="mb-4">
          <ul className="flex flex-col divide-y divide-zinc-100">
            {fase.poules.map((p) => (
              <li key={p.id}>
                <Bewerkbaar naam={p.naam} details={aantal(perPoule.get(p.id) ?? 0, "team", "teams")}>
                  <form action={wijzigKlasse} className="flex flex-col gap-2">
                    <ActieVelden {...av} id={p.id} />
                    <Invoer label="Naam" name="naam" defaultValue={p.naam} required />
                    <Knop soort="secundair" className="sm:self-start">
                      Opslaan
                    </Knop>
                  </form>
                  <VerwijderKnop actie={verwijderKlasse} vraag={`${p.naam} verwijderen?`}>
                    <ActieVelden {...av} id={p.id} />
                  </VerwijderKnop>
                </Bewerkbaar>
              </li>
            ))}
          </ul>
          <Toevoegen label={`${een} toevoegen`} open={fase.poules.length === 0}>
            <form action={maakKlasse} className="flex flex-col gap-3">
              <ActieVelden {...av} fase_id={faseId} volgorde={String(fase.poules.length)} />
              <Invoer label="Naam" name="naam" placeholder={een === "Klasse" ? `${fase.poules.length + 1}e klasse` : `Poule ${"ABCDEFGHIJKLMNOP"[fase.poules.length] ?? ""}`} required />
              <Knop className="sm:self-start">Toevoegen</Knop>
            </form>
          </Toevoegen>
        </Kaart>
      )}
      {fase.poules.length === 0 ? null : (teams ?? []).length === 0 ? (
        <Leeg>
          Er zijn nog geen teams. <Link className="underline" href={`/${org}/beheer/teams`}>Voeg eerst teams toe</Link>.
        </Leeg>
      ) : (
        <>
        {fase.poules.length === 1 && indeling.size < (teams ?? []).length && (
          <form action={deelKlassenIn} className="mb-4">
            <ActieVelden {...av} fase_id={faseId} />
            {(teams ?? []).map((t) => (
              <input key={t.id} type="hidden" name={`team:${t.id}`} value={fase.poules[0].id} />
            ))}
            <Knop soort="secundair">Alle {(teams ?? []).length} teams doen mee</Knop>
          </form>
        )}
        <form action={deelKlassenIn} className="flex flex-col gap-4">
          <ActieVelden {...av} fase_id={faseId} />
          <Kaart>
            <p className="mb-3 text-sm text-zinc-600">
              {enkel
                ? `${[...indeling.values()].length} van de ${(teams ?? []).length} teams doen mee.${fase.type === "handmatig" ? " Bij het invoeren of importeren van wedstrijden worden teams ook automatisch toegevoegd." : ""}`
                : `Kies per team in welke ${een.toLowerCase()} het speelt.`}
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
          <Knop className="sm:self-start">Indeling opslaan</Knop>
        </form>
        </>
      )}
    </>
  );
}

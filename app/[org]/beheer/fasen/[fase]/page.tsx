import Link from "next/link";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, KnopLink, Leeg } from "@/components/ui";
import { genereer, maakBoom, voegWedstrijdToe } from "../acties";
import { FaseKop, laadFase } from "./kop";
import { Boom, ConceptBalk, WEDSTRIJD_VELDEN, WedstrijdLijst, type Wedstrijd } from "./wedstrijden";

/** Programma van een fase: genereren (poules), invoeren (losse wedstrijden) of het schema (knockout). */
export default async function Programma({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, organisatie, fase, seizoen } = data;
  const terug = `/${org}/beheer/fasen/${faseId}`;
  const av = { org, terug };

  const [{ data: wedstrijdData }, { data: teamData }, { data: locaties }, { data: seizoenData }, { data: inschrijvingen }, { data: aanvoer }] =
    await Promise.all([
      supabase.from("wedstrijd").select(WEDSTRIJD_VELDEN).eq("fase_id", faseId),
      supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam"),
      supabase.from("locatie").select("naam, veld (id, naam, volgorde)").eq("organisatie_id", organisatie.id).order("naam"),
      supabase.from("seizoen").select("startdatum, einddatum, speelmoment (id)").eq("id", seizoen.id).single(),
      supabase.from("inschrijving").select("poule_id").in("poule_id", fase.poules.map((p) => p.id)),
      // Brackets die gevuld worden door de doorstroming van een eerdere fase.
      supabase.from("doorstroomregel").select("naar_bracket_id, van_fase_id").in("naar_bracket_id", fase.brackets.map((b) => b.id)),
    ]);
  const wedstrijden = (wedstrijdData ?? []) as Wedstrijd[];
  const teams = teamData ?? [];
  const teamNaam = new Map(teams.map((t) => [t.id, t.naam]));
  const velden = (locaties ?? []).flatMap((l) =>
    [...l.veld].sort((a, b) => a.volgorde - b.volgorde).map((v) => ({ id: v.id, naam: (locaties ?? []).length > 1 ? `${l.naam} · ${v.naam}` : v.naam })),
  );
  const pouleNaam = new Map(fase.poules.map((p) => [p.id, p.naam]));
  const teamsPerPoule = new Map<string, number>();
  for (const i of inschrijvingen ?? []) teamsPerPoule.set(i.poule_id, (teamsPerPoule.get(i.poule_id) ?? 0) + 1);
  const alGepubliceerd = wedstrijden.some((w) => w.status !== "concept");

  return (
    <>
      <FaseKop org={org} data={data} actief="programma" zoek={zoek} />
      <ConceptBalk wedstrijden={wedstrijden} faseId={faseId} av={av} />

      {fase.type === "poule" && !alGepubliceerd && (
        <Kaart titel={wedstrijden.length ? "Opnieuw genereren" : "Programma genereren"} className="mb-4">
          <p className="mb-3 text-sm text-zinc-600">
            Iedereen speelt {fase.regelset.keer_tegen_elkaar === 1 ? "één keer" : `${fase.regelset.keer_tegen_elkaar} keer`} tegen iedereen in
            de eigen poule ({fase.poules.map((p) => `${p.naam}: ${aantal(teamsPerPoule.get(p.id) ?? 0, "team", "teams")}`).join(", ")}). De
            wedstrijden worden verdeeld over de speelmomenten: elk team hooguit één keer per dag.
            {wedstrijden.length > 0 && " Het huidige concept wordt vervangen."}
          </p>
          {(seizoenData?.speelmoment ?? []).length === 0 ? (
            <Leeg>
              Er zijn nog geen speelmomenten. <Link className="underline" href={`/${org}/beheer/seizoenen/${seizoen.id}`}>Voeg ze toe bij het seizoen</Link>.
            </Leeg>
          ) : (
            <form action={genereer} className="flex flex-col gap-3">
              <ActieVelden {...av} fase_id={faseId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Invoer label="Eerste speeldag" name="van" type="date" required defaultValue={seizoenData?.startdatum ?? ""} />
                <Invoer label="Laatste speeldag" name="tot" type="date" required defaultValue={seizoenData?.einddatum ?? ""} />
              </div>
              <Knop className="sm:self-start">{wedstrijden.length ? "Opnieuw genereren" : "Genereren"}</Knop>
            </form>
          )}
        </Kaart>
      )}

      {fase.type === "handmatig" && (
        <Kaart titel="Wedstrijd toevoegen" className="mb-4">
          <form action={voegWedstrijdToe} className="flex flex-col gap-3">
            <ActieVelden {...av} fase_id={faseId} poule_id={fase.poules[0]?.id ?? ""} />
            <div className="grid gap-3 sm:grid-cols-2">
              {(["thuis", "uit"] as const).map((kant) => (
                <Keuze key={kant} label={kant === "thuis" ? "Thuis" : "Uit"} name={`${kant}_team_id`} required defaultValue="">
                  <option value="" disabled>
                    Kies een team
                  </option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.naam}
                    </option>
                  ))}
                </Keuze>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Invoer label="Datum (mag later)" name="datum" type="date" />
              <Invoer label="Tijd" name="starttijd" type="time" />
              <Keuze label="Veld" name="veld_id" defaultValue="">
                <option value="">Nog geen veld</option>
                {velden.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.naam}
                  </option>
                ))}
              </Keuze>
            </div>
            <div className="flex flex-wrap gap-2">
              <Knop>Toevoegen</Knop>
              <KnopLink soort="secundair" href={`${terug}/import`}>
                Importeren uit een bestand
              </KnopLink>
            </div>
          </form>
        </Kaart>
      )}

      {fase.type === "knockout" ? (
        <div className="flex flex-col gap-4">
          {fase.brackets.map((b) => {
            const boom = wedstrijden.filter((w) => w.bracket_id === b.id);
            const doorstroom = (aanvoer ?? []).find((r) => r.naar_bracket_id === b.id);
            const begonnen = boom.some((w) => !["concept", "gepland"].includes(w.status));
            return (
              <Kaart key={b.id} titel={b.naam}>
                {boom.length > 0 ? (
                  <Boom wedstrijden={boom} teamNaam={teamNaam} teams={teams} velden={velden} av={av} />
                ) : doorstroom ? (
                  <Leeg>
                    Dit schema wordt gevuld vanuit de stand.{" "}
                    <Link className="underline" href={`/${org}/beheer/fasen/${doorstroom.van_fase_id}/stand`}>
                      Bevestig daar de doorstroming
                    </Link>
                    .
                  </Leeg>
                ) : null}
                {!doorstroom && !begonnen && (
                  <details className="mt-3" open={boom.length === 0}>
                    <summary className="min-h-11 cursor-pointer content-center font-medium text-[var(--merk)]">
                      {boom.length ? "Schema opnieuw maken" : "Teams kiezen en schema maken"}
                    </summary>
                    <form action={maakBoom} className="mt-2 flex flex-col gap-3">
                      <ActieVelden {...av} bracket_id={b.id} />
                      <p className="text-sm text-zinc-600">
                        Geef elk deelnemend team een nummer: 1 is het sterkste team. Nummer 1 en 2 komen elkaar pas in de finale tegen. Bij een
                        aantal dat niet 2, 4, 8, 16 … is, krijgen de hoogste nummers een vrije eerste ronde. Laat leeg wie niet meedoet.
                      </p>
                      <ul className="grid gap-x-4 sm:grid-cols-2">
                        {teams.map((t) => (
                          <li key={t.id} className="flex items-center justify-between gap-3 border-b border-zinc-100 py-1">
                            <label htmlFor={`seed-${b.id}-${t.id}`}>{t.naam}</label>
                            <input
                              id={`seed-${b.id}-${t.id}`}
                              name={`seed:${t.id}`}
                              type="number"
                              min={1}
                              inputMode="numeric"
                              className="min-h-11 w-20 rounded-lg border border-zinc-300 px-2 text-center"
                            />
                          </li>
                        ))}
                      </ul>
                      <Knop className="sm:self-start">Schema maken</Knop>
                    </form>
                  </details>
                )}
              </Kaart>
            );
          })}
        </div>
      ) : wedstrijden.length === 0 ? (
        <Leeg>Er zijn nog geen wedstrijden.</Leeg>
      ) : (
        <WedstrijdLijst wedstrijden={wedstrijden} teamNaam={teamNaam} velden={velden} pouleNaam={fase.poules.length > 1 ? pouleNaam : undefined} av={av} />
      )}
    </>
  );
}

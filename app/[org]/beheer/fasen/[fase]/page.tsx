import Link from "next/link";
import { rondeNaam } from "@/lib/knockout";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Keuze, KlapKaart, Knop, Leeg, Toevoegen } from "@/components/ui";
import { competitieOverslaat, klassenVanSeizoen, periodeUitPlanning, speeldagInfo } from "@/lib/programma";
import { speelschema } from "@/lib/regelset";
import { genereer, loot, maakBoom, planKnockout, voegWedstrijdToe } from "../acties";
import { FaseKop, laadFase, laadVelden } from "./kop";
import { Speelschema } from "./planning";
import { Boom, ConceptBalk, WEDSTRIJD_VELDEN, WedstrijdLijst, type Wedstrijd } from "./wedstrijden";

/** Programma van een fase: genereren (poules), invoeren (losse wedstrijden) of het schema (knockout). */
export default async function Programma({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, organisatie, fase, seizoen, onderdeel } = data;
  const terug = `/${org}/beheer/fasen/${faseId}`;
  const av = { org, terug };

  const [{ data: wedstrijdData }, { data: teamData }, velden, { data: seizoenData }, { data: inschrijvingen }, { data: aanvoer }] =
    await Promise.all([
      supabase.from("wedstrijd").select(WEDSTRIJD_VELDEN).eq("fase_id", faseId),
      supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam"),
      laadVelden(data),
      supabase.from("seizoen").select("startdatum, speelmoment (id)").eq("id", seizoen.id).single(),
      supabase.from("inschrijving").select("poule_id, team_id").in("poule_id", fase.poules.map((p) => p.id)),
      // Brackets die gevuld worden door de doorstroming van een eerdere fase.
      supabase.from("doorstroomregel").select("naar_bracket_id, van_fase_id").in("naar_bracket_id", fase.brackets.map((b) => b.id)),
    ]);
  const wedstrijden = (wedstrijdData ?? []) as Wedstrijd[];
  const teams = teamData ?? [];
  const teamNaam = new Map(teams.map((t) => [t.id, t.naam]));
  const pouleNaam = new Map(fase.poules.map((p) => [p.id, p.naam]));
  const teamsPerPoule = new Map<string, number>();
  for (const i of inschrijvingen ?? []) teamsPerPoule.set(i.poule_id, (teamsPerPoule.get(i.poule_id) ?? 0) + 1);
  const alGepubliceerd = wedstrijden.some((w) => w.status !== "concept");
  const heeftSpeelmomenten = (seizoenData?.speelmoment ?? []).length > 0;
  const aantalTeams = [...teamsPerPoule.values()].reduce((a, b) => a + b, 0);
  const klassen = fase.type === "handmatig" ? await klassenVanSeizoen(supabase, faseId) : null;
  const klassenHier = new Set((inschrijvingen ?? []).map((i) => klassen?.klasse.get(i.team_id)).filter(Boolean));
  // Speelschema (poule- en lotingfase): wekelijks of op gekozen speeldagen.
  const metSchema = fase.type !== "knockout";
  const planning = fase.regelset.planning;
  const schema = speelschema(planning, onderdeel.vorm);
  const heeftSchema = periodeUitPlanning(planning, onderdeel.vorm) !== null;
  const [overslaan, dagInfo] = metSchema
    ? await Promise.all([
        onderdeel.vorm === "competitie" ? competitieOverslaat(supabase, faseId) : Promise.resolve([]),
        speeldagInfo(supabase, faseId, planning.datums),
      ])
    : [[], new Map<string, { competitie: number; slots: number }>()];
  const schemaUitleg = schema === "data" ? "over de gekozen speeldagen" : "wekelijks over de speelmomenten";

  return (
    <>
      <FaseKop org={org} data={data} actief="programma" zoek={zoek} />
      <ConceptBalk wedstrijden={wedstrijden} faseId={faseId} av={av} knockout={fase.type === "knockout"} inplannen={heeftSchema} />
      {metSchema && (
        <Speelschema
          av={av}
          faseId={faseId}
          planning={planning}
          schema={schema}
          standaardBegin={seizoenData?.startdatum ?? ""}
          overslaan={overslaan}
          dagInfo={dagInfo}
          toernooi={onderdeel.vorm === "toernooi"}
          dicht={wedstrijden.length > 0}
        />
      )}

      {fase.type === "poule" && !alGepubliceerd && (
        <KlapKaart titel={wedstrijden.length ? "Opnieuw genereren" : "Programma genereren"} dicht={wedstrijden.length > 0} className="mb-4">
          <p className="mb-3 text-sm text-zinc-600">
            Iedereen speelt {fase.regelset.keer_tegen_elkaar === 1 ? "één keer" : `${fase.regelset.keer_tegen_elkaar} keer`} tegen iedereen in
            de eigen {onderdeel.vorm === "competitie" ? "klasse" : "poule"} ({fase.poules.map((p) => `${p.naam}: ${aantal(teamsPerPoule.get(p.id) ?? 0, "team", "teams")}`).join(", ")}). De
            wedstrijden worden {schemaUitleg} verdeeld: elk team hooguit één keer per dag, en vroeg en laat eerlijk verdeeld.
            {wedstrijden.length > 0 && " Het huidige concept wordt vervangen."}
          </p>
          {(seizoenData?.speelmoment ?? []).length === 0 ? (
            <Leeg>
              Er zijn nog geen speelmomenten. <Link className="underline" href={`/${org}/beheer/seizoenen/${seizoen.id}`}>Voeg ze toe bij het seizoen</Link>.
            </Leeg>
          ) : (
            <form action={genereer} className="flex flex-col gap-3">
              <ActieVelden {...av} fase_id={faseId} />
              {!heeftSchema && <p className="text-sm text-amber-800">Vul eerst het speelschema hierboven in.</p>}
              <Knop className="sm:self-start" disabled={!heeftSchema}>
                {wedstrijden.length ? "Opnieuw genereren" : "Genereren"}
              </Knop>
            </form>
          )}
        </KlapKaart>
      )}

      {fase.type === "handmatig" && !alGepubliceerd && (
        <KlapKaart titel={wedstrijden.length ? "Opnieuw loten" : "Wedstrijden loten"} dicht={wedstrijden.length > 0} className="mb-4">
          {aantalTeams < 2 ? (
            <Leeg>
              Kies eerst <Link className="underline" href={`${terug}/teams`}>welke teams meedoen</Link>.
            </Leeg>
          ) : (
            <form action={loot} className="flex flex-col gap-3 [&:has(#modus-elke:checked)_.per-team]:hidden">
              <ActieVelden {...av} fase_id={faseId} />
              <p className="text-sm text-zinc-600">
                Elk van de {aantalTeams} teams krijgt tegenstanders door loting, nooit twee keer dezelfde. Per ronde speelt elk team één keer.
                {heeftSpeelmomenten && heeftSchema && ` De wedstrijden worden ${schemaUitleg} verdeeld: elk team hooguit één keer per dag.`}
                {!heeftSchema && " Kies de speeldagen bij Speelschema om de wedstrijden meteen in te plannen; anders krijgen ze nog geen datum."}
                {wedstrijden.length > 0 && " Het huidige concept wordt vervangen."}
              </p>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-sm font-medium text-zinc-800">Tegenstanders</legend>
                {[
                  { id: "modus-vrij", waarde: "willekeurig", label: "Willekeurig", hulp: "Ook uit de eigen klasse.", klassen: false },
                  { id: "modus-eigen", waarde: "eigen_klasse", label: "Alleen uit de eigen klasse", hulp: undefined, klassen: true },
                  { id: "modus-andere", waarde: "andere_klasse", label: "Niet uit de eigen klasse", hulp: undefined, klassen: true },
                  {
                    id: "modus-elke",
                    waarde: "elke_andere_klasse",
                    label: "Eén uit elke andere klasse",
                    hulp: klassenHier.size >= 2 ? `Met ${klassenHier.size} klassen speelt elk team ${klassenHier.size - 1} wedstrijden.` : undefined,
                    klassen: true,
                  },
                ].map((m) => {
                  const uit = m.klassen && klassenHier.size < 2;
                  return (
                    <label key={m.id} className={`flex min-h-11 items-start gap-3 py-1 ${uit ? "cursor-not-allowed text-zinc-400" : ""}`}>
                      <input
                        type="radio"
                        id={m.id}
                        name="modus"
                        value={m.waarde}
                        defaultChecked={m.waarde === "willekeurig"}
                        disabled={uit}
                        className="mt-1 size-5 accent-[var(--merk)]"
                      />
                      <span>
                        {m.label}
                        {m.hulp && !uit && <span className="block text-sm text-zinc-500">{m.hulp}</span>}
                      </span>
                    </label>
                  );
                })}
                {klassenHier.size < 2 && (
                  <p className="text-sm text-zinc-500">De keuzes met klassen kunnen pas als de teams in een competitie met meerdere klassen zijn ingedeeld.</p>
                )}
              </fieldset>
              <div className="per-team">
                <Invoer label="Wedstrijden per team" name="per_team" type="number" min={1} max={Math.max(1, aantalTeams - 1)} defaultValue={3} inputMode="numeric" />
              </div>
              <Knop className="sm:self-start">{wedstrijden.length ? "Opnieuw loten" : "Loten"}</Knop>
            </form>
          )}
        </KlapKaart>
      )}


      {fase.type === "knockout" ? (
        <div className="flex flex-col gap-4">
          {fase.brackets.map((b) => {
            const boom = wedstrijden.filter((w) => w.bracket_id === b.id);
            const doorstroom = (aanvoer ?? []).find((r) => r.naar_bracket_id === b.id);
            const begonnen = boom.some((w) => !["concept", "gepland"].includes(w.status));
            const losseWedstrijd = boom.length === 1;
            const aantalRondes = Math.max(0, ...boom.map((w) => w.ronde ?? 1));
            const open = boom.filter((w) => ["concept", "gepland", "uitgesteld"].includes(w.status));
            return (
              <Kaart key={b.id} titel={b.naam}>
                {boom.length > 0 ? (
                  <Boom wedstrijden={boom} bracketNaam={b.naam} teamNaam={teamNaam} velden={velden} basis={terug} />
                ) : doorstroom ? (
                  <Leeg>
                    Dit schema wordt gevuld vanuit de stand.{" "}
                    <Link className="underline" href={`/${org}/beheer/fasen/${doorstroom.van_fase_id}/stand`}>
                      Bevestig daar de doorstroming
                    </Link>
                    .
                  </Leeg>
                ) : null}
                {losseWedstrijd && (
                  <p className="mt-2 text-sm text-zinc-600">Tik op de wedstrijd om de teams, datum, tijd en het veld te kiezen.</p>
                )}
                {!losseWedstrijd && open.length > 0 && (
                  <details className="mt-3">
                    <summary className="min-h-11 cursor-pointer content-center font-medium text-[var(--merk)]">Rondes inplannen</summary>
                    <form action={planKnockout} className="mt-2 flex flex-col gap-3">
                      <ActieVelden {...av} bracket_id={b.id} />
                      <p className="text-sm text-zinc-600">
                        Kies per ronde een datum. Tijden en velden komen uit de speelmomenten. Twee rondes op dezelfde dag (zoals halve finale
                        en finale) kan: de latere ronde begint pas na de vorige.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {Array.from({ length: aantalRondes }, (_, i) => i + 1)
                          .filter((r) => open.some((w) => (w.ronde ?? 1) === r))
                          .map((r) => (
                            <Invoer
                              key={r}
                              label={rondeNaam(r, aantalRondes)}
                              name={`ronde_${r}`}
                              type="date"
                              defaultValue={boom.find((w) => (w.ronde ?? 1) === r && w.datum)?.datum ?? ""}
                            />
                          ))}
                      </div>
                      <Knop soort="secundair" className="sm:self-start">
                        Inplannen
                      </Knop>
                    </form>
                  </details>
                )}
                {!doorstroom && !begonnen && !losseWedstrijd && (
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
        <WedstrijdLijst
          wedstrijden={wedstrijden}
          teamNaam={teamNaam}
          velden={velden}
          pouleNaam={fase.poules.length > 1 ? pouleNaam : undefined}
          basis={terug}
        />
      )}
      {fase.type === "handmatig" && (
        <Kaart className="mt-4">
          <Toevoegen label="Wedstrijd toevoegen">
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
              <Knop className="sm:self-start">Toevoegen</Knop>
            </form>
          </Toevoegen>
          <p className="text-sm text-zinc-600">
            Staat de indeling al in een spreadsheet? <Link className="underline" href={`${terug}/import`}>Importeer hem uit een bestand</Link>.
          </p>
        </Kaart>
      )}
    </>
  );
}

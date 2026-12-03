import { TIEBREAKER_TEKST, TIEBREAKERS } from "@/lib/regelset";
import { ActieVelden, Invoer, Kaart, Keuze, Knop } from "@/components/ui";
import { wijzigRegels } from "../../acties";
import { FaseKop, laadFase } from "../kop";

export default async function Regels({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/regels">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { fase } = data;
  const r = fase.regelset;
  const terug = `/${org}/beheer/fasen/${faseId}/regels`;
  const knockout = fase.type === "knockout";

  return (
    <>
      <FaseKop org={org} data={data} actief="regels" zoek={zoek} />
      <form action={wijzigRegels} className="flex flex-col gap-4">
        <ActieVelden org={org} terug={terug} fase_id={faseId} />
        {!knockout && (
          <Kaart titel="Punten">
            <div className="grid grid-cols-3 gap-3">
              <Invoer label="Winst" name="winst" type="number" min={0} max={10} required defaultValue={r.punten.winst} />
              <Invoer label="Gelijk" name="gelijk" type="number" min={0} max={10} required defaultValue={r.punten.gelijk} />
              <Invoer label="Verlies" name="verlies" type="number" min={-5} max={10} required defaultValue={r.punten.verlies} />
            </div>
            {fase.type === "poule" && (
              <div className="mt-3">
                <Keuze label="Hoe vaak speelt elk team tegen elk ander team?" name="keer_tegen_elkaar" defaultValue={String(r.keer_tegen_elkaar)}>
                  <option value="1">Eén keer</option>
                  <option value="2">Twee keer (heen en terug)</option>
                  <option value="3">Drie keer</option>
                  <option value="4">Vier keer</option>
                </Keuze>
              </div>
            )}
          </Kaart>
        )}

        {!knockout && (
          <Kaart titel="Ranglijst">
            <div className="flex flex-col gap-3">
              <Keuze
                label="Volgorde op"
                name="rangschikking"
                defaultValue={r.rangschikking}
                hulp="Spelen niet alle teams even vaak? Kies dan “punten per wedstrijd”, anders telt een team met meer wedstrijden voor."
              >
                <option value="totaal">Totaal aantal punten</option>
                <option value="gemiddelde">Punten per wedstrijd (gemiddelde)</option>
              </Keuze>
              {fase.poules.length > 1 && (
                <Keuze label="Ranglijst" name="ranglijst" defaultValue={fase.ranglijst}>
                  <option value="per_poule">Per poule</option>
                  <option value="totaal">Eén ranglijst voor alle poules samen</option>
                </Keuze>
              )}
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-zinc-800">Bij gelijke stand beslist, in deze volgorde:</legend>
                <p className="mb-2 text-sm text-zinc-500">
                  “Onderling resultaat” kijkt alleen naar de wedstrijden tussen de teams die gelijk staan. Bij “punten per wedstrijd” tellen
                  doelsaldo en doelpunten ook per wedstrijd. “Loting” leg je vast op de stand-pagina als het zover is.
                </p>
                <ol className="flex flex-col gap-2">
                  {TIEBREAKERS.map((_, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <span className="w-5 text-right tabular-nums text-zinc-500">{i + 1}.</span>
                      <select
                        name={`tiebreaker_${i}`}
                        aria-label={`Tiebreaker ${i + 1}`}
                        defaultValue={r.tiebreakers[i] ?? ""}
                        className="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-white px-3"
                      >
                        <option value="">—</option>
                        {TIEBREAKERS.map((t) => (
                          <option key={t} value={t}>
                            {TIEBREAKER_TEKST[t]}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ol>
              </fieldset>
            </div>
          </Kaart>
        )}

        <Kaart titel="Speelduur">
          {knockout && (
            <p className="mb-3 text-sm text-zinc-600">Bij een gelijke stand na de speeltijd beslissen strafschoppen; de scheidsrechter vult de winnaar in.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Invoer label="Minuten per wedstrijd" name="wedstrijdduur" type="number" min={1} max={180} defaultValue={r.wedstrijdduur ?? ""} />
            {knockout && (
              <Invoer label="Minuten in de finale" name="wedstrijdduur_finale" type="number" min={1} max={180} defaultValue={r.wedstrijdduur_finale ?? ""} />
            )}
          </div>
          {/* Bij een knockout blijven de punten zoals ze waren. */}
          {knockout && (
            <>
              <input type="hidden" name="winst" value={r.punten.winst} />
              <input type="hidden" name="gelijk" value={r.punten.gelijk} />
              <input type="hidden" name="verlies" value={r.punten.verlies} />
              {r.tiebreakers.map((t, i) => (
                <input key={t} type="hidden" name={`tiebreaker_${i}`} value={t} />
              ))}
            </>
          )}
        </Kaart>
        <Knop className="sm:self-start">Regels opslaan</Knop>
      </form>
    </>
  );
}

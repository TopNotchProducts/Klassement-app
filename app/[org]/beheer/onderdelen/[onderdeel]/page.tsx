import Link from "next/link";
import { notFound } from "next/navigation";
import { vereisBeheerder } from "@/lib/auth";
import { FASE_TEKST } from "@/lib/fase";
import { SJABLONEN } from "@/lib/sjabloon";
import { eerste } from "@/lib/stand";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Melding, PaginaKop, VerwijderKnop } from "@/components/ui";
import { kiesSjabloon, verwijderOpzet } from "../../fasen/acties";

/** Een onderdeel (competitie, beker, supercup …): de opzet kiezen (sjabloon) en daarna de fasen openen. */
export default async function Onderdeel({ params, searchParams }: PageProps<"/[org]/beheer/onderdelen/[onderdeel]">) {
  const { org, onderdeel: onderdeelId } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const { data: onderdeel } = await supabase
    .from("onderdeel")
    .select(
      "id, naam, vorm, seizoen (id, naam), fase (id, type, volgorde, poule (id, naam, inschrijving (id)), bracket (id, naam), wedstrijd (status), doorstroomregel!doorstroomregel_van_fase_id_organisatie_id_fkey (positie_van, positie_tot, bracket (naam)))",
    )
    .eq("id", onderdeelId)
    .eq("organisatie_id", organisatie.id)
    .maybeSingle();
  if (!onderdeel) notFound();
  const seizoen = eerste(onderdeel.seizoen)!;
  const fasen = [...onderdeel.fase].sort((a, b) => a.volgorde - b.volgorde);
  const terug = `/${org}/beheer/onderdelen/${onderdeelId}`;
  // Voorkeuze: een onderdeel dat "competitie" heet is meestal een competitie.
  const standaard = /competitie/i.test(onderdeel.naam) ? "competitie" : "handmatig_knockouts";
  const av = { org, terug };
  const [soortEen, soortMeer] = onderdeel.vorm === "competitie" ? ["klasse", "klassen"] : ["poule", "poules"];
  const begonnen = fasen.some((f) => f.wedstrijd.some((w) => !["concept", "gepland"].includes(w.status)));

  return (
    <>
      <Link href={`/${org}/beheer/seizoenen/${seizoen.id}`} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {seizoen.naam}
      </Link>
      <PaginaKop titel={onderdeel.naam} uitleg={fasen.length ? "Open een fase om teams, programma en stand te beheren." : "Kies eerst hoe dit onderdeel gespeeld wordt."} />
      <Melding zoek={zoek} />

      {fasen.length > 0 ? (
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-3">
            {fasen.map((f, i) => {
              const gespeeld = f.wedstrijd.filter((w) => w.status === "bevestigd").length;
              const teams = f.poule.reduce((s, p) => s + p.inschrijving.length, 0);
              return (
                <li key={f.id}>
                  <Link href={`/${org}/beheer/fasen/${f.id}`} className="block rounded-xl border border-zinc-200 bg-white p-4 shadow-sm hover:border-[var(--merk)]">
                    <p className="text-sm text-zinc-500">Stap {i + 1}</p>
                    <p className="text-lg font-semibold">{f.type === "poule" && onderdeel.vorm === "competitie" ? "Competitie" : FASE_TEKST[f.type]}</p>
                    <p className="text-sm text-zinc-600">
                      {f.type === "knockout"
                        ? f.bracket.map((b) => b.naam).join(", ")
                        : `${f.poule.length > 1 ? `${aantal(f.poule.length, soortEen, soortMeer)}, ` : ""}${aantal(teams, "team", "teams")}`}
                      {` · ${aantal(f.wedstrijd.length, "wedstrijd", "wedstrijden")}`}
                      {gespeeld > 0 && `, ${gespeeld} gespeeld`}
                    </p>
                    {f.doorstroomregel.length > 0 && (
                      <p className="mt-1 text-sm text-zinc-600">
                        Daarna:{" "}
                        {f.doorstroomregel
                          .map((d) => `nr. ${d.positie_van}–${d.positie_tot}${f.poule.length > 1 ? " per poule" : ""} → ${eerste(d.bracket)?.naam ?? "?"}`)
                          .join(" · ")}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ol>
          {!begonnen && (
            <VerwijderKnop actie={verwijderOpzet} vraag="De hele opzet (fasen, poules, schema's en nog niet gespeelde wedstrijden) verwijderen om opnieuw te kiezen?">
              <ActieVelden {...av} onderdeel_id={onderdeelId} />
            </VerwijderKnop>
          )}
        </div>
      ) : (
        <form
          action={kiesSjabloon}
          className="flex flex-col gap-4 [&:has(#sj-competitie:checked):has(#playoffs-nee:checked)_.ko-kaart]:hidden [&:has(#sj-competitie:checked)_.alleen-toernooi]:hidden [&:has(#sj-competitie:not(:checked))_.alleen-competitie]:hidden [&:has(#sj-handmatig-knockouts:checked)_.poule-kaart]:hidden [&:has(#sj-knockout:checked)_.ko-kaart]:hidden [&:has(#sj-knockout:checked)_.poule-kaart]:hidden"
        >
          <ActieVelden {...av} onderdeel_id={onderdeelId} />
          <Kaart titel="Opzet">
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Opzet</legend>
              {Object.entries(SJABLONEN).map(([id, s]) => (
                <label key={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-3 has-[:checked]:border-[var(--merk)] has-[:checked]:bg-zinc-50">
                  <input
                    type="radio"
                    id={`sj-${id.replaceAll("_", "-")}`}
                    name="sjabloon"
                    value={id}
                    defaultChecked={id === standaard}
                    required
                    className="mt-1 size-5 accent-[var(--merk)]"
                  />
                  <span>
                    <span className="font-medium">{s.titel}</span>
                    <span className="block text-sm text-zinc-600">{s.uitleg}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </Kaart>
          <Kaart titel={<><span className="alleen-competitie">Klassen</span><span className="alleen-toernooi">Poules</span></>} className="poule-kaart">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-800">
                  <span className="alleen-competitie">Aantal klassen</span>
                  <span className="alleen-toernooi">Aantal poules</span>
                </span>
                <input
                  name="aantal_poules"
                  type="number"
                  min={1}
                  max={16}
                  defaultValue={1}
                  inputMode="numeric"
                  className="min-h-11 w-24 rounded-lg border border-zinc-300 bg-white px-3 text-base"
                />
                <span className="text-sm text-zinc-500">
                  <span className="alleen-competitie">Ze heten 1e klasse, 2e klasse …</span>
                  <span className="alleen-toernooi">Ze heten Poule A, Poule B …</span> Namen aanpassen, teams indelen en later nog een toevoegen doe
                  je daarna bij Teams.
                </span>
              </label>
              <Keuze label="Hoe vaak speelt elk team tegen elk ander team?" name="keer_tegen_elkaar" defaultValue="1">
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "Eén keer" : `${n} keer`}
                  </option>
                ))}
              </Keuze>
              <fieldset className="alleen-competitie flex flex-col">
                <legend className="mb-1 text-sm font-medium text-zinc-800">Play-offs na de competitie?</legend>
                {[
                  { id: "playoffs-nee", waarde: "nee", label: "Nee" },
                  { id: "playoffs-ja", waarde: "ja", label: "Ja, met een of meer knockouts" },
                ].map((k) => (
                  <label key={k.id} className="flex min-h-11 items-center gap-3">
                    <input type="radio" id={k.id} name="playoffs" value={k.waarde} defaultChecked={k.waarde === "nee"} className="size-5 accent-[var(--merk)]" />
                    {k.label}
                  </label>
                ))}
              </fieldset>
            </div>
          </Kaart>
          <Kaart titel={<><span className="alleen-competitie">Play-offs</span><span className="alleen-toernooi">Knockouts</span></>} className="ko-kaart">
            <p className="alleen-competitie mb-3 text-sm text-zinc-600">
              Geef elke knockout een naam en zeg welke plaatsen erheen gaan. De plaatsen gaan over de stand in de eigen klasse: 1–4 = de nummers 1
              tot en met 4 van elke klasse.
            </p>
            <p className="alleen-toernooi mb-3 text-sm text-zinc-600">
              Geef elke knockout een naam en zeg welke plaatsen erheen gaan. Bij poules is dat de plaats in de eigen poule (1–2 = de nummers 1 en
              2 van elke poule); bij losse wedstrijden de plaats in de totaalranglijst. Lege regels tellen niet mee.
            </p>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="grid grid-cols-[1fr_5rem_5rem] items-end gap-2">
                  <Invoer label={i === 0 ? "Naam" : `Naam (${i + 1})`} name={`ko_naam_${i}`} placeholder={["Grote beker", "Kleine beker", ""][i]} />
                  <Invoer label="Van plek" name={`ko_van_${i}`} type="number" min={1} inputMode="numeric" />
                  <Invoer label="t/m" name={`ko_tot_${i}`} type="number" min={1} inputMode="numeric" />
                </div>
              ))}
            </div>
          </Kaart>
          <Knop className="sm:self-start">Opzet aanmaken</Knop>
          <p className="text-sm text-zinc-600">Na het aanmaken kun je per fase de regels (punten, tiebreakers) nog aanpassen.</p>
        </form>
      )}
    </>
  );
}

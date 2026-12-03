import Link from "next/link";
import { notFound } from "next/navigation";
import { vereisBeheerder } from "@/lib/auth";
import { FASE_TEKST } from "@/lib/fase";
import { SJABLONEN } from "@/lib/sjabloon";
import { eerste } from "@/lib/stand";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Knop, Melding, PaginaKop, VerwijderKnop } from "@/components/ui";
import { kiesSjabloon, verwijderOpzet } from "../../fasen/acties";

/** Een toernooi: de opzet kiezen (sjabloon) en daarna de fasen openen. */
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
  const av = { org, terug };
  const begonnen = fasen.some((f) => f.wedstrijd.some((w) => !["concept", "gepland"].includes(w.status)));

  return (
    <>
      <Link href={`/${org}/beheer/seizoenen/${seizoen.id}`} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {seizoen.naam}
      </Link>
      <PaginaKop titel={onderdeel.naam} uitleg={fasen.length ? "Open een fase om teams, programma en stand te beheren." : "Kies eerst hoe dit toernooi gespeeld wordt."} />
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
                    <p className="text-lg font-semibold">{f.type === "knockout" && fasen.length === 1 && f.wedstrijd.length === 1 ? "Eén wedstrijd" : FASE_TEKST[f.type]}</p>
                    <p className="text-sm text-zinc-600">
                      {f.type === "knockout" && f.wedstrijd.length === 1
                        ? "Teams, datum en veld kies je hier"
                        : f.type === "knockout"
                        ? f.bracket.map((b) => b.naam).join(", ")
                        : `${f.poule.length > 1 ? `${f.poule.length} poules, ` : ""}${aantal(teams, "team", "teams")}`}
                      {f.wedstrijd.length !== 1 && ` · ${aantal(f.wedstrijd.length, "wedstrijd", "wedstrijden")}`}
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
          className="flex flex-col gap-4 [&:has(#sj-handmatig-knockouts:checked)_.poule-kaart]:hidden [&:has(#sj-knockout:checked)_.poule-kaart]:hidden [&:has(#sj-losse-wedstrijd:checked)_.ko-kaart]:hidden [&:has(#sj-losse-wedstrijd:checked)_.poule-kaart]:hidden"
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
                    defaultChecked={id === "knockout"}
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
          <Kaart titel="Poules" className="poule-kaart">
            <p className="mb-3 text-sm text-zinc-600">Teams deel je daarna in.</p>
            <Invoer label="Aantal poules" name="poules" type="number" min={1} max={16} defaultValue={2} />
          </Kaart>
          <Kaart titel="Knockouts" className="ko-kaart">
            <p className="mb-3 text-sm text-zinc-600">
              Geef elke knockout een naam en zeg welke plaatsen erheen gaan. Bij poules gaat het om de plaats in de eigen poule (1–2 = de nummers 1
              en 2 van elke poule); bij losse wedstrijden om de plaats in de totaalranglijst. Bij “Alleen knockout” vul je alleen een naam in. Lege
              regels tellen niet mee.
            </p>
            <div className="flex flex-col gap-3">
              {[
                { naam: onderdeel.naam, van: 1, tot: 2 },
                { naam: "", van: "", tot: "" },
                { naam: "", van: "", tot: "" },
              ].map((k, i) => (
                <div key={i} className="grid grid-cols-[1fr_5rem_5rem] items-end gap-2">
                  <Invoer label={i === 0 ? "Naam" : `Naam (${i + 1})`} name={`ko_naam_${i}`} defaultValue={k.naam} />
                  <Invoer label="Van plek" name={`ko_van_${i}`} type="number" min={1} defaultValue={k.van} />
                  <Invoer label="t/m" name={`ko_tot_${i}`} type="number" min={1} defaultValue={k.tot} />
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

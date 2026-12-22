import { bepaalDoorstroming } from "@/lib/doorstroming";
import type { Regel } from "@/lib/ranglijst";
import { TIEBREAKER_TEKST } from "@/lib/regelset";
import { eerste, laadStand, type StandGroep } from "@/lib/stand";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Leeg, Toevoegen, VerwijderKnop, Vinkje } from "@/components/ui";
import { bevestigDoorstroming, legLotingVast, verwijderCorrectie, voegCorrectieToe } from "../../acties";
import { FaseKop, laadFase } from "../kop";

const getal = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));

function Tabel({ groep, gemiddeld, grenzen }: { groep: StandGroep; gemiddeld: boolean; grenzen: Set<number> }) {
  const kolommen: { kop: string; titel: string; waarde: (r: Regel) => string; sterk?: boolean }[] = [
    { kop: "G", titel: "Gespeeld", waarde: (r) => String(r.gespeeld) },
    { kop: "P", titel: "Punten", waarde: (r) => String(r.punten), sterk: !gemiddeld },
    ...(gemiddeld ? [{ kop: "Gem.", titel: "Punten per wedstrijd", waarde: (r: Regel) => getal(r.gemiddelde), sterk: true }] : []),
    { kop: "W", titel: "Gewonnen", waarde: (r) => String(r.gewonnen) },
    { kop: "G", titel: "Gelijk", waarde: (r) => String(r.gelijk) },
    { kop: "V", titel: "Verloren", waarde: (r) => String(r.verloren) },
    { kop: "Doelp.", titel: "Doelpunten voor–tegen", waarde: (r) => `${r.voor}–${r.tegen}` },
    { kop: "+/−", titel: "Doelsaldo", waarde: (r) => (r.saldo > 0 ? `+${r.saldo}` : String(r.saldo)) },
  ];
  return (
    <div className="-mx-4 overflow-x-auto sm:-mx-5">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-lijn text-left text-leisteen">
            <th className="py-2 pl-4 pr-2 font-medium sm:pl-5">#</th>
            <th className="py-2 pr-2 font-medium">Team</th>
            {kolommen.map((k) => (
              <th key={k.titel} title={k.titel} className="px-2 py-2 text-right font-medium last:pr-4 sm:last:pr-5">
                <abbr title={k.titel} className="no-underline">
                  {k.kop}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groep.regels.map((r, i) => (
            <tr key={r.teamId} className={`border-b ${grenzen.has(i + 1) ? "border-leisteen/60" : "border-lijn"}`}>
              <td className="py-2 pl-4 pr-2 tabular-nums text-leisteen sm:pl-5">{r.positie}</td>
              <td className="py-2 pr-2">
                <span className="font-medium">{r.naam}</span>
                {r.correctie !== 0 && <span className="ml-1 text-xs text-red-700">({r.correctie > 0 ? "+" : ""}{r.correctie} pnt correctie)</span>}
                {r.onbeslist && r.gespeeld > 0 && <span className="block text-xs text-amber-700">staat helemaal gelijk: loting nodig</span>}
              </td>
              {kolommen.map((k) => (
                <td key={k.titel} className={`px-2 py-2 text-right tabular-nums last:pr-4 sm:last:pr-5 ${k.sterk ? "font-semibold" : ""}`}>
                  {k.waarde(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Stand({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/stand">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, volgende } = data;
  const terug = `/${org}/beheer/fasen/${faseId}/stand`;
  const av = { org, terug };

  const [stand, { data: regels }, { data: inschrijvingen }] = await Promise.all([
    laadStand(supabase, faseId),
    supabase
      .from("doorstroomregel")
      .select("id, positie_van, positie_tot, bracket (naam, wedstrijd (id)), poule (naam)")
      .eq("van_fase_id", faseId)
      .order("positie_van"),
    supabase
      .from("inschrijving")
      .select("id, team (naam), poule!inner (fase_id, naam), punt_correctie (id, punten, reden, aangemaakt_op)")
      .eq("poule.fase_id", faseId),
  ]);
  const teamsInFase = (inschrijvingen ?? [])
    .map((i) => ({ id: i.id, naam: eerste(i.team)?.naam ?? "?", poule: eerste(i.poule)?.naam ?? "", correcties: i.punt_correctie }))
    .sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  const correcties = teamsInFase
    .flatMap((t) => t.correcties.map((c) => ({ ...c, team: t.naam })))
    .sort((a, b) => b.aangemaakt_op.localeCompare(a.aangemaakt_op));
  if (!stand) return null;
  const doorstroom = (regels ?? []).map((r) => ({
    id: r.id,
    van: r.positie_van,
    tot: r.positie_tot,
    naar: (eerste(r.bracket) ?? eerste(r.poule))?.naam ?? "?",
    gevuld: (eerste(r.bracket)?.wedstrijd.length ?? 0) > 0,
  }));
  const uitkomst = bepaalDoorstroming(stand.groepen, doorstroom);
  const grenzen = new Set(doorstroom.flatMap((d) => [d.tot]));
  const gemiddeld = stand.regelset.rangschikking === "gemiddelde";
  const uitleg = [
    gemiddeld ? "De volgorde gaat op punten per wedstrijd" : "De volgorde gaat op punten",
    `bij gelijke stand beslist ${stand.regelset.tiebreakers.map((t) => TIEBREAKER_TEKST[t]).join(", dan ")}`,
  ].join("; ");
  const alleGespeeld = stand.groepen.some((g) => g.regels.some((r) => r.gespeeld > 0));
  const perPoule = stand.groepen.length > 1;
  // Wie na de laatste doorstroomplek komt, valt af.
  const laatste = Math.max(0, ...doorstroom.map((d) => d.tot));
  const grootste = Math.max(0, ...stand.groepen.map((g) => g.regels.length));
  const afvallers =
    doorstroom.length === 0 || grootste <= laatste
      ? null
      : perPoule
        ? `Nr. ${laatste + 1} en lager van elke poule vallen af.`
        : grootste === laatste + 1
          ? `Nr. ${grootste} valt af.`
          : `Nr. ${laatste + 1}–${grootste} vallen af.`;

  return (
    <>
      <FaseKop org={org} data={data} actief="stand" zoek={zoek} />
      <p className="mb-4 max-w-prose text-sm text-leisteen">{uitleg}. Alleen gespeelde (bevestigde) wedstrijden tellen mee.</p>

      <div className="flex flex-col gap-4">
        {stand.groepen.map((g) => {
          // Groepen teams die na alle tiebreakers nog gelijk staan: per groep een loting.
          const gelijk = new Map<number, Regel[]>();
          for (const r of g.regels) if (r.onbeslist && r.gespeeld > 0) gelijk.set(r.positie, [...(gelijk.get(r.positie) ?? []), r]);
          return (
            <Kaart key={g.pouleId ?? "totaal"} titel={stand.groepen.length > 1 ? g.naam : undefined}>
              {g.regels.length === 0 ? (
                <Leeg>Nog geen teams in {stand.groepen.length > 1 ? "deze poule" : "deze fase"}.</Leeg>
              ) : (
                <Tabel groep={g} gemiddeld={gemiddeld} grenzen={grenzen} />
              )}
              {g.waarschuwingen.map((w) => (
                <p key={w} className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {w}
                </p>
              ))}
              {[...gelijk.values()].map((groep) => (
                <form key={groep[0].teamId} action={legLotingVast} className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-300 p-3">
                  <ActieVelden {...av} fase_id={faseId} />
                  <p className="font-medium">Loting voor plek {groep[0].positie}</p>
                  <p className="text-sm text-leisteen">Deze teams staan na alle regels gelijk. Loot (bijvoorbeeld met de hand) en vul de uitkomst in.</p>
                  {groep.map((r, i) => (
                    <label key={r.teamId} className="flex items-center justify-between gap-3">
                      <span>{r.naam}</span>
                      <input
                        name={`lot:${r.teamId}`}
                        type="number"
                        min={1}
                        max={groep.length}
                        defaultValue={i + 1}
                        required
                        className="min-h-11 w-20 rounded-lg border border-leisteen/40 px-2 text-center"
                      />
                    </label>
                  ))}
                  <Knop soort="secundair" className="sm:self-start">
                    Loting vastleggen
                  </Knop>
                </form>
              ))}
            </Kaart>
          );
        })}

        <Kaart titel="Puntenaftrek">
          <p className="mb-3 text-sm text-leisteen">Bijvoorbeeld bij niet opkomen of een reglementaire straf. De stand telt de punten meteen mee en toont een sterretje bij het team.</p>
          {correcties.length === 0 ? (
            <Leeg>Nog geen puntenaftrek.</Leeg>
          ) : (
            <ul className="divide-y divide-lijn">
              {correcties.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="font-medium">{c.team}</span>{" "}
                    <span className={`font-semibold tabular-nums ${c.punten < 0 ? "text-red-700" : "text-kalk-donker"}`}>
                      {c.punten > 0 ? "+" : ""}
                      {c.punten} pnt
                    </span>
                    <span className="block text-sm text-leisteen">{c.reden}</span>
                  </span>
                  <VerwijderKnop actie={verwijderCorrectie} vraag={`De correctie van ${c.punten} punten voor ${c.team} verwijderen?`}>
                    <ActieVelden {...av} id={c.id} />
                  </VerwijderKnop>
                </li>
              ))}
            </ul>
          )}
          <Toevoegen label="Puntenaftrek toevoegen" open={false}>
            <form action={voegCorrectieToe} className="flex flex-col gap-3">
              <ActieVelden {...av} />
              <Keuze label="Team" name="inschrijving_id" required defaultValue="" disabled={teamsInFase.length === 0}>
                <option value="" disabled>
                  Kies een team
                </option>
                {teamsInFase.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.naam}
                    {perPoule ? ` (${t.poule})` : ""}
                  </option>
                ))}
              </Keuze>
              <Invoer label="Punten" name="punten" type="number" min={-99} max={99} step={1} defaultValue={-3} required hulp="Negatief voor aftrek (-3), positief om punten terug te geven." />
              <Invoer label="Reden" name="reden" required placeholder="Niet opgekomen op 12 januari" hulp="Staat bij de correctie in het beheer." />
              <Knop className="sm:self-start" disabled={teamsInFase.length === 0}>
                Vastleggen
              </Knop>
            </form>
          </Toevoegen>
        </Kaart>

        {doorstroom.length > 0 && (
          <Kaart titel="Doorstroming">
            <p className="mb-3 text-sm text-leisteen">
              {stand.open > 0
                ? `Er ${stand.open === 1 ? "is nog 1 wedstrijd" : `zijn nog ${stand.open} wedstrijden`} niet gespeeld of bevestigd. De stand kan dus nog veranderen.`
                : alleGespeeld
                  ? "Alle wedstrijden zijn gespeeld. Controleer wie waarheen gaat en bevestig."
                  : "Er is nog niet gespeeld."}
            </p>
            <ul className="mb-4 flex flex-col gap-1">
              {uitkomst.map((u, i) => (
                <li key={u.regel.id}>
                  <span className="font-medium">
                    Nr. {u.regel.van}–{u.regel.tot}
                    {perPoule ? " van elke poule" : ""}
                  </span>{" "}
                  → {u.regel.naar} <span className="text-leisteen">({aantal(u.teams.length, "team", "teams")})</span>
                  {doorstroom[i].gevuld && <span className="block text-sm text-amber-800">Heeft al een schema; dat wordt vervangen zolang er nog niet gespeeld is.</span>}
                </li>
              ))}
              {afvallers && <li className="text-leisteen">{afvallers}</li>}
            </ul>
            {uitkomst.flatMap((u) => [...u.blokkades.map((p) => ({ p, blok: true })), ...u.waarschuwingen.map((p) => ({ p, blok: false }))]).map(({ p, blok }) => (
              <p key={p} className={`mb-2 rounded-lg px-3 py-2 text-sm ${blok ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>
                {p}
              </p>
            ))}
            <form action={bevestigDoorstroming} className="flex flex-col gap-2">
              <ActieVelden {...av} fase_id={faseId} naar={volgende ? `/${org}/beheer/fasen/${volgende.id}` : terug} />
              {stand.open > 0 && <Vinkje name="toch" label="Toch doorgaan, ook al is nog niet alles gespeeld" />}
              <Knop className="sm:self-start" disabled={uitkomst.some((u) => u.blokkades.length > 0)}>
                Bevestigen en schema{doorstroom.length > 1 ? "'s" : ""} maken
              </Knop>
            </form>
          </Kaart>
        )}
      </div>
    </>
  );
}

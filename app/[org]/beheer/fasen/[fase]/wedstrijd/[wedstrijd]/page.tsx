import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { eerste } from "@/lib/stand";
import { avondSlots, seizoenWedstrijden } from "@/lib/programma";
import { controleerVerplaatsing, ruilOpties, type PlanWedstrijd } from "@/lib/verplaatsen";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Leeg, Melding, PaginaKop, VerwijderKnop } from "@/components/ui";
import { verplaats, verwijderWedstrijd, wijzigWedstrijd } from "../../../acties";
import { laadFase, laadVelden } from "../../kop";
import { knockoutNamen, StatusLabel, WEDSTRIJD_VELDEN, type Wedstrijd } from "../../wedstrijden";

/** Eén wedstrijd aanpassen: teams (knockout en losse wedstrijden), datum, tijd en veld. */
export default async function WedstrijdBewerken({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/wedstrijd/[wedstrijd]">) {
  const { org, fase: faseId, wedstrijd: wedstrijdId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  const { supabase, organisatie, fase, naam: faseNaam } = data;
  const [{ data: rij }, { data: teamData }, velden] = await Promise.all([
    supabase.from("wedstrijd").select(WEDSTRIJD_VELDEN).eq("id", wedstrijdId).eq("fase_id", faseId).maybeSingle(),
    supabase.from("team").select("id, naam").eq("organisatie_id", organisatie.id).order("naam"),
    laadVelden(data),
  ]);
  if (!rij) notFound();
  const w = rij as Wedstrijd;
  const teams = teamData ?? [];
  const teamNaam = new Map(teams.map((t) => [t.id, t.naam]));

  // Naam: bij een knockout "Halve finale 1", anders de teams.
  let titel = `${teamNaam.get(w.thuis_team_id ?? "") ?? "?"} – ${teamNaam.get(w.uit_team_id ?? "") ?? "?"}`;
  let herkomst: ((kant: "thuis" | "uit") => string) | null = null;
  if (w.bracket_id) {
    const { data: boom } = await supabase.from("wedstrijd").select(WEDSTRIJD_VELDEN).eq("bracket_id", w.bracket_id);
    const bracket = fase.brackets.find((b) => b.id === w.bracket_id);
    const namen = knockoutNamen((boom ?? []) as Wedstrijd[], bracket?.naam ?? "");
    titel = namen.naam(w);
    herkomst = (kant) => namen.herkomst(w, kant);
  }

  const basis = `/${org}/beheer/fasen/${faseId}`;
  const av = { org, terug: `${basis}/wedstrijd/${wedstrijdId}`, naar: basis };
  const gespeeld = !["concept", "gepland", "uitgesteld"].includes(w.status);
  const teamsKiezen = !gespeeld && fase.type !== "poule";
  const u = eerste(w.wedstrijd_uitslag);
  const verplaatsbaar = ["concept", "gepland", "uitgesteld"].includes(w.status);
  const naamVan = (id: string | null) => (id ? teamNaam.get(id) ?? "?" : null);

  // Verplaatsen: de tijdslots van de gekozen avond (standaard de huidige), met wat er staat.
  const avond = (typeof zoek.avond === "string" && /^\d{4}-\d{2}-\d{2}$/.test(zoek.avond) ? zoek.avond : null) ?? w.datum;
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const metRonde = zoek.ruilen === "1";
  const keuzes =
    verplaatsbaar && avond && !metRonde
      ? await avondSlots(supabase, faseId, avond).then(({ slots, alle }) =>
          slots.map((slot) => {
            const uitkomst = controleerVerplaatsing(w, slot, alle, (t) => teamNaam.get(t) ?? "?");
            const bezet = alle.find((x) => x.datum === slot.datum && x.starttijd?.slice(0, 5) === slot.starttijd && x.veld_id === slot.veldId);
            return { slot, uitkomst, bezet, hier: bezet?.id === w.id };
          }),
        )
      : [];
  // Ruilen met een andere speelronde: alleen de wedstrijden waarbij niemand dubbel komt te staan.
  const ruilen: PlanWedstrijd[] = verplaatsbaar && metRonde && w.datum ? ruilOpties(w, await seizoenWedstrijden(supabase, faseId)) : [];
  const naarSlot = (x: PlanWedstrijd) => `${x.datum}|${x.starttijd?.slice(0, 5)}|${x.veld_id}`;

  return (
    <>
      <Link href={basis} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {faseNaam}
      </Link>
      <PaginaKop
        titel={titel}
        uitleg={
          <>
            <StatusLabel status={w.status} />{" "}
            {w.datum ? datumKop(w.datum) : "Nog geen datum"}
            {u && gespeeld && ` · uitslag ${u.score_thuis}–${u.score_uit}`}
          </>
        }
      />
      <Melding zoek={zoek} />
      {verplaatsbaar && metRonde && (
        <Kaart titel="Ruilen met een andere speelronde" className="mb-4">
          <p className="mb-3 text-zinc-600">
            Deze wedstrijd ruilt van plek met een wedstrijd op een andere avond. Alleen wedstrijden waarbij geen team twee keer op een
            avond komt te staan, staan hieronder.
          </p>
          {ruilen.length === 0 ? (
            <Leeg>Er is geen wedstrijd op een andere avond waarmee deze wedstrijd kan ruilen.</Leeg>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100 border-y border-zinc-100">
              {ruilen.map((x) => (
                <li key={x.id} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-zinc-500">
                      {datumKop(x.datum!)} ·{" "}
                      <span className="whitespace-nowrap">
                        {x.starttijd?.slice(0, 5)} · {veldNaam.get(x.veld_id ?? "") ?? "?"}
                      </span>
                    </span>
                    <span className="block sm:inline">{naamVan(x.thuis_team_id) ?? "?"}</span>
                    <span className="hidden text-zinc-400 sm:inline"> – </span>
                    <span className="block sm:inline">{naamVan(x.uit_team_id) ?? "?"}</span>
                  </span>
                  <form action={verplaats}>
                    <ActieVelden {...av} id={w.id} slot={naarSlot(x)} />
                    <Knop soort="secundair">Ruilen</Knop>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <Link href={`${basis}/wedstrijd/${wedstrijdId}`} className="mt-3 inline-flex min-h-11 items-center text-zinc-600 underline">
            Terug naar tijdslots kiezen
          </Link>
        </Kaart>
      )}
      {verplaatsbaar && !metRonde && (
        <Kaart titel="Verplaatsen" className="mb-4">
          <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <Invoer label="Avond" name="avond" type="date" defaultValue={avond ?? ""} required />
            </div>
            <Knop soort="secundair">Tijden tonen</Knop>
          </form>
          {avond && keuzes.length === 0 ? (
            <Leeg>Op deze avond zijn geen speelmomenten. Kies een andere avond, of vul hieronder zelf een tijd en veld in.</Leeg>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100 border-y border-zinc-100">
              {keuzes.map(({ slot, uitkomst, bezet, hier }) => (
                <li key={`${slot.starttijd}|${slot.veldId}`} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="w-12 shrink-0 tabular-nums text-zinc-500">{slot.starttijd}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-zinc-500">{veldNaam.get(slot.veldId) ?? "?"}</span>
                    {hier ? (
                      <span className="font-medium">Hier staat deze wedstrijd nu</span>
                    ) : bezet ? (
                      <span>
                        <span className="block sm:inline">{naamVan(bezet.thuis_team_id) ?? "?"}</span>
                        <span className="hidden text-zinc-400 sm:inline"> – </span>
                        <span className="block sm:inline">{naamVan(bezet.uit_team_id) ?? "?"}</span>
                      </span>
                    ) : (
                      <span className="text-zinc-500">vrij</span>
                    )}
                    {!uitkomst.ok && !hier && <span className="block text-sm text-zinc-500">{uitkomst.reden}</span>}
                  </span>
                  {uitkomst.ok && (
                    <form action={verplaats}>
                      <ActieVelden {...av} id={w.id} slot={`${slot.datum}|${slot.starttijd}|${slot.veldId}`} />
                      <Knop soort="secundair">{bezet ? "Ruilen" : "Hierheen"}</Knop>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {w.datum && (
            <Link href={`${basis}/wedstrijd/${wedstrijdId}?ruilen=1`} className="mt-3 inline-flex min-h-11 items-center text-zinc-600 underline">
              Ruilen met een wedstrijd op een andere avond
            </Link>
          )}
        </Kaart>
      )}
      <Kaart titel={verplaatsbaar ? "Aanpassen" : undefined}>
        <form action={wijzigWedstrijd} className="flex flex-col gap-4">
          <ActieVelden {...av} id={w.id} />
          {teamsKiezen && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(["thuis", "uit"] as const).map((kant) => (
                <Keuze
                  key={kant}
                  label={kant === "thuis" ? "Thuis" : "Uit"}
                  name={`${kant}_team_id`}
                  defaultValue={w[`${kant}_team_id`] ?? ""}
                  hulp={herkomst && !w[`${kant}_team_id`] && herkomst(kant).startsWith("Winnaar") ? `Wordt vanzelf ingevuld: ${herkomst(kant).toLowerCase()}.` : undefined}
                >
                  <option value="">{herkomst ? herkomst(kant) : "Nog onbekend"}</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.naam}
                    </option>
                  ))}
                </Keuze>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Invoer label="Datum" name="datum" type="date" defaultValue={w.datum ?? ""} />
            <Invoer label="Tijd" name="starttijd" type="time" defaultValue={w.starttijd?.slice(0, 5) ?? ""} />
            <Keuze label="Veld" name="veld_id" defaultValue={w.veld_id ?? ""}>
              <option value="">Nog geen veld</option>
              {velden.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.naam}
                </option>
              ))}
            </Keuze>
          </div>
          <div className="flex flex-wrap gap-2">
            <Knop>Opslaan</Knop>
            <Link href={basis} className="inline-flex min-h-11 items-center px-3 text-zinc-600 underline">
              Annuleren
            </Link>
          </div>
        </form>
        {["concept", "gepland"].includes(w.status) && !w.bracket_id && (
          <div className="mt-4 border-t border-zinc-100 pt-3">
            <VerwijderKnop actie={verwijderWedstrijd} vraag="Deze wedstrijd verwijderen?">
              <ActieVelden {...av} id={w.id} />
            </VerwijderKnop>
          </div>
        )}
      </Kaart>
    </>
  );
}

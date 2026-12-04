import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop, morgenIso } from "@/lib/fase";
import { eerste } from "@/lib/stand";
import { andereDatumOpties, dagSlots } from "@/lib/programma";
import { controleerVerplaatsing, RUIL_FILTERS, ruilFilter, type Doel, type PlanWedstrijd, type RuilFilter } from "@/lib/verplaatsen";
import { ActieVelden, Invoer, Kaart, Keuze, KlapKaart, Knop, KnopLink, Leeg, Melding, PaginaKop, VerwijderKnop } from "@/components/ui";
import { verplaats, verwijderWedstrijd, wijzigWedstrijd } from "../../../acties";
import { laadFase, laadVelden } from "../../kop";
import { knockoutNamen, StatusLabel, WEDSTRIJD_VELDEN, type Wedstrijd } from "../../wedstrijden";

/**
 * Eén wedstrijd. Verplaatsen gaat in twee stappen: eerst de andere tijdslots op dezelfde dag
 * (ruilen of een vrije plek), en met "Naar een andere datum" alleen de mogelijkheden waarbij
 * geen team twee keer op een dag speelt. Zelf datum, tijd, veld (en bij een knockout de teams)
 * invullen kan daaronder.
 */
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
  const hier = `${basis}/wedstrijd/${wedstrijdId}`;
  const av = { org, terug: hier, naar: basis };
  const verplaatsbaar = ["concept", "gepland", "uitgesteld"].includes(w.status);
  const gespeeld = !verplaatsbaar;
  const teamsKiezen = !gespeeld && fase.type !== "poule";
  const u = eerste(w.wedstrijd_uitslag);
  const naamVan = (id: string | null) => (id ? teamNaam.get(id) ?? "?" : "?");
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const slotWaarde = (s: Doel) => `${s.datum}|${s.starttijd}|${s.veldId}`;
  const tijdVeld = (tijd: string | null | undefined, veld: string | null) => `${tijd?.slice(0, 5) ?? "—"} · ${veldNaam.get(veld ?? "") ?? "?"}`;

  // Zonder datum valt er op "dezelfde dag" niets te kiezen: dan meteen de andere datums.
  const anderedatum = verplaatsbaar && (zoek.verplaats === "ander" || !w.datum);
  const dezelfdeDag =
    verplaatsbaar && w.datum && !anderedatum
      ? await dagSlots(supabase, faseId, w.datum).then(({ slots, alle }) =>
          slots.map((slot) => {
            const uitkomst = controleerVerplaatsing(w, slot, alle, (t) => teamNaam.get(t) ?? "?");
            const bezet = alle.find((x) => x.datum === slot.datum && x.starttijd?.slice(0, 5) === slot.starttijd && x.veld_id === slot.veldId);
            return { slot, uitkomst, bezet, hierNu: bezet?.id === w.id };
          }),
        )
      : [];
  const opties = anderedatum ? await andereDatumOpties(supabase, faseId, w, morgenIso()) : null;
  // Filters voor ruilen (aan/uit via de URL, zonder JavaScript): ?f=teams,klasse
  const metKlassen = fase.poules.length > 1;
  const filterKeuzes = (Object.keys(RUIL_FILTERS) as RuilFilter[]).filter((f) => f !== "klasse" || metKlassen);
  const filters = new Set(
    (typeof zoek.f === "string" ? zoek.f.split(",") : []).filter((f): f is RuilFilter => (filterKeuzes as string[]).includes(f)),
  );
  const ruilen = opties ? ruilFilter(w, opties.ruilen, filters) : [];
  const filterLink = (f: RuilFilter) => {
    const nieuw = new Set(filters);
    if (nieuw.has(f)) nieuw.delete(f);
    else nieuw.add(f);
    return `${hier}?verplaats=ander${nieuw.size ? `&f=${[...nieuw].join(",")}` : ""}`;
  };
  const pouleNaam = new Map(fase.poules.map((p) => [p.id, p.naam]));

  const regelTeams = (x: Pick<PlanWedstrijd, "thuis_team_id" | "uit_team_id">) => (
    <>
      <span className="block sm:inline">{naamVan(x.thuis_team_id)}</span>
      <span className="hidden text-zinc-400 sm:inline"> – </span>
      <span className="block sm:inline">{naamVan(x.uit_team_id)}</span>
    </>
  );
  const naarKnop = (slot: Doel, tekst: string) => (
    <form action={verplaats}>
      <ActieVelden {...av} id={w.id} slot={slotWaarde(slot)} />
      <Knop soort="secundair">{tekst}</Knop>
    </form>
  );

  return (
    <>
      <Link href={basis} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {faseNaam}
      </Link>
      <PaginaKop
        titel={titel}
        uitleg={
          <>
            <StatusLabel status={w.status} /> {w.datum ? `${datumKop(w.datum)} · ${tijdVeld(w.starttijd, w.veld_id)}` : "Nog geen datum"}
            {u && gespeeld && ` · uitslag ${u.score_thuis}–${u.score_uit}`}
          </>
        }
      />
      <Melding zoek={zoek} />

      {verplaatsbaar && !anderedatum && (
        <Kaart titel="Verplaatsen op dezelfde dag" className="mb-4">
          {dezelfdeDag.length <= 1 ? (
            <Leeg>Op deze dag zijn geen andere tijdslots.</Leeg>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100 border-y border-zinc-100">
              {dezelfdeDag.map(({ slot, uitkomst, bezet, hierNu }) => (
                <li key={`${slot.starttijd}|${slot.veldId}`} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="w-12 shrink-0 tabular-nums text-zinc-500">{slot.starttijd}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-zinc-500">{veldNaam.get(slot.veldId) ?? "?"}</span>
                    {hierNu ? (
                      <span className="font-medium">Hier staat deze wedstrijd nu</span>
                    ) : bezet ? (
                      <span>{regelTeams(bezet)}</span>
                    ) : (
                      <span className="text-zinc-500">vrij</span>
                    )}
                    {!uitkomst.ok && !hierNu && <span className="block text-sm text-zinc-500">{uitkomst.reden}</span>}
                  </span>
                  {uitkomst.ok && naarKnop(slot, bezet ? "Ruilen" : "Hierheen")}
                </li>
              ))}
            </ul>
          )}
          <KnopLink href={`${hier}?verplaats=ander`} soort="secundair" className="mt-4">
            Naar een andere datum
          </KnopLink>
        </Kaart>
      )}

      {opties && (
        <Kaart titel="Naar een andere datum" className="mb-4">
          <p className="mb-3 text-zinc-600">Alleen de mogelijkheden waarbij geen team twee keer op een dag speelt.</p>
          <h3 className="mb-1 font-medium text-zinc-900">Ruilen met een wedstrijd op een andere dag</h3>
          <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Filters">
            {filterKeuzes.map((f) => (
              <Link
                key={f}
                href={filterLink(f)}
                aria-pressed={filters.has(f)}
                className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm ${
                  filters.has(f) ? "border-[var(--merk)] bg-[var(--merk)] text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {filters.has(f) ? "✓ " : ""}
                {RUIL_FILTERS[f]}
              </Link>
            ))}
          </div>
          <p className="mb-2 text-sm text-zinc-500">
            {ruilen.length === opties.ruilen.length ? `${opties.ruilen.length} mogelijk` : `${ruilen.length} van ${opties.ruilen.length} mogelijk`}
          </p>
          {ruilen.length === 0 ? (
            <p className="mb-4 text-sm text-zinc-500">
              {opties.ruilen.length ? "Geen wedstrijd die bij deze filters past." : "Er is geen wedstrijd waarmee deze wedstrijd kan ruilen."}
            </p>
          ) : (
            <ul className="mb-4 flex flex-col divide-y divide-zinc-100 border-y border-zinc-100">
              {ruilen.map((x) => (
                <li key={x.id} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-zinc-500">
                      {datumKop(x.datum!)} · <span className="whitespace-nowrap">{tijdVeld(x.starttijd, x.veld_id)}</span>
                      {metKlassen && x.poule_id && ` · ${pouleNaam.get(x.poule_id) ?? "andere klasse"}`}
                    </span>
                    {regelTeams(x)}
                  </span>
                  {naarKnop({ datum: x.datum!, starttijd: x.starttijd!.slice(0, 5), veldId: x.veld_id! }, "Ruilen")}
                </li>
              ))}
            </ul>
          )}
          <h3 className="mb-1 font-medium text-zinc-900">Vrije plekken</h3>
          {opties.plekken.length === 0 ? (
            <p className="text-sm text-zinc-500">Er is geen dag met een vrij tijdslot waarop beide teams vrij zijn.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100 border-y border-zinc-100">
              {opties.plekken.map(({ slot, soort }) => (
                <li key={slot.datum} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    {datumKop(slot.datum)}
                    <span className="block text-sm text-zinc-500">
                      {tijdVeld(slot.starttijd, slot.veldId)}
                      {soort === "vrij" && " · ingestelde vrije datum"}
                      {soort === "na_laatste" && " · na de laatste speelronde"}
                    </span>
                  </span>
                  {naarKnop(slot, "Hierheen")}
                </li>
              ))}
            </ul>
          )}
          {w.datum && (
            <Link href={hier} className="mt-3 inline-flex min-h-11 items-center text-zinc-600 underline">
              Terug naar dezelfde dag
            </Link>
          )}
        </Kaart>
      )}

      <KlapKaart titel={teamsKiezen ? "Teams, datum en tijd" : verplaatsbaar ? "Zelf datum en tijd invullen" : "Datum en tijd"} dicht={verplaatsbaar && !teamsKiezen}>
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
          {verplaatsbaar && !teamsKiezen && (
            <p className="text-sm text-zinc-600">Voor uitzonderingen. Een team kan nooit twee keer op een dag spelen.</p>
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
      </KlapKaart>
    </>
  );
}

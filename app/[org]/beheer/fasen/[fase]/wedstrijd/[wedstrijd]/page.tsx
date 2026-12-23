import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { datumKop, morgenIso } from "@/lib/fase";
import { eerste } from "@/lib/stand";
import { andereDatumOpties, dagSlots } from "@/lib/programma";
import { controleerVerplaatsing, RUIL_FILTERS, ruilFilter, type Doel, type PlanWedstrijd, type RuilFilter } from "@/lib/verplaatsen";
import { ActieVelden, Invoer, Kaart, Keuze, KlapKaart, Knop, KnopLink, Leeg, Melding, PaginaKop, Schakelaar, VerwijderKnop } from "@/components/ui";
import { scheidsrechterLink, verplaats, verwijderWedstrijd, wijzigWedstrijd } from "../../../acties";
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

  const { data: tokenRij } = await supabase.from("wedstrijd_token").select("token").eq("wedstrijd_id", wedstrijdId).maybeSingle();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const linkUrl = tokenRij ? `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}/s/${tokenRij.token}` : null;
  const invoerbaar = !!w.thuis_team_id && !!w.uit_team_id && ["gepland", "bezig", "bevestigd"].includes(w.status);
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
  const filterKeuzes = Object.keys(RUIL_FILTERS) as RuilFilter[];
  const beschikbaar = (f: RuilFilter) => f !== "klasse" || metKlassen;
  const filters = new Set(
    (typeof zoek.f === "string" ? zoek.f.split(",") : []).filter((f): f is RuilFilter => (filterKeuzes as string[]).includes(f) && beschikbaar(f as RuilFilter)),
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
      <span className="hidden text-leisteen/60 sm:inline"> – </span>
      <span className="block sm:inline">{naamVan(x.uit_team_id)}</span>
    </>
  );
  const naarKnop = (slot: Doel, tekst: string) => (
    <form action={verplaats}>
      <ActieVelden {...av} id={w.id} slot={slotWaarde(slot)} />
      <Knop>{tekst}</Knop>
    </form>
  );

  return (
    <>
      <Link href={basis} className="mb-3 inline-block text-sm text-leisteen underline">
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

      <Kaart titel="Uitslag" className="mb-4">
        <div className="flex flex-col gap-3">
          <KnopLink href={`/${org}/scheidsrechter/${wedstrijdId}`} className={`sm:self-start ${invoerbaar ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!invoerbaar}>
            Uitslag invoeren
          </KnopLink>
          {!invoerbaar && (
            <p className="text-sm text-leisteen">
              {w.status === "concept" ? "Kan pas na publiceren." : !w.thuis_team_id || !w.uit_team_id ? "Kan pas als beide teams bekend zijn." : "Deze wedstrijd is afgelast, uitgesteld of gestaakt."}
            </p>
          )}
          <p className="text-sm text-leisteen">Scheidsrechters voeren de uitslag in na inloggen (via Leden toevoegen als scheidsrechter); zij zien alle wedstrijden van de club.</p>
        </div>
      </Kaart>

      <Kaart titel="Reserve: link voor de scheidsrechter" className="mb-4">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-inkt">
            Voor als de scheidsrechter niet kan inloggen. Met deze link kan iedereen, zonder in te loggen, de uitslag van <strong>alleen deze wedstrijd</strong> invoeren en
            wijzigen.
          </p>
          <ul className="list-disc pl-5 text-sm text-inkt">
            <li>Stuur de link alleen naar de scheidsrechter van deze wedstrijd, in een privébericht.</li>
            <li>Nooit in een groepsapp, op de website of naar spelers en aanvoerders.</li>
            <li>Twijfel je of de link bij de verkeerde is beland? Maak een nieuwe link; de oude werkt dan meteen niet meer.</li>
          </ul>
          {linkUrl && <input readOnly value={linkUrl} aria-label="Scheidsrechterslink" className="min-h-11 w-full min-w-0 rounded-knop border border-leisteen/40 bg-zaal px-3 font-mono text-sm text-inkt" />}
          <form action={scheidsrechterLink} className="flex flex-wrap gap-2">
            <ActieVelden org={org} terug={hier} id={wedstrijdId} />
            {linkUrl && <input type="hidden" name="vervang" value="on" />}
            <Knop disabled={!invoerbaar}>
              {linkUrl ? "Nieuwe link maken (oude vervalt)" : "Link maken"}
            </Knop>
          </form>
          {!invoerbaar && <p className="text-sm text-leisteen">Een link kan pas als de uitslag ingevoerd kan worden (zie hierboven).</p>}
        </div>
      </Kaart>

      {verplaatsbaar && !anderedatum && (
        <Kaart titel="Verplaatsen op dezelfde dag" className="mb-4">
          {dezelfdeDag.length <= 1 ? (
            <Leeg>Op deze dag zijn geen andere tijdslots.</Leeg>
          ) : (
            <ul className="flex flex-col divide-y divide-lijn border-y border-lijn">
              {dezelfdeDag.map(({ slot, uitkomst, bezet, hierNu }) => (
                <li key={`${slot.starttijd}|${slot.veldId}`} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="w-12 shrink-0 tabular-nums text-leisteen">{slot.starttijd}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-leisteen">{veldNaam.get(slot.veldId) ?? "?"}</span>
                    {hierNu ? (
                      <span className="font-medium">Hier staat deze wedstrijd nu</span>
                    ) : bezet ? (
                      <span>{regelTeams(bezet)}</span>
                    ) : (
                      <span className="text-leisteen">vrij</span>
                    )}
                    {!uitkomst.ok && !hierNu && <span className="block text-sm text-leisteen">{uitkomst.reden}</span>}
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
          <p className="mb-3 text-leisteen">Alleen de mogelijkheden waarbij geen team twee keer op een dag speelt.</p>
          <h3 className="mb-1 font-medium text-inkt">Ruilen met een wedstrijd op een andere dag</h3>
          <div className="mb-2 grid sm:grid-cols-2 sm:gap-x-6" role="group" aria-label="Filters">
            {filterKeuzes.map((f) => (
              <Schakelaar
                key={f}
                label={RUIL_FILTERS[f]}
                aan={filters.has(f)}
                href={filterLink(f)}
                uit={!beschikbaar(f)}
                hulp={!beschikbaar(f) ? (fase.poules.length === 1 ? "Er is maar één klasse." : "Deze fase heeft geen klassen.") : undefined}
              />
            ))}
          </div>
          <p className="mb-2 text-sm text-leisteen">
            {ruilen.length === opties.ruilen.length ? `${opties.ruilen.length} mogelijk` : `${ruilen.length} van ${opties.ruilen.length} mogelijk`}
          </p>
          {ruilen.length === 0 ? (
            <p className="mb-4 text-sm text-leisteen">
              {opties.ruilen.length ? "Geen wedstrijd die bij deze filters past." : "Er is geen wedstrijd waarmee deze wedstrijd kan ruilen."}
            </p>
          ) : (
            <ul className="mb-4 flex flex-col divide-y divide-lijn border-y border-lijn">
              {ruilen.map((x) => (
                <li key={x.id} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-leisteen">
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
          <h3 className="mb-1 font-medium text-inkt">Vrije plekken</h3>
          {opties.plekken.length === 0 ? (
            <p className="text-sm text-leisteen">Er is geen dag met een vrij tijdslot waarop beide teams vrij zijn.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-lijn border-y border-lijn">
              {opties.plekken.map(({ slot, soort }) => (
                <li key={slot.datum} className="flex min-h-12 items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    {datumKop(slot.datum)}
                    <span className="block text-sm text-leisteen">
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
            <Link href={hier} className="mt-3 inline-flex min-h-11 items-center text-leisteen underline">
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
            <p className="text-sm text-leisteen">Voor uitzonderingen. Een team kan nooit twee keer op een dag spelen.</p>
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
            <Link href={basis} className="inline-flex min-h-11 items-center px-3 text-leisteen underline">
              Annuleren
            </Link>
          </div>
        </form>
        {["concept", "gepland"].includes(w.status) && !w.bracket_id && (
          <div className="mt-4 border-t border-lijn pt-3">
            <VerwijderKnop actie={verwijderWedstrijd} vraag="Deze wedstrijd verwijderen?">
              <ActieVelden {...av} id={w.id} />
            </VerwijderKnop>
          </div>
        )}
      </KlapKaart>
    </>
  );
}

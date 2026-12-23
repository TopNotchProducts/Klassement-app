import type { ReactNode } from "react";
import { vereisBeheerder } from "@/lib/auth";
import { emailsVan } from "@/lib/gebruikers";
import { eerste } from "@/lib/stand";
import { Pillen } from "@/components/club";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Melding, PaginaKop, Toevoegen, VerwijderKnop } from "@/components/ui";
import { koppelSpeler, verwijderLid, voegLidToe } from "./acties";

const GROEPEN = {
  bestuur: { label: "Bestuur", rol: "beheerder", uitleg: "Beheerders (bestuur) kunnen alles binnen de club." },
  scheidsrechters: { label: "Scheidsrechters", rol: "scheidsrechter", uitleg: "Scheidsrechters zien alle wedstrijden en voeren uitslagen in." },
  aanvoerders: {
    label: "Aanvoerders",
    rol: "aanvoerder",
    uitleg: "Een aanvoerder is een speler met een login en geeft per wedstrijd de spelerslijst door. Een team kan meer aanvoerders hebben (bijvoorbeeld een vervanger bij ziekte of vakantie).",
  },
} as const;
type Groep = keyof typeof GROEPEN;

/**
 * Leden per groep (tabs): bestuur, scheidsrechters, aanvoerders (per team, met speler en e-mail).
 * De platformbeheerder (Klassement) kan overal bij maar staat hier niet: dat is geen lid.
 */
export default async function Leden({ params, searchParams }: PageProps<"/[org]/beheer/leden">) {
  const { org } = await params;
  const zoek = await searchParams;
  const groep: Groep = zoek.groep === "scheidsrechters" || zoek.groep === "aanvoerders" ? zoek.groep : "bestuur";
  const { supabase, organisatie } = await vereisBeheerder(org);
  const [{ data: leden }, { data: seizoenen }] = await Promise.all([
    supabase.from("organisatie_lid").select("id, user_id, rol, speler_id").eq("organisatie_id", organisatie.id),
    supabase.from("seizoen").select("id, naam, status").eq("organisatie_id", organisatie.id).order("naam", { ascending: false }),
  ]);
  const emails = await emailsVan((leden ?? []).map((l) => l.user_id));
  const terug = `/${org}/beheer/leden?groep=${groep}`;
  const av = { org, terug };
  const tabs = (Object.keys(GROEPEN) as Groep[]).map((g) => ({
    label: `${GROEPEN[g].label} (${(leden ?? []).filter((l) => l.rol === GROEPEN[g].rol).length})`,
    href: `/${org}/beheer/leden?groep=${g}`,
    actief: g === groep,
  }));

  const lidRegel = (l: { id: string; user_id: string }, extra?: ReactNode, naam?: string) => (
    <li key={l.id} className="flex flex-col gap-1 py-2">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          {naam && <span className="block font-semibold text-inkt">{naam}</span>}
          <span className={`block break-all ${naam ? "text-sm text-leisteen" : ""}`}>{emails.get(l.user_id) ?? "onbekend"}</span>
        </span>
        <VerwijderKnop actie={verwijderLid} vraag="Deze login intrekken?">
          <ActieVelden {...av} id={l.id} />
        </VerwijderKnop>
      </span>
      {extra}
    </li>
  );

  let inhoud: ReactNode;
  if (groep !== "aanvoerders") {
    const rol = GROEPEN[groep].rol;
    const lijst = (leden ?? []).filter((l) => l.rol === rol).sort((a, b) => (emails.get(a.user_id) ?? "").localeCompare(emails.get(b.user_id) ?? ""));
    inhoud = (
      <Kaart>
        {lijst.length === 0 ? <p className="text-leisteen">Nog niemand.</p> : <ul className="flex flex-col divide-y divide-lijn">{lijst.map((l) => lidRegel(l))}</ul>}
        <Toevoegen label={groep === "bestuur" ? "Bestuurslid toevoegen" : "Scheidsrechter toevoegen"}>
          <form action={voegLidToe} className="flex flex-col gap-3">
            <ActieVelden {...av} rol={rol} />
            <Invoer label="E-mailadres" name="email" type="email" required />
            <Knop className="sm:self-start">Toevoegen</Knop>
          </form>
        </Toevoegen>
      </Kaart>
    );
  } else {
    // Aanvoerders per team, via de selectie van het lopende seizoen (actief, anders het nieuwste).
    const seizoen = (seizoenen ?? []).find((s) => s.status === "actief") ?? seizoenen?.[0] ?? null;
    const { data: selectie } = seizoen
      ? await supabase.from("selectie").select("speler (id, naam), team (id, naam)").eq("seizoen_id", seizoen.id)
      : { data: [] };
    const rijen = (selectie ?? [])
      .map((s) => ({ speler: eerste(s.speler), team: eerste(s.team) }))
      .filter((s): s is { speler: { id: string; naam: string }; team: { id: string; naam: string } } => !!s.speler && !!s.team);
    const teamVan = new Map(rijen.map((r) => [r.speler.id, r.team.id]));
    const teams = [...new Map(rijen.map((r) => [r.team.id, r.team])).values()].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
    const aanvoerders = (leden ?? []).filter((l) => l.rol === "aanvoerder");
    const losse = aanvoerders.filter((l) => !l.speler_id || !teamVan.has(l.speler_id));
    const spelerOpties = (teamId?: string) =>
      rijen
        .filter((r) => !teamId || r.team.id === teamId)
        .sort((a, b) => a.team.naam.localeCompare(b.team.naam, "nl") || a.speler.naam.localeCompare(b.speler.naam, "nl"))
        .map((r) => (
          <option key={r.speler.id} value={r.speler.id}>
            {teamId ? r.speler.naam : `${r.speler.naam} (${r.team.naam})`}
          </option>
        ));
    inhoud = (
      <div className="flex flex-col gap-3">
        {teams.length === 0 && (
          <Kaart>
            <p className="text-leisteen">Er zijn nog geen spelers in een selectie van {seizoen?.naam ?? "een seizoen"}. Voeg eerst spelers toe aan een team.</p>
          </Kaart>
        )}
        {teams.map((t) => {
          const vanTeam = aanvoerders.filter((l) => l.speler_id && teamVan.get(l.speler_id) === t.id);
          const naamVan = new Map(rijen.map((r) => [r.speler.id, r.speler.naam]));
          return (
            <Kaart key={t.id} titel={t.naam}>
              {vanTeam.length === 0 ? (
                <p className="text-sm text-leisteen">Nog geen aanvoerder.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-lijn">
                  {vanTeam.map((l) => lidRegel(l, undefined, naamVan.get(l.speler_id!)))}
                </ul>
              )}
              <Toevoegen label="Aanvoerder toevoegen">
                <form action={voegLidToe} className="flex flex-col gap-3">
                  <ActieVelden {...av} rol="aanvoerder" />
                  <Keuze label="Speler" name="speler_id" required defaultValue="">
                    <option value="">Kies een speler</option>
                    {spelerOpties(t.id)}
                  </Keuze>
                  <Invoer label="E-mailadres (voor het inloggen)" name="email" type="email" required />
                  <Knop className="sm:self-start">Toevoegen</Knop>
                </form>
              </Toevoegen>
            </Kaart>
          );
        })}
        {losse.length > 0 && (
          <Kaart titel="Nog niet gekoppeld">
            <p className="mb-2 text-sm text-amber-900">
              Deze aanvoerders zijn niet gekoppeld aan een speler uit {seizoen?.naam ?? "het seizoen"} en kunnen nu niets doorgeven.
            </p>
            <ul className="flex flex-col divide-y divide-lijn">
              {losse.map((l) =>
                lidRegel(
                  l,
                  <form action={koppelSpeler} className="flex flex-col gap-2 rounded-lg border border-lijn bg-zaal p-3">
                    <ActieVelden {...av} id={l.id} />
                    <Keuze label="Speler" name="speler_id" required defaultValue="">
                      <option value="">Kies een speler</option>
                      {spelerOpties()}
                    </Keuze>
                    <Knop className="sm:self-start">Koppelen</Knop>
                  </form>,
                ),
              )}
            </ul>
          </Kaart>
        )}
      </div>
    );
  }

  return (
    <>
      <PaginaKop titel="Leden" uitleg="Wie mag inloggen en wat mag die persoon? Iemand toevoegen stuurt geen mail; laat diegene inloggen via de inlogpagina." />
      <Melding zoek={zoek} />
      <div className="mb-3">
        <Pillen label="Groepen" items={tabs} />
      </div>
      <p className="mb-3 text-leisteen">{GROEPEN[groep].uitleg}</p>
      {inhoud}
    </>
  );
}

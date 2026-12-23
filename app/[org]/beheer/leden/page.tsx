import { vereisBeheerder } from "@/lib/auth";
import { emailsVan } from "@/lib/gebruikers";
import { eerste } from "@/lib/stand";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Melding, PaginaKop, Toevoegen, VerwijderKnop } from "@/components/ui";
import { koppelSpeler, verwijderLid, voegLidToe } from "./acties";

const ROLLEN = {
  beheerder: "Beheerder (bestuur): kan alles",
  scheidsrechter: "Scheidsrechter: voert uitslagen in",
  aanvoerder: "Aanvoerder: geeft per wedstrijd door welke spelers meedoen",
} as const;

export default async function Leden({ params, searchParams }: PageProps<"/[org]/beheer/leden">) {
  const { org } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const [{ data: leden }, { data: seizoenen }] = await Promise.all([
    supabase.from("organisatie_lid").select("id, user_id, rol, speler_id").eq("organisatie_id", organisatie.id),
    supabase.from("seizoen").select("id, naam, status").eq("organisatie_id", organisatie.id).order("naam", { ascending: false }),
  ]);
  // Spelers van het lopende seizoen (actief, anders het nieuwste), met hun team.
  const seizoen = (seizoenen ?? []).find((s) => s.status === "actief") ?? seizoenen?.[0] ?? null;
  const { data: selectie } = seizoen
    ? await supabase.from("selectie").select("speler (id, naam), team (naam)").eq("seizoen_id", seizoen.id)
    : { data: [] };
  const spelers = (selectie ?? [])
    .map((s) => ({ speler: eerste(s.speler), team: eerste(s.team)?.naam ?? "" }))
    .filter((s): s is { speler: { id: string; naam: string }; team: string } => !!s.speler)
    .sort((a, b) => a.team.localeCompare(b.team, "nl") || a.speler.naam.localeCompare(b.speler.naam, "nl"));
  const spelerNaam = new Map(spelers.map((s) => [s.speler.id, `${s.speler.naam} (${s.team})`]));

  const emails = await emailsVan((leden ?? []).map((l) => l.user_id));
  const gesorteerd = [...(leden ?? [])].sort(
    (a, b) => a.rol.localeCompare(b.rol) || (emails.get(a.user_id) ?? "").localeCompare(emails.get(b.user_id) ?? ""),
  );
  const av = { org, terug: `/${org}/beheer/leden` };
  const spelerKeuze = (naam: string, standaard?: string | null, verplicht = false) => (
    <Keuze
      label="Speler (alleen bij een aanvoerder)"
      name={naam}
      defaultValue={standaard ?? ""}
      required={verplicht}
      disabled={spelers.length === 0}
      hulp={
        spelers.length === 0
          ? "Er zijn nog geen spelers in een selectie. Voeg eerst spelers toe aan een team."
          : `Het team volgt uit de selectie van ${seizoen?.naam ?? "het seizoen"}; een speler zit per seizoen in één team.`
      }
    >
      <option value="">Kies een speler</option>
      {spelers.map((s) => (
        <option key={s.speler.id} value={s.speler.id}>
          {s.speler.naam} ({s.team})
        </option>
      ))}
    </Keuze>
  );

  return (
    <>
      <PaginaKop titel="Leden" uitleg="Wie mag inloggen en wat mag die persoon? Iemand toevoegen stuurt geen mail; laat diegene inloggen via de inlogpagina." />
      <Melding zoek={zoek} />
      <div className="flex flex-col gap-4">
        <Kaart>
          <ul className="flex flex-col divide-y divide-lijn">
            {gesorteerd.map((l) => (
              <li key={l.id} className="flex flex-col gap-1 py-2">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-all">{emails.get(l.user_id) ?? "onbekend"}</span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-lijn/60 px-3 py-1 text-sm">{l.rol}</span>
                    <VerwijderKnop actie={verwijderLid} vraag="Deze rol intrekken?">
                      <ActieVelden {...av} id={l.id} />
                    </VerwijderKnop>
                  </span>
                </span>
                {l.rol === "aanvoerder" && (
                  <span className="text-sm text-leisteen">
                    {l.speler_id ? (
                      <>Speler: {spelerNaam.get(l.speler_id) ?? "zit niet in een selectie van dit seizoen"}</>
                    ) : (
                      <span className="text-amber-900">Nog niet gekoppeld aan een speler: deze aanvoerder kan nog niets doorgeven.</span>
                    )}
                  </span>
                )}
                {l.rol === "aanvoerder" && (
                  <details>
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-kalk-donker">
                      {l.speler_id ? "Andere speler koppelen" : "Speler koppelen"}
                    </summary>
                    <form action={koppelSpeler} className="mt-1 flex flex-col gap-2 rounded-lg border border-lijn bg-zaal p-3">
                      <ActieVelden {...av} id={l.id} />
                      {spelerKeuze("speler_id", l.speler_id, true)}
                      <Knop className="sm:self-start" disabled={spelers.length === 0}>
                        Opslaan
                      </Knop>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <Toevoegen label="Iemand toevoegen">
            <form action={voegLidToe} className="flex flex-col gap-3">
              <ActieVelden {...av} />
              <Invoer label="E-mailadres" name="email" type="email" required />
              <Keuze label="Rol" name="rol" defaultValue="scheidsrechter">
                {Object.entries(ROLLEN).map(([waarde, label]) => (
                  <option key={waarde} value={waarde}>
                    {label}
                  </option>
                ))}
              </Keuze>
              {spelerKeuze("speler_id")}
              <Knop className="sm:self-start">Toevoegen</Knop>
            </form>
          </Toevoegen>
        </Kaart>
      </div>
    </>
  );
}

import { vereisBeheerder } from "@/lib/auth";
import { ActieVelden, Bewerkbaar, Invoer, Kaart, Knop, Melding, PaginaKop, Tekstvak, Toevoegen, VerwijderKnop, Vinkje } from "@/components/ui";
import { aantal } from "@/lib/tekst";
import { maakTeams, verwijderTeam, wijzigTeam } from "./acties";

export default async function Teams({ params, searchParams }: PageProps<"/[org]/beheer/teams">) {
  const { org } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const { data: teams } = await supabase
    .from("team")
    .select("id, naam, foto_toestemming")
    .eq("organisatie_id", organisatie.id)
    .order("naam");
  const av = { org, terug: `/${org}/beheer/teams` };

  return (
    <>
      <PaginaKop
        titel="Teams"
        uitleg="Een team blijft over de seizoenen heen hetzelfde, ook als de naam verandert. In welke klasse een team speelt, stel je per seizoen in."
      />
      <Melding zoek={zoek} />
      <div className="flex flex-col gap-4">
        <Kaart titel={aantal(teams?.length ?? 0, "team", "teams")}>
          <Toevoegen label="Teams toevoegen" open={(teams ?? []).length === 0}>
            <form action={maakTeams} className="flex flex-col gap-3">
              <ActieVelden {...av} />
              <Tekstvak label="Teamnamen" name="namen" required hulp="Eén team per regel. Je kunt ook een lijst plakken." />
              <Knop className="sm:self-start">Toevoegen</Knop>
            </form>
          </Toevoegen>
          <ul className="flex flex-col divide-y divide-zinc-100">
            {(teams ?? []).map((t) => (
              <li key={t.id}>
                <Bewerkbaar naam={t.naam}>
                  <form action={wijzigTeam} className="flex flex-col gap-2">
                    <ActieVelden {...av} id={t.id} />
                    <Invoer label="Naam" name="naam" defaultValue={t.naam} required />
                    <Vinkje
                      label="Toestemming voor de teamfoto"
                      name="foto_toestemming"
                      defaultChecked={t.foto_toestemming}
                      hulp="Zonder toestemming tonen we de teamfoto niet."
                    />
                    <Knop soort="secundair" className="sm:self-start">
                      Opslaan
                    </Knop>
                  </form>
                  <VerwijderKnop actie={verwijderTeam} vraag={`${t.naam} verwijderen?`}>
                    <ActieVelden {...av} id={t.id} />
                  </VerwijderKnop>
                </Bewerkbaar>
              </li>
            ))}
          </ul>
        </Kaart>
      </div>
    </>
  );
}

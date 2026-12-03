import { vereisBeheerder } from "@/lib/auth";
import { ActieVelden, Bewerkbaar, Invoer, Kaart, Knop, Melding, PaginaKop, Toevoegen, VerwijderKnop } from "@/components/ui";
import { maakLocatie, maakVeld, verwijderLocatie, verwijderVeld, wijzigLocatie, wijzigVeld } from "./acties";

export default async function Locaties({ params, searchParams }: PageProps<"/[org]/beheer/locaties">) {
  const { org } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const { data: locaties } = await supabase
    .from("locatie")
    .select("id, naam, plaats, veld (id, naam, volgorde)")
    .eq("organisatie_id", organisatie.id)
    .order("naam");
  const terug = `/${org}/beheer/locaties`;
  const av = { org, terug };

  return (
    <>
      <PaginaKop titel="Locaties en velden" uitleg="Waar wordt er gespeeld? Een sporthal is een locatie; elke zaal of elk veld daarin is een veld." />
      <Melding zoek={zoek} />
      <div className="flex flex-col gap-4">
        <Toevoegen label="Locatie toevoegen" open={(locaties ?? []).length === 0}>
          <form action={maakLocatie} className="flex flex-col gap-3">
            <ActieVelden {...av} />
            <Invoer label="Naam" name="naam" placeholder="Sporthal De Eendracht" required />
            <Invoer label="Plaats" name="plaats" placeholder="Gemert" />
            <Knop className="sm:self-start">Toevoegen</Knop>
          </form>
        </Toevoegen>
        {(locaties ?? []).map((l) => {
          const velden = [...l.veld].sort((a, b) => a.volgorde - b.volgorde || a.naam.localeCompare(b.naam));
          return (
            <Kaart key={l.id} titel={`${l.naam}${l.plaats ? ` · ${l.plaats}` : ""}`}>
              <Toevoegen label="Veld toevoegen" open={velden.length === 0}>
                <form action={maakVeld} className="flex flex-col gap-3">
                  <ActieVelden {...av} locatie_id={l.id} volgorde={String(velden.length + 1)} />
                  <Invoer label="Naam" name="naam" placeholder={`Veld ${velden.length + 1}`} required />
                  <Knop className="sm:self-start">Toevoegen</Knop>
                </form>
              </Toevoegen>
              <ul className="mb-2 flex flex-col divide-y divide-zinc-100">
                {velden.map((v) => (
                  <li key={v.id}>
                    <Bewerkbaar naam={v.naam}>
                      <form action={wijzigVeld} className="flex flex-col gap-2">
                        <ActieVelden {...av} id={v.id} />
                        <Invoer label="Naam" name="naam" defaultValue={v.naam} required />
                        <Knop soort="secundair" className="sm:self-start">
                          Opslaan
                        </Knop>
                      </form>
                      <VerwijderKnop actie={verwijderVeld} vraag={`${v.naam} verwijderen? Wedstrijden op dit veld houden hun datum, maar krijgen geen veld meer.`}>
                        <ActieVelden {...av} id={v.id} />
                      </VerwijderKnop>
                    </Bewerkbaar>
                  </li>
                ))}
              </ul>
              <div className="border-t border-zinc-100 pt-1">
                <Bewerkbaar naam={<span className="text-sm font-normal text-zinc-600">Locatie zelf</span>}>
                  <form action={wijzigLocatie} className="flex flex-col gap-3">
                    <ActieVelden {...av} id={l.id} />
                    <Invoer label="Naam" name="naam" defaultValue={l.naam} required />
                    <Invoer label="Plaats" name="plaats" defaultValue={l.plaats ?? ""} />
                    <Knop soort="secundair" className="sm:self-start">
                      Opslaan
                    </Knop>
                  </form>
                  <VerwijderKnop actie={verwijderLocatie} vraag={`${l.naam} en alle velden verwijderen?`}>
                    <ActieVelden {...av} id={l.id} />
                  </VerwijderKnop>
                </Bewerkbaar>
              </div>
            </Kaart>
          );
        })}
      </div>
    </>
  );
}

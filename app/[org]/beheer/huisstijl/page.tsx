import Link from "next/link";
import { vereisBeheerder } from "@/lib/auth";
import { clubThema, KLASSEMENT, normaliseer } from "@/lib/clubkleur";
import { ClubKleuren, ClubKop, LivePil } from "@/components/club";
import { ActieVelden, BESTAND, Invoer, Kaart, Knop, Melding, PaginaKop, Vinkje } from "@/components/ui";
import { wijzigHuisstijl } from "./acties";

/**
 * Naam, logo en clubkleuren. De tekstkleur op de clubkleur wordt berekend (wit of inkt); een te
 * lichte hoofdkleur valt voor kop en knoppen terug op de tweede kleur of nachtblauw.
 */
export default async function Huisstijl({ params, searchParams }: PageProps<"/[org]/beheer/huisstijl">) {
  const { org } = await params;
  const zoek = await searchParams;
  const { organisatie } = await vereisBeheerder(org);
  const primair = normaliseer(organisatie.kleur_primair) ?? KLASSEMENT.nacht;
  const secundair = normaliseer(organisatie.kleur_secundair);
  const thema = clubThema(primair, secundair);

  const kleurVeld = (veld: string, label: string, waarde: string, hulp: string) => (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-inkt">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" name={veld} defaultValue={waarde} aria-label={`${label} kiezen`} className="h-11 w-16 shrink-0 cursor-pointer rounded-knop border border-leisteen/40 bg-white p-1" />
        <input
          type="text"
          name={`${veld}_code`}
          placeholder={waarde}
          aria-label={`${label} als kleurcode`}
          pattern="#?[0-9a-fA-F]{6}"
          className="min-h-11 w-full min-w-0 rounded-knop border border-leisteen/40 bg-white px-3 font-mono text-base uppercase text-inkt placeholder:text-leisteen/60"
        />
      </div>
      <span className="text-sm text-leisteen">{hulp}</span>
    </div>
  );

  return (
    <>
      <PaginaKop titel="Huisstijl" uitleg="Naam, logo en kleuren van je club, zoals bezoekers ze in de publieke app zien." />
      <Melding zoek={zoek} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Kaart>
          <form action={wijzigHuisstijl} className="flex flex-col gap-5">
            <ActieVelden org={org} terug={`/${org}/beheer/huisstijl`} />
            <Invoer label="Naam" name="naam" defaultValue={organisatie.naam} required />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-inkt">Logo</span>
              {organisatie.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element -- logo uit Supabase Storage
                <img src={organisatie.logo_url} alt="Huidig logo" className="size-24 rounded-xl border border-lijn bg-white object-contain p-1" />
              )}
              <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className={`${BESTAND} w-full max-w-full`} />
              <span className="text-sm text-leisteen">PNG, JPG of WebP, maximaal 1 MB. Bij voorkeur vierkant, met een witte of doorzichtige achtergrond.</span>
              <Vinkje name="logo_weg" label="Logo verwijderen" disabled={!organisatie.logo_url} />
            </div>
            {kleurVeld("kleur_primair", "Clubkleur", primair, "Kop, knoppen en de actieve tab. Kies met de kiezer of typ de kleurcode, bijvoorbeeld #C8102E.")}
            <div className="flex flex-col gap-2 rounded-xl border border-lijn p-3">
              <Vinkje
                name="tweede_kleur"
                label="Tweede kleur gebruiken"
                defaultChecked={!!secundair}
                hulp="Nodig als je clubkleur heel licht is (zoals wit of lichtgeel): dan krijgen de kop en knoppen deze kleur."
              />
              {kleurVeld("kleur_secundair", "Tweede kleur", secundair ?? KLASSEMENT.nacht, "Wordt alleen gebruikt als het vinkje aan staat.")}
            </div>
            <p className="text-sm text-leisteen">
              De tekst op je clubkleur kiezen we automatisch (wit of donker), zodat alles goed leesbaar blijft.
            </p>
            <Knop className="sm:self-start">Opslaan</Knop>
          </form>
        </Kaart>

        <Kaart titel="Zo ziet het eruit">
          {thema.teLicht && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Je clubkleur is erg licht. De kop en knoppen krijgen daarom {secundair && thema.kleur === secundair ? "je tweede kleur" : "nachtblauw"}.{" "}
              {thema.tint === primair
                ? "Je clubkleur zie je terug als achtergrond van je eigen team in de stand."
                : "Je eigen team in de stand krijgt een lichte tint van die kleur."}
            </p>
          )}
          <ClubKleuren thema={thema} className="overflow-hidden rounded-xl border border-lijn bg-zaal">
            <ClubKop
              naam={organisatie.naam}
              logo={organisatie.logo_url}
              ondertitel="Seizoen"
              tabs={[
                { label: "Programma", href: `/${org}`, actief: true },
                { label: "Stand", href: `/${org}?tab=stand`, actief: false },
              ]}
            />
            <div className="flex flex-col gap-2 p-3 text-sm">
              <div className="flex items-center gap-2 rounded-lg bg-white px-2 py-2">
                <span className="w-6 text-leisteen tabular-nums">1</span>
                <span className="flex-1">Ander team</span>
                <span className="font-kop font-bold tabular-nums">12</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border-l-[3px] border-club-streep bg-club-tint px-2 py-2">
                <span className="w-6 text-leisteen tabular-nums">2</span>
                <span className="flex-1 font-semibold">Jouw team</span>
                <span className="font-kop font-bold tabular-nums">10</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <LivePil />
                <span className="inline-flex min-h-11 items-center rounded-knop bg-club px-4 font-semibold text-club-tekst">Knop</span>
              </div>
            </div>
          </ClubKleuren>
          <Link href={`/${org}`} className="mt-3 inline-flex min-h-11 items-center text-kalk-donker underline">
            Bekijk de publieke site
          </Link>
        </Kaart>
      </div>
    </>
  );
}

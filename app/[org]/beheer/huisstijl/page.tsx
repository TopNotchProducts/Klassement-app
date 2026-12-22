import Link from "next/link";
import { vereisBeheerder } from "@/lib/auth";
import { KLASSEMENT, normaliseer } from "@/lib/clubkleur";
import { ClubKop, FAVORIET, KNOP, LivePil } from "@/components/club";
import { ActieVelden, BESTAND, Invoer, Kaart, Knop, Melding, PaginaKop, SchakelaarVeld, Vinkje } from "@/components/ui";
import { wijzigHuisstijl } from "./acties";

/**
 * Naam, logo en een optionele clubkleur. De app staat in de Klassement-huisstijl (docs/huisstijl.md,
 * model 2): de club is herkenbaar aan logo en naam in de kop. De clubkleur wordt in v1 alleen
 * vastgelegd, niet getoond.
 */
export default async function Huisstijl({ params, searchParams }: PageProps<"/[org]/beheer/huisstijl">) {
  const { org } = await params;
  const zoek = await searchParams;
  const { organisatie } = await vereisBeheerder(org);
  const kleur = normaliseer(organisatie.kleur_primair);

  return (
    <>
      <PaginaKop titel="Huisstijl" uitleg="Naam en logo van je club, zoals bezoekers ze bovenaan de publieke app zien." />
      <Melding zoek={zoek} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Kaart>
          <form action={wijzigHuisstijl} className="flex flex-col gap-5">
            <ActieVelden org={org} terug={`/${org}/beheer/huisstijl`} />
            <Invoer label="Naam" name="naam" defaultValue={organisatie.naam} required hulp="Lange namen lopen in de kop door over maximaal twee regels." />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-inkt">Logo</span>
              {organisatie.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element -- logo uit Supabase Storage
                <img src={organisatie.logo_url} alt="Huidig logo" className="size-24 rounded-xl border border-lijn bg-white object-contain p-1" />
              )}
              <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className={`${BESTAND} w-full max-w-full`} />
              <span className="text-sm text-leisteen">
                PNG, JPG of WebP, maximaal 1 MB. Bij voorkeur vierkant, met een witte of doorzichtige achtergrond. Zonder logo tonen we de
                beginletters van je clubnaam.
              </span>
              <Vinkje name="logo_weg" label="Logo verwijderen" disabled={!organisatie.logo_url} />
            </div>
            <div className="flex flex-col gap-2 rounded-xl border border-lijn p-3">
              <SchakelaarVeld
                name="met_kleur"
                label="Clubkleur vastleggen"
                defaultChecked={!!kleur}
                hulp="Optioneel. De app gebruikt de Klassement-kleuren; je clubkleur bewaren we voor later."
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  name="kleur"
                  defaultValue={kleur ?? KLASSEMENT.nacht}
                  aria-label="Clubkleur kiezen"
                  className="h-11 w-16 shrink-0 cursor-pointer rounded-knop border border-leisteen/40 bg-white p-1"
                />
                <input
                  type="text"
                  name="kleur_code"
                  placeholder={kleur ?? "#C8102E"}
                  aria-label="Clubkleur als kleurcode"
                  pattern="#?[0-9a-fA-F]{6}"
                  className="min-h-11 w-full min-w-0 rounded-knop border border-leisteen/40 bg-white px-3 font-mono text-base uppercase text-inkt placeholder:text-leisteen/60"
                />
              </div>
              <span className="text-sm text-leisteen">Kies met de kiezer of typ de kleurcode. Een getypte code gaat voor.</span>
            </div>
            <Knop className="sm:self-start">Opslaan</Knop>
          </form>
        </Kaart>

        <Kaart titel="Zo ziet het eruit">
          <div className="overflow-hidden rounded-xl border border-lijn bg-zaal">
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
              <div className={`flex items-center gap-2 rounded-lg px-2 py-2 text-nacht ${FAVORIET}`}>
                <span className="w-6 tabular-nums">2</span>
                <span className="flex-1 font-semibold">Favoriet team</span>
                <span className="font-kop font-bold tabular-nums">10</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <LivePil />
                <span className={KNOP}>Knop</span>
              </div>
            </div>
          </div>
          <Link href={`/${org}`} className="mt-3 inline-flex min-h-11 items-center text-kalk-donker underline">
            Bekijk de publieke site
          </Link>
        </Kaart>
      </div>
    </>
  );
}

import { cookies } from "next/headers";
import { bezoekCookie, favorietCookie, moetVragen, vraagCookie } from "@/lib/bezoek";
import { laadClub } from "@/lib/publiek";
import { ClubKop } from "@/components/club";
import { FavorietVraag, PubliekNav } from "@/components/publiek-client";
import { weigerVraag, zetFavoriet } from "./acties";

/**
 * De publieke app van een club: nachtblauwe kop met het Klassement-logo, clublogo en naam, en
 * tabs naar alle publieke pagina's. Bij het 3e bezoek (per dag) één keer de vraag naar het
 * favoriete team.
 */
export default async function PubliekLayout({ children, params }: LayoutProps<"/[org]">) {
  const { org } = await params;
  const club = await laadClub(org);
  const basis = `/${org}`;
  const competitie = club.onderdelen.some((o) => o.vorm === "competitie");
  const tabs = [
    { label: "Overzicht", href: basis },
    { label: "Programma", href: `${basis}/programma` },
    { label: "Uitslagen", href: `${basis}/uitslagen` },
    ...(competitie ? [{ label: "Stand", href: `${basis}/stand` }] : []),
    { label: "Topscorers", href: `${basis}/topscorers` },
    ...club.onderdelen.filter((o) => o.vorm === "toernooi").map((o) => ({ label: o.naam, href: `${basis}/toernooi/${o.id}` })),
    { label: "Teams", href: `${basis}/teams` },
    { label: "Nieuws", href: `${basis}/nieuws` },
    { label: "Historie", href: `${basis}/historie` },
  ];

  const jar = await cookies();
  const vragen = moetVragen({
    bezoek: jar.get(bezoekCookie(org))?.value,
    favoriet: jar.get(favorietCookie(org))?.value,
    gevraagd: jar.get(vraagCookie(org))?.value,
  });

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <ClubKop naam={club.organisatie.naam} logo={club.organisatie.logo_url} ondertitel={club.seizoen?.naam} href={basis} nav={<PubliekNav tabs={tabs} />} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-5">{children}</main>
      {vragen && club.teams.length > 0 && (
        <FavorietVraag
          teams={club.teams.map((t) => ({ id: t.id, naam: t.naam }))}
          cookieNaam={vraagCookie(org)}
          kies={zetFavoriet.bind(null, org)}
          weiger={weigerVraag.bind(null, org)}
        />
      )}
    </div>
  );
}

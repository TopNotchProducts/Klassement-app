import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { favoriet, faseIds, labels, laadClub, vandaag, wedstrijden } from "@/lib/publiek";
import { laadStand } from "@/lib/stand";
import { Paneel, WedstrijdRij } from "@/components/publiek";
import type { PubliekeWedstrijd } from "@/lib/publiek";
import { wisFavoriet, zetFavoriet } from "../../acties";

export async function generateMetadata({ params }: PageProps<"/[org]/teams/[team]">): Promise<Metadata> {
  const { org, team } = await params;
  return { title: (await laadClub(org)).teams.find((t) => t.id === team)?.naam ?? "Team" };
}

/** Teampagina: naam, logo, klasse en positie, programma en uitslagen, selectie, en de knop "Favoriet team". */
export default async function TeamPagina({ params }: PageProps<"/[org]/teams/[team]">) {
  const { org, team: id } = await params;
  const club = await laadClub(org);
  const team = club.teams.find((t) => t.id === id);
  if (!team) notFound();
  const basis = `/${org}`;
  const isFavoriet = (await favoriet(club)) === id;
  const teams = new Map(club.teams.map((t) => [t.id, t]));
  const label = labels(club);

  // Klasse en positie in de competitie.
  const compFasen = club.onderdelen.filter((o) => o.vorm === "competitie").flatMap((o) => o.fasen.filter((f) => f.type === "poule"));
  let klasse: { naam: string; positie: number; van: number; punten: number } | null = null;
  for (const f of compFasen) {
    const groep = (await laadStand(club.supabase, f.id))?.groepen.find((g) => g.regels.some((r) => r.teamId === id));
    const regel = groep?.regels.find((r) => r.teamId === id);
    if (groep && regel) klasse = { naam: groep.naam, positie: regel.positie, van: groep.regels.length, punten: regel.punten };
  }

  const lijst = await wedstrijden(club, faseIds(club), { team: id });
  const nu = vandaag();
  const komend = lijst.filter((w) => (w.datum === null || w.datum >= nu) && !["bevestigd", "gestaakt"].includes(w.status));
  const gespeeld = lijst.filter((w) => !komend.includes(w));

  const { data: selectie } = club.seizoen
    ? await club.supabase.from("selectie").select("speler (id, naam, rugnummer, verborgen)").eq("seizoen_id", club.seizoen.id).eq("team_id", id)
    : { data: [] };
  const spelers = (selectie ?? [])
    .map((s) => (Array.isArray(s.speler) ? s.speler[0] : s.speler))
    .filter((s): s is NonNullable<typeof s> => !!s && !s.verborgen)
    .sort((a, b) => (a.rugnummer ?? 999) - (b.rugnummer ?? 999) || a.naam.localeCompare(b.naam, "nl"));

  return (
    <>
      {team.foto && (
        // eslint-disable-next-line @next/next/no-img-element -- teamfoto uit Supabase Storage (alleen met toestemming)
        <img src={team.foto} alt={`Teamfoto ${team.naam}`} className="aspect-[3/2] w-full rounded-2xl border border-lijn object-cover" />
      )}
      <section>
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight break-words text-nacht">{team.naam}</h1>
          {klasse && (
            <p className="text-leisteen">
              {klasse.naam} · <span className="font-semibold text-nacht">{klasse.positie}e</span> van {klasse.van} · {klasse.punten} punten
            </p>
          )}
        </div>
      </section>
      <form action={(isFavoriet ? wisFavoriet : zetFavoriet).bind(null, org)} className="flex flex-col gap-1">
        <input type="hidden" name="team" value={id} />
        <input type="hidden" name="terug" value={`${basis}/teams/${id}`} />
        <button
          type="submit"
          aria-pressed={isFavoriet}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-knop px-4 font-semibold sm:self-start ${
            isFavoriet ? "border-[1.5px] border-nacht text-nacht hover:bg-zaal" : "bg-nacht text-white hover:bg-nacht-2"
          }`}
        >
          <span aria-hidden>{isFavoriet ? "★" : "☆"}</span>
          {isFavoriet ? "Favoriet team (tik om weg te halen)" : "Favoriet team"}
        </button>
        <span className="text-sm text-leisteen">
          {isFavoriet ? "Dit team is gemarkeerd in de stand." : "Markeert dit team in de stand. Bewaard op dit apparaat, zonder account."}
        </span>
      </form>

      {[
        { titel: "Programma", lijst: komend, leeg: "Geen wedstrijden meer gepland." },
        { titel: "Uitslagen", lijst: [...gespeeld].reverse(), leeg: "Nog geen uitslagen." },
      ].map((deel) => (
        <Paneel key={deel.titel} titel={deel.titel}>
          {deel.lijst.length === 0 ? (
            <p className="text-leisteen">{deel.leeg}</p>
          ) : (
            <ul className="divide-y divide-lijn">
              {deel.lijst.map((w) => (
                <WedstrijdRij key={w.id} w={w} teams={teams} onder={[kortDatum(w), label(w), w.veld].filter(Boolean).join(" · ")} basis={basis} />
              ))}
            </ul>
          )}
        </Paneel>
      ))}

      <Paneel titel="Selectie">
        {spelers.length === 0 ? (
          <p className="text-leisteen">Nog geen spelers bekend.</p>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2">
            {spelers.map((s) => (
              <li key={s.id} className="flex min-h-11 items-center gap-3 border-b border-lijn py-1.5">
                <span className="w-7 text-right text-sm text-leisteen tabular-nums">{s.rugnummer ?? ""}</span>
                <span>{s.naam}</span>
              </li>
            ))}
          </ul>
        )}
      </Paneel>
    </>
  );
}

const kortDatum = (w: PubliekeWedstrijd) =>
  w.datum ? new Date(`${w.datum}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }) : "Nog geen datum";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { datumKop } from "@/lib/fase";
import { selectieVan, vereisAanvoerder } from "@/lib/aanvoerder";
import { slaSpelerslijstOp } from "@/lib/aanvoerder-acties";
import { eerste } from "@/lib/stand";
import { Melding, SchakelaarVeld } from "@/components/ui";

export const metadata: Metadata = { title: "Spelerslijst" };

/** Spelerslijst van één wedstrijd: per speler uit de selectie een schakelaar "doet mee". */
export default async function Spelerslijst({ params, searchParams }: PageProps<"/[org]/aanvoerder/[wedstrijd]">) {
  const { org, wedstrijd: id } = await params;
  const zoek = await searchParams;
  const a = await vereisAanvoerder(org);
  if (!a?.team || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const team = a.team;
  const { data: w } = await a.db
    .from("wedstrijd")
    .select("id, datum, starttijd, status, thuis_team_id, uit_team_id, veld (naam)")
    .eq("id", id)
    .eq("organisatie_id", a.organisatie.id)
    .maybeSingle();
  if (!w || (w.thuis_team_id !== team.id && w.uit_team_id !== team.id)) notFound();
  const tegenId = w.thuis_team_id === team.id ? w.uit_team_id : w.thuis_team_id;
  const [spelers, { data: lijst }, { data: tegen }] = await Promise.all([
    selectieVan(a),
    a.db.from("spelerslijst").select("speler_id").eq("wedstrijd_id", w.id).eq("team_id", team.id),
    tegenId ? a.db.from("team").select("naam").eq("id", tegenId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const op = new Set((lijst ?? []).map((r) => r.speler_id));
  const vast = !["gepland", "bezig"].includes(w.status);

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/${org}/aanvoerder`} className="inline-flex min-h-11 items-center self-start pr-3 font-medium text-leisteen">
        ← Wedstrijden
      </Link>
      <div>
        <p className="text-sm text-leisteen">{[w.datum ? datumKop(w.datum) : null, w.starttijd?.slice(0, 5), eerste(w.veld)?.naam].filter(Boolean).join(" · ")}</p>
        <h1 className="text-2xl leading-tight text-nacht">
          {w.thuis_team_id === team.id ? "Thuis" : "Uit"} tegen {tegen?.naam ?? "nog onbekend"}
        </h1>
      </div>
      <Melding zoek={zoek} />
      {spelers.length === 0 ? (
        <p className="rounded-xl border border-lijn bg-white p-4 text-leisteen">Je team heeft nog geen spelers in de selectie. Vraag het bestuur om ze toe te voegen.</p>
      ) : (
        <form action={slaSpelerslijstOp.bind(null, org, w.id)} className="flex flex-col gap-4">
          <fieldset className="rounded-2xl border border-lijn bg-white px-4 py-2" disabled={vast}>
            <legend className="sr-only">Wie doet er mee?</legend>
            <ul className="divide-y divide-lijn">
              {spelers.map((s) => (
                <li key={s.id}>
                  <SchakelaarVeld name="speler" value={s.id} defaultChecked={op.has(s.id)} label={`${s.rugnummer != null ? `${s.rugnummer}. ` : ""}${s.naam}`} />
                </li>
              ))}
            </ul>
          </fieldset>
          <button type="submit" disabled={vast} className="min-h-14 rounded-2xl bg-nacht text-lg font-bold text-white active:bg-nacht-2 disabled:bg-lijn disabled:text-leisteen">
            Spelerslijst opslaan
          </button>
          <p className="text-center text-sm text-leisteen">
            {vast ? "Deze wedstrijd is gespeeld of gaat niet door: de lijst ligt vast." : "Je kunt de lijst tot de wedstrijd is bevestigd nog aanpassen. Alleen het bestuur en de scheidsrechter zien hem."}
          </p>
        </form>
      )}
    </div>
  );
}

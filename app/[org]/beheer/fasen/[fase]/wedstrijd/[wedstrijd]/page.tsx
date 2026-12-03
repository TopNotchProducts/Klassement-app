import Link from "next/link";
import { notFound } from "next/navigation";
import { datumTekst } from "@/lib/fase";
import { eerste } from "@/lib/stand";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Melding, PaginaKop, VerwijderKnop } from "@/components/ui";
import { verwijderWedstrijd, wijzigWedstrijd } from "../../../acties";
import { laadFase, laadVelden } from "../../kop";
import { knockoutNamen, StatusLabel, WEDSTRIJD_VELDEN, type Wedstrijd } from "../../wedstrijden";

/** Eén wedstrijd aanpassen: teams (knockout en losse wedstrijden), datum, tijd en veld. */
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

  const basis = `/${org}/beheer/fasen/${faseId}`;
  const av = { org, terug: `${basis}/wedstrijd/${wedstrijdId}`, naar: basis };
  const gespeeld = !["concept", "gepland", "uitgesteld"].includes(w.status);
  const teamsKiezen = !gespeeld && fase.type !== "poule";
  const u = eerste(w.wedstrijd_uitslag);

  return (
    <>
      <Link href={basis} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {faseNaam}
      </Link>
      <PaginaKop
        titel={titel}
        uitleg={
          <>
            <StatusLabel status={w.status} />{" "}
            {w.datum ? <span className="capitalize">{datumTekst(w.datum)}</span> : "Nog geen datum"}
            {u && gespeeld && ` · uitslag ${u.score_thuis}–${u.score_uit}`}
          </>
        }
      />
      <Melding zoek={zoek} />
      <Kaart>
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
            <Link href={basis} className="inline-flex min-h-11 items-center px-3 text-zinc-600 underline">
              Annuleren
            </Link>
          </div>
        </form>
        {["concept", "gepland"].includes(w.status) && !w.bracket_id && (
          <div className="mt-4 border-t border-zinc-100 pt-3">
            <VerwijderKnop actie={verwijderWedstrijd} vraag="Deze wedstrijd verwijderen?">
              <ActieVelden {...av} id={w.id} />
            </VerwijderKnop>
          </div>
        )}
      </Kaart>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { vereisBeheerder } from "@/lib/auth";
import { datumTekst } from "@/lib/fase";
import { STATUS_TEKST, WEEKDAGEN } from "@/lib/seizoen";
import { aantal } from "@/lib/tekst";
import { ActieVelden, Invoer, Kaart, Keuze, Knop, Leeg, Melding, PaginaKop, Toevoegen, VerwijderKnop } from "@/components/ui";
import { maakOnderdeel, maakSpeelmoment, verwijderOnderdeel, verwijderSpeelmoment, wijzigSeizoen } from "../acties";

export default async function SeizoenPagina({ params, searchParams }: PageProps<"/[org]/beheer/seizoenen/[seizoen]">) {
  const { org, seizoen: seizoenId } = await params;
  const zoek = await searchParams;
  const { supabase, organisatie } = await vereisBeheerder(org);
  const [{ data: seizoen }, { data: locaties }] = await Promise.all([
    supabase
      .from("seizoen")
      .select(
        "id, naam, status, startdatum, einddatum, onderdeel (id, naam, vorm, volgorde, fase (id, volgorde, type, poule (id, naam, volgorde, inschrijving (id)))), speelmoment (id, weekdag, datum, starttijden, velden)",
      )
      .eq("id", seizoenId)
      .eq("organisatie_id", organisatie.id)
      .maybeSingle(),
    supabase.from("locatie").select("naam, veld (id, naam, volgorde)").eq("organisatie_id", organisatie.id).order("naam"),
  ]);
  if (!seizoen) notFound();

  const terug = `/${org}/beheer/seizoenen/${seizoenId}`;
  const av = { org, terug };
  const onderdelen = [...seizoen.onderdeel].sort((a, b) => a.volgorde - b.volgorde);
  const velden = (locaties ?? []).flatMap((l) =>
    [...l.veld].sort((a, b) => a.volgorde - b.volgorde).map((v) => ({ id: v.id, naam: `${l.naam} · ${v.naam}` })),
  );
  const veldNaam = new Map(velden.map((v) => [v.id, v.naam]));
  const speelmomenten = [...seizoen.speelmoment].sort(
    (a, b) => (a.weekdag ?? 9) - (b.weekdag ?? 9) || (a.datum ?? "").localeCompare(b.datum ?? ""),
  );

  return (
    <>
      <Link href={`/${org}/beheer/seizoenen`} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← Seizoenen
      </Link>
      <PaginaKop titel={seizoen.naam} uitleg={STATUS_TEKST[seizoen.status]} />
      <Melding zoek={zoek} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Kaart titel="Competitie en toernooien">
          <ul className="flex flex-col divide-y divide-zinc-100">
            {onderdelen.map((o) => {
              const fasen = [...o.fase].sort((a, b) => a.volgorde - b.volgorde);
              const eersteFase = fasen[0];
              const teams = eersteFase?.poule.reduce((n, p) => n + p.inschrijving.length, 0) ?? 0;
              const klassen = eersteFase?.type === "poule" ? eersteFase.poule.length : 0;
              const details = !eersteFase
                ? "opzet kiezen"
                : [
                    klassen > 1 && aantal(klassen, o.vorm === "competitie" ? "klasse" : "poule", o.vorm === "competitie" ? "klassen" : "poules"),
                    eersteFase.type === "knockout" ? "knockout" : aantal(teams, "team", "teams"),
                    fasen.length > 1 && `${fasen.length} fasen`,
                  ]
                    .filter(Boolean)
                    .join(" · ");
              // Eén fase: direct naar programma en stand; anders naar het overzicht van de fasen.
              const href = fasen.length === 1 ? `/${org}/beheer/fasen/${fasen[0].id}` : `/${org}/beheer/onderdelen/${o.id}`;
              return (
                <li key={o.id} className="flex items-center justify-between gap-2 py-1">
                  <Link href={href} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center underline-offset-2 hover:underline">
                    <span className="font-medium">{o.naam}</span>
                    <span className="text-sm text-zinc-500">{details} →</span>
                  </Link>
                  {fasen.length === 0 && (
                    <VerwijderKnop actie={verwijderOnderdeel} vraag={`${o.naam} verwijderen?`}>
                      <ActieVelden {...av} id={o.id} />
                    </VerwijderKnop>
                  )}
                </li>
              );
            })}
          </ul>
          <Toevoegen label="Competitie of toernooi toevoegen" open={onderdelen.length === 0}>
            <form action={maakOnderdeel} className="flex flex-col gap-3">
              <ActieVelden {...av} seizoen_id={seizoen.id} volgorde={String(onderdelen.length)} />
              <Invoer label="Naam" name="naam" placeholder="Beker" required hulp="Bijvoorbeeld Competitie, Beker of Supercup. Daarna kies je hoe het gespeeld wordt." />
              <Knop className="sm:self-start">Toevoegen</Knop>
            </form>
          </Toevoegen>
        </Kaart>

        <Kaart titel="Speelmomenten">
          <p className="mb-3 text-sm text-zinc-600">Wanneer en waar wordt er gespeeld? Het programma wordt hier later op ingedeeld.</p>
          {velden.length === 0 && (
            <Leeg>
              Voeg eerst een <Link className="underline" href={`/${org}/beheer/locaties`}>locatie met velden</Link> toe.
            </Leeg>
          )}
          <ul className="flex flex-col divide-y divide-zinc-100">
            {speelmomenten.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">
                    {m.weekdag ? `Elke ${WEEKDAGEN[m.weekdag]}` : m.datum ? datumTekst(m.datum) : ""}
                  </p>
                  <p className="text-sm text-zinc-600">
                    {m.starttijden.map((t) => t.slice(0, 5)).join(", ")} ·{" "}
                    {m.velden.map((v) => veldNaam.get(v) ?? "?").join(", ")}
                  </p>
                </div>
                <VerwijderKnop actie={verwijderSpeelmoment} vraag="Dit speelmoment verwijderen?">
                  <ActieVelden {...av} id={m.id} />
                </VerwijderKnop>
              </li>
            ))}
          </ul>
          {velden.length > 0 && (
            <Toevoegen label="Speelmoment toevoegen" open={speelmomenten.length === 0}>
              <form action={maakSpeelmoment} className="flex flex-col gap-3">
                <ActieVelden {...av} seizoen_id={seizoen.id} />
                <Keuze label="Soort" name="soort" defaultValue="wekelijks">
                  <option value="wekelijks">Elke week op dezelfde dag</option>
                  <option value="datum">Eén datum</option>
                </Keuze>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Keuze label="Weekdag (bij elke week)" name="weekdag" defaultValue="5">
                    {WEEKDAGEN.slice(1).map((d, i) => (
                      <option key={d} value={i + 1}>
                        {d}
                      </option>
                    ))}
                  </Keuze>
                  <Invoer label="Datum (bij één datum)" name="datum" type="date" />
                </div>
                <Invoer label="Starttijden" name="starttijden" placeholder="19:00, 20:00, 21:00" required />
                <fieldset className="flex flex-col">
                  <legend className="mb-1 text-sm font-medium text-zinc-800">Velden</legend>
                  {velden.map((v) => (
                    <label key={v.id} className="flex min-h-11 items-center gap-3">
                      <input type="checkbox" name="velden" value={v.id} defaultChecked className="size-5 accent-[var(--merk)]" />
                      {v.naam}
                    </label>
                  ))}
                </fieldset>
                <Knop className="sm:self-start">Toevoegen</Knop>
              </form>
            </Toevoegen>
          )}
        </Kaart>

        <Kaart titel="Seizoen">
          <form action={wijzigSeizoen} className="flex flex-col gap-3">
            <ActieVelden {...av} id={seizoen.id} />
            <Invoer label="Naam" name="naam" defaultValue={seizoen.naam} required />
            <Invoer label="Eerste speeldag" name="startdatum" type="date" defaultValue={seizoen.startdatum ?? ""} hulp="Het programma begint hier; het einde volgt uit het aantal wedstrijden." />
            <Keuze label="Status" name="status" defaultValue={seizoen.status} hulp="“Loopt” zodra het seizoen begint; “Afgesloten” na de laatste speeldag.">
              {Object.entries(STATUS_TEKST).map(([waarde, label]) => (
                <option key={waarde} value={waarde}>
                  {label}
                </option>
              ))}
            </Keuze>
            <Knop soort="secundair">Opslaan</Knop>
          </form>
        </Kaart>
      </div>
    </>
  );
}

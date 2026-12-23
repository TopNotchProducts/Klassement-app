// Eenvoudige UI-bouwstenen voor de beheeromgeving. Mobile-first: grote tikvlakken
// (min. 44 px), één kolom op een telefoon. Werken zonder JavaScript (gewone formulieren).
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function PaginaKop({ titel, uitleg, actie }: { titel: string; uitleg?: ReactNode; actie?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-inkt">{titel}</h1>
        {uitleg && <p className="mt-1 max-w-prose text-leisteen">{uitleg}</p>}
      </div>
      {actie}
    </div>
  );
}

export function Kaart({ titel, children, className = "" }: { titel?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-lijn bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {titel && <h2 className="mb-3 text-lg font-semibold text-inkt">{titel}</h2>}
      {children}
    </section>
  );
}

/** Een kaart die dichtgeklapt staat als `dicht` (bijvoorbeeld "Opnieuw genereren" als er al een programma is). */
export function KlapKaart({ titel, dicht, children, className = "" }: { titel: string; dicht: boolean; children: ReactNode; className?: string }) {
  if (!dicht) return <Kaart titel={titel} className={className}>{children}</Kaart>;
  return (
    <Kaart className={className}>
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-lg font-semibold text-inkt">
          {titel}
          <span className="text-sm font-normal text-leisteen">openen</span>
        </summary>
        <div className="mt-2">{children}</div>
      </details>
    </Kaart>
  );
}

const knopStijl = {
  // Op licht: nachtblauw met witte tekst (17,3:1). Kalklijn alleen als knop op donker.
  primair: "bg-nacht text-white hover:bg-nacht-2",
  secundair: "border-[1.5px] border-nacht bg-white text-nacht hover:bg-zaal",
  gevaar: "bg-red-600 text-white hover:bg-red-700",
} as const;

export function Knop({
  soort = "primair",
  className = "",
  ...props
}: ComponentProps<"button"> & { soort?: keyof typeof knopStijl }) {
  return (
    <button
      type="submit"
      className={`inline-flex min-h-11 items-center justify-center rounded-knop px-4 font-semibold transition ${knopStijl[soort]} disabled:cursor-not-allowed disabled:border-transparent disabled:bg-lijn disabled:text-leisteen ${className}`}
      {...props}
    />
  );
}

export function KnopLink({
  soort = "primair",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { soort?: keyof typeof knopStijl }) {
  return (
    <Link
      className={`inline-flex min-h-11 items-center justify-center rounded-knop px-4 font-semibold transition ${knopStijl[soort]} disabled:cursor-not-allowed disabled:border-transparent disabled:bg-lijn disabled:text-leisteen ${className}`}
      {...props}
    />
  );
}

/** Gestijlde bestandskiezer (de knop zelf volgt de taal van de browser). */
export const BESTAND =
  "min-h-11 text-base text-leisteen file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-leisteen/40 file:bg-white file:px-4 file:font-medium file:text-inkt hover:file:bg-zaal";

const invoerStijl =
  "min-h-11 w-full rounded-knop border border-leisteen/40 bg-white px-3 text-base text-inkt focus:border-nacht focus:outline-none focus:ring-2 focus:ring-nacht/20";

export function Invoer({ label, hulp, ...props }: ComponentProps<"input"> & { label: string; hulp?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium text-inkt">{label}</span>
      <input className={invoerStijl} {...props} />
      {hulp && <span className="text-sm text-leisteen">{hulp}</span>}
    </label>
  );
}

export function Tekstvak({ label, hulp, ...props }: ComponentProps<"textarea"> & { label: string; hulp?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium text-inkt">{label}</span>
      <textarea className={`${invoerStijl} min-h-32 py-2 font-mono text-sm`} {...props} />
      {hulp && <span className="text-sm text-leisteen">{hulp}</span>}
    </label>
  );
}

export function Keuze({
  label,
  hulp,
  children,
  ...props
}: ComponentProps<"select"> & { label: string; hulp?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium text-inkt">{label}</span>
      <select className={invoerStijl} {...props}>
        {children}
      </select>
      {hulp && <span className="text-sm text-leisteen">{hulp}</span>}
    </label>
  );
}

export function Vinkje({ label, hulp, ...props }: ComponentProps<"input"> & { label: string; hulp?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
      <input type="checkbox" className="mt-1 size-5 accent-nacht" {...props} />
      <span>
        <span className="text-inkt">{label}</span>
        {hulp && <span className="block text-sm text-leisteen">{hulp}</span>}
      </span>
    </label>
  );
}

/** Aan/uit-schakelaar in een formulier (een checkbox als schakelaar; werkt zonder JavaScript). */
export function SchakelaarVeld({ label, hulp, ...props }: ComponentProps<"input"> & { label: string; hulp?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
      <input type="checkbox" role="switch" className="peer sr-only" {...props} />
      <span
        aria-hidden
        className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full bg-leisteen/40 transition peer-checked:bg-nacht peer-focus-visible:ring-2 peer-focus-visible:ring-nacht peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:after:left-[1.375rem]"
      />
      <span>
        <span className="text-inkt">{label}</span>
        {hulp && <span className="block text-sm text-leisteen">{hulp}</span>}
      </span>
    </label>
  );
}

/** Toont ?ok= of ?fout= uit de URL (gezet door terugMet in een server action). */
export function Melding({ zoek }: { zoek: { ok?: string | string[]; fout?: string | string[] } }) {
  const ok = typeof zoek.ok === "string" ? zoek.ok : undefined;
  const fout = typeof zoek.fout === "string" ? zoek.fout : undefined;
  if (!ok && !fout) return null;
  return (
    <p
      role={fout ? "alert" : "status"}
      className={`mb-4 rounded-lg px-4 py-3 ${fout ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}
    >
      {fout ?? ok}
    </p>
  );
}

/** Verwijderen in twee stappen, zonder JavaScript-dialoog. */
export function VerwijderKnop({
  actie,
  vraag,
  children,
}: {
  actie: (formData: FormData) => Promise<void>;
  vraag: string;
  children?: ReactNode;
}) {
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg px-3 text-sm text-red-700 hover:bg-red-50">
        Verwijderen
      </summary>
      <form action={actie} className="mt-2 flex flex-col gap-2 rounded-lg bg-red-50 p-3">
        {children}
        <p className="text-sm text-red-900">{vraag}</p>
        <Knop soort="gevaar">Ja, verwijderen</Knop>
      </form>
    </details>
  );
}

/**
 * Vast patroon om iets toe te voegen: “+ Klasse toevoegen” klapt het formulier open.
 * Staat altijd onder wat het aanvult; open als er nog niets is.
 */
export function Toevoegen({ label, open = false, children }: { label: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="mt-3" open={open}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-kalk-donker">
        <span aria-hidden className="inline-flex size-6 items-center justify-center rounded-full border border-current text-base leading-none">
          +
        </span>
        {label}
      </summary>
      <div className="mt-2 rounded-lg border border-lijn bg-zaal p-3">{children}</div>
    </details>
  );
}

/**
 * Vast patroon om een bestaand item te wijzigen: een regel met naam (en details);
 * “wijzigen” klapt het formulier over de volle breedte open.
 */
export function Bewerkbaar({ naam, details, children }: { naam: ReactNode; details?: ReactNode; children: ReactNode }) {
  return (
    <details>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="font-medium">{naam}</span>
          {details && <span className="ml-2 text-sm text-leisteen">{details}</span>}
        </span>
        <span className="shrink-0 text-sm text-leisteen">wijzigen</span>
      </summary>
      <div className="flex flex-col gap-2 pb-3">{children}</div>
    </details>
  );
}

export function Leeg({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-leisteen/40 p-4 text-center text-leisteen">{children}</p>;
}

/** Verborgen velden die elke beheer-actie nodig heeft (zie lib/beheer.ts). */
export function ActieVelden({ org, terug, ...extra }: { org: string; terug: string } & Record<string, string>) {
  return (
    <>
      <input type="hidden" name="org" value={org} />
      <input type="hidden" name="terug" value={terug} />
      {Object.entries(extra).map(([naam, waarde]) => (
        <input key={naam} type="hidden" name={naam} value={waarde} />
      ))}
    </>
  );
}

/**
 * Aan/uit-schakelaar als link (werkt zonder JavaScript: de link zet de keuze in de URL).
 * Niet beschikbaar: blijft zichtbaar, grijs, met de reden eronder. Opties verdwijnen nooit.
 */
export function Schakelaar({ label, aan, href, uit, hulp }: { label: string; aan: boolean; href: string; uit?: boolean; hulp?: string }) {
  const baan = (
    <span
      aria-hidden
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition ${aan && !uit ? "bg-nacht" : "bg-leisteen/40"}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${aan && !uit ? "left-[1.375rem]" : "left-0.5"}`} />
    </span>
  );
  const tekst = (
    <span className="min-w-0">
      <span className="block">{label}</span>
      {hulp && <span className="block text-sm text-leisteen">{hulp}</span>}
    </span>
  );
  if (uit) {
    return (
      <span role="switch" aria-checked={false} aria-disabled className="flex min-h-11 cursor-not-allowed items-center gap-3 py-1 text-leisteen/60">
        {baan}
        {tekst}
      </span>
    );
  }
  return (
    <Link href={href} role="switch" aria-checked={aan} className="flex min-h-11 items-center gap-3 rounded-lg py-1 text-inkt hover:bg-zaal">
      {baan}
      {tekst}
    </Link>
  );
}

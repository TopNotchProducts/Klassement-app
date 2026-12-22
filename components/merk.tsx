// Het Klassement-merk (docs/huisstijl.md): beeldmerk van drie aflopende balken (een stand, de
// bovenste uitgelicht) en het woordmerk "klassement". Kleuren via de --k-*-tokens.
import Link from "next/link";
import type { ReactNode } from "react";

type Variant = "op-donker" | "op-licht" | "via";

const KLEUREN: Record<Variant, [string, string]> = {
  // [bovenste balk, overige balken]
  "op-donker": ["var(--k-kalk)", "white"],
  "op-licht": ["var(--k-nacht)", "var(--k-nacht)"],
  via: ["var(--k-leisteen)", "var(--k-leisteen)"],
};

export function Beeldmerk({ variant = "op-donker", className = "size-7" }: { variant?: Variant; className?: string }) {
  const [boven, rest] = KLEUREN[variant];
  return (
    <svg viewBox="0 0 56 56" aria-hidden className={className}>
      <rect x="4" y="8" width="48" height="10" rx="5" fill={boven} />
      <rect x="4" y="23" width="36" height="10" rx="5" fill={rest} />
      <rect x="4" y="38" width="24" height="10" rx="5" fill={rest} opacity="0.55" />
    </svg>
  );
}

/** Beeldmerk + woordmerk, met een optioneel achtervoegsel ("beheer", "platform"). */
export function Woordmerk({ variant = "op-donker", achtervoegsel }: { variant?: Variant; achtervoegsel?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Beeldmerk variant={variant} />
      <span className="font-kop text-xl font-bold leading-none tracking-tight">klassement</span>
      {achtervoegsel && (
        <span className={`font-kop text-xl font-semibold leading-none ${variant === "op-donker" ? "text-white/60" : "text-leisteen"}`}>{achtervoegsel}</span>
      )}
    </span>
  );
}

/** "WAC Gemert" → "WG", "Witte Ster Futsal" → "WS": voor een club zonder logo. */
export function initialen(naam: string): string {
  const woorden = naam.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const letters = woorden.length > 1 ? woorden[0][0] + woorden[1][0] : (woorden[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Clublogo op nachtblauw: het logo op een wit vlak, of zonder logo de initialen in een afgerond
 * vlak in nachtblauw-2. `formaat` bepaalt de grootte (40 px in de kop, kleiner in een chip).
 */
export function ClubLogo({ naam, logo, klein = false }: { naam: string; logo: string | null; klein?: boolean }) {
  const maat = klein ? "size-6 rounded-md text-[10px]" : "size-10 rounded-[10px] text-sm";
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element -- logo uit Supabase Storage, wisselend formaat
    return <img src={logo} alt="" className={`${maat} shrink-0 bg-white object-contain ${klein ? "p-0.5" : "p-1"}`} />;
  }
  return (
    <span aria-hidden className={`${maat} inline-flex shrink-0 items-center justify-center bg-nacht-2 font-bold text-white ring-1 ring-white/15`}>
      {initialen(naam)}
    </span>
  );
}

/** Chip in de beheerkop: laat zien welke club je beheert (logo of initialen + naam). */
export function ClubChip({ naam, logo }: { naam: string; logo: string | null }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full bg-nacht-2 py-1 pr-3 pl-1 text-sm text-white">
      <ClubLogo naam={naam} logo={logo} klein />
      <span className="truncate">{naam}</span>
    </span>
  );
}

/** Kop van de Klassement-pagina's buiten een club (start, inloggen, platformbeheer). */
export function KlassementKop({ achtervoegsel, rechts }: { achtervoegsel?: string; rechts?: ReactNode }) {
  return (
    <header className="bg-nacht text-white">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" aria-label="Klassement, start" className="inline-flex min-h-11 items-center">
          <Woordmerk achtervoegsel={achtervoegsel} />
        </Link>
        {rechts}
      </div>
    </header>
  );
}

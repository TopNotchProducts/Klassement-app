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

/** "via klassement" onderaan de publieke app: leisteen, 12 px. */
export function ViaKlassement() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-xs text-leisteen hover:underline">
      <Beeldmerk variant="via" className="size-4" />
      via klassement
    </Link>
  );
}

/** Een chip met de clubkleur als bolletje en de naam: laat in het beheer zien welke club je beheert. */
export function ClubChip({ naam, kleur }: { naam: string; kleur: string }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full bg-nacht-2 px-3 py-1 text-sm text-white">
      <span aria-hidden className="size-3 shrink-0 rounded-full ring-1 ring-white/40" style={{ background: kleur }} />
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

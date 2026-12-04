// De publieke app is van de club (docs/huisstijl.md): kop, hoofdknop en actieve tab in de
// clubkleur, met de tekstkleur automatisch berekend (lib/clubkleur.ts). Klassement zit in de
// details: de LIVE-pil en "via klassement" onderaan.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { clubVariabelen, type ClubThema } from "@/lib/clubkleur";
import { ViaKlassement } from "./merk";

/** Zet de clubkleuren als CSS-variabelen (--club, --club-tekst, --club-tint, --club-streep). */
export function ClubKleuren({ thema, children, className = "" }: { thema: ClubThema; children: ReactNode; className?: string }) {
  return (
    <div style={clubVariabelen(thema) as CSSProperties} className={className}>
      {children}
    </div>
  );
}

export function ClubKop({
  naam,
  logo,
  ondertitel,
  tabs = [],
}: {
  naam: string;
  logo: string | null;
  ondertitel?: string;
  tabs?: { label: string; href: string; actief: boolean }[];
}) {
  return (
    <header className="bg-club text-club-tekst">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 pt-4 pb-3">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- logo uit Supabase Storage, wisselend formaat
          <img src={logo} alt="" className="size-12 shrink-0 rounded-xl bg-white object-contain p-1" />
        )}
        <div className="min-w-0">
          <p className="truncate font-kop text-2xl font-bold leading-tight">{naam}</p>
          {ondertitel && <p className="truncate text-sm opacity-80">{ondertitel}</p>}
        </div>
      </div>
      {tabs.length > 0 && (
        <nav aria-label="Onderdelen" className="mx-auto flex w-full max-w-3xl gap-1 overflow-x-auto px-2">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.actief ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center border-b-4 px-3 font-medium ${
                t.actief ? "border-club-tekst" : "border-transparent opacity-75 hover:opacity-100"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

/** LIVE: altijd Klassement (nachtblauw-2 vlak, kalklijn-stip en -tekst), ongeacht de clubkleur. */
export function LivePil() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-nacht-2 px-2 py-0.5 text-xs font-bold tracking-wide text-kalk">
      <span aria-hidden className="size-1.5 rounded-full bg-kalk" />
      LIVE
    </span>
  );
}

export function ClubVoet() {
  return (
    <footer className="mx-auto flex w-full max-w-3xl justify-center px-4 py-6">
      <ViaKlassement />
    </footer>
  );
}

/** Hoofdknop in de clubkleur (publiek), met de berekende tekstkleur. */
export const CLUB_KNOP = "inline-flex min-h-11 items-center justify-center rounded-knop bg-club px-4 font-semibold text-club-tekst hover:brightness-95";

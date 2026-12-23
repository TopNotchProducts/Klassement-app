// Bouwstenen van de publieke app (docs/huisstijl.md, model 2 "volledig Klassement"): een
// nachtblauwe kop met klein het Klassement-logo, daaronder het clublogo en de clubnaam. Geen
// clubkleur in de UI; de club is herkenbaar aan logo en naam.
import Link from "next/link";
import type { ReactNode } from "react";
import { Beeldmerk, ClubLogo } from "./merk";

export type Tab = { label: string; href: string; actief: boolean };

/** Klein Klassement-merk bovenaan de publieke kop (ongeveer 16 px). */
function MiniMerk() {
  return (
    <Link href="/" aria-label="Klassement, start" className="inline-flex min-h-8 items-center gap-1.5 text-white/90 hover:text-white">
      <Beeldmerk variant="op-donker" className="size-4" />
      <span className="font-kop text-sm font-bold leading-none tracking-tight">klassement</span>
    </Link>
  );
}

export function ClubKop({
  naam,
  logo,
  ondertitel,
  tabs = [],
  nav,
  href,
}: {
  naam: string;
  logo: string | null;
  ondertitel?: string | null;
  tabs?: Tab[];
  /** Eigen navigatie onder de kop (bijv. tabs die het actieve pad zelf bepalen). */
  nav?: ReactNode;
  /** Klik op logo en naam: naar de startpagina van de club. */
  href?: string;
}) {
  const club = (
    <>
      <ClubLogo naam={naam} logo={logo} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-base font-bold leading-snug break-words">{naam}</span>
        {ondertitel && <span className="block truncate text-xs text-white/75">{ondertitel}</span>}
      </span>
    </>
  );
  return (
    <header className="bg-nacht text-white">
      <div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-3">
        <MiniMerk />
        {href ? (
          <Link href={href} className="mt-1 flex min-h-11 items-center gap-3">
            {club}
          </Link>
        ) : (
          <div className="mt-1 flex min-h-11 items-center gap-3">{club}</div>
        )}
      </div>
      {nav ?? (tabs.length > 0 && <KopTabs tabs={tabs} />)}
    </header>
  );
}

/** Tabs in de nachtblauwe kop: wit, inactief op 70 %, actief vet met een kalklijn-streep van 3 px. */
export function KopTabs({ tabs, label = "Onderdelen" }: { tabs: Tab[]; label?: string }) {
  return (
    <nav aria-label={label} className="mx-auto flex w-full max-w-3xl gap-1 overflow-x-auto px-2">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.actief ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center border-b-[3px] px-3 text-sm ${
            t.actief ? "border-kalk font-bold text-white" : "border-transparent font-medium text-white/70 hover:text-white"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Klasse- en filterpillen onder de kop: actief nachtblauw met wit, inactief met een rand in lijn. */
export function Pillen({ items, label }: { items: Tab[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {items.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.actief ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
            p.actief ? "bg-nacht text-white" : "border border-lijn bg-white text-leisteen hover:border-leisteen/40"
          }`}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

/** LIVE: nachtblauw-2 vlak, kalklijn-stip en -tekst. */
export function LivePil() {
  return (
    <span className="inline-flex h-5 items-center gap-1.5 rounded-full bg-nacht-2 px-2 text-[11px] leading-none font-bold tracking-wide text-kalk">
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-kalk" />
      <span className="translate-y-px">LIVE</span>
    </span>
  );
}

/** Markering van het favoriete team: kalklijn-tint met een nachtblauwe streep van 3 px links. */
export const FAVORIET = "bg-kalk-tint shadow-[inset_3px_0_0_var(--k-nacht)]";
/** Alleen de streep (voor de eerste cel van een tabelrij; de tint komt op de rij). */
export const FAVORIET_STREEP = "shadow-[inset_3px_0_0_var(--k-nacht)]";

/** Hoofdknop op licht in de publieke app: nachtblauw met witte tekst. */
export const KNOP = "inline-flex min-h-11 items-center justify-center rounded-knop bg-nacht px-4 font-semibold text-white hover:bg-nacht-2";

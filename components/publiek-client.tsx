"use client";
// Client-onderdelen van de publieke app: tabs die het actieve pad kennen, automatisch verversen
// tijdens live wedstrijden, en de popover "Favoriet team" bij het 3e bezoek.
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { KopTabs } from "./club";

export function PubliekNav({ tabs }: { tabs: { label: string; href: string }[] }) {
  const pad = usePathname();
  const basis = tabs[0]?.href ?? "/";
  return (
    <KopTabs
      tabs={tabs.map((t) => ({ ...t, actief: t.href === basis ? pad === basis : pad === t.href || pad.startsWith(`${t.href}/`) }))}
    />
  );
}

/** Ververst de pagina elke 30 seconden zolang er een wedstrijd bezig is. */
export function LiveVerversen({ actief }: { actief: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!actief) return;
    const t = setInterval(() => router.refresh(), 30_000);
    return () => clearInterval(t);
  }, [actief, router]);
  return null;
}

/**
 * Paneel onderin bij het 3e bezoek: kies je favoriete team (zoekbare lijst) of "Nee, bedankt".
 * Verschijnt één keer: bij het tonen zetten we meteen het vraag-cookie, zodat hij ook na
 * negeren niet terugkomt. Werkt de server action, dan wordt het favoriet gezet.
 */
export function FavorietVraag({
  teams,
  cookieNaam,
  kies,
  weiger,
}: {
  teams: { id: string; naam: string }[];
  cookieNaam: string;
  kies: (formData: FormData) => Promise<void>;
  weiger: (formData: FormData) => Promise<void>;
}) {
  const [open, setOpen] = useState(true);
  const [zoek, setZoek] = useState("");
  useEffect(() => {
    document.cookie = `${cookieNaam}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [cookieNaam]);
  const lijst = useMemo(() => teams.filter((t) => t.naam.toLowerCase().includes(zoek.trim().toLowerCase())), [teams, zoek]);
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="false" aria-labelledby="favoriet-titel" className="fixed inset-x-0 bottom-0 z-40 px-2 pb-2 sm:px-4">
      <div className="mx-auto flex max-h-[70vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-nacht text-white shadow-2xl shadow-nacht/40">
        <div className="flex items-start justify-between gap-3 p-4 pb-2">
          <div>
            <h2 id="favoriet-titel" className="text-xl text-white">
              Wat is <span className="text-kalk">jouw</span> team?
            </h2>
            <p className="text-sm text-white/75">Dan zie je je team meteen gemarkeerd in de stand. Je kunt het later wijzigen op de teampagina.</p>
          </div>
          <form action={weiger}>
            <button type="submit" onClick={() => setOpen(false)} aria-label="Sluiten" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-white/80 hover:bg-nacht-2 hover:text-white">
              ×
            </button>
          </form>
        </div>
        <div className="px-4">
          <input
            type="search"
            value={zoek}
            onChange={(e) => setZoek(e.target.value)}
            placeholder="Zoek je team"
            aria-label="Zoek je team"
            className="min-h-11 w-full rounded-knop border border-white/20 bg-nacht-2 px-3 text-base text-white placeholder:text-white/50 focus:border-kalk focus:outline-none focus:ring-2 focus:ring-kalk/40"
          />
        </div>
        <ul className="mt-2 flex-1 divide-y divide-white/10 overflow-y-auto px-4">
          {lijst.map((t) => (
            <li key={t.id}>
              <form action={kies}>
                <input type="hidden" name="team" value={t.id} />
                <button type="submit" className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-white hover:bg-nacht-2 focus-visible:bg-nacht-2">
                  <span className="truncate">{t.naam}</span>
                  <span aria-hidden className="text-kalk">☆</span>
                </button>
              </form>
            </li>
          ))}
          {lijst.length === 0 && <li className="py-3 text-white/70">Geen team gevonden.</li>}
        </ul>
        <form action={weiger} className="p-4 pt-2">
          <button
            type="submit"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-knop border-[1.5px] border-lijn font-semibold text-white hover:bg-nacht-2"
          >
            Nee, bedankt
          </button>
        </form>
      </div>
    </div>
  );
}

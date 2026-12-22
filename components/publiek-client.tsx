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
      <div className="mx-auto flex max-h-[70vh] w-full max-w-lg flex-col rounded-2xl border border-lijn bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 p-4 pb-2">
          <div>
            <h2 id="favoriet-titel" className="text-xl text-nacht">
              Wat is jouw team?
            </h2>
            <p className="text-sm text-leisteen">Dan zie je je team meteen gemarkeerd in de stand. Je kunt het later wijzigen op de teampagina.</p>
          </div>
          <form action={weiger}>
            <button type="submit" onClick={() => setOpen(false)} aria-label="Sluiten" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-leisteen hover:bg-zaal">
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
            className="min-h-11 w-full rounded-knop border border-leisteen/40 bg-white px-3 text-base text-inkt focus:border-nacht focus:outline-none focus:ring-2 focus:ring-nacht/20"
          />
        </div>
        <ul className="mt-2 flex-1 divide-y divide-lijn overflow-y-auto px-4">
          {lijst.map((t) => (
            <li key={t.id}>
              <form action={kies}>
                <input type="hidden" name="team" value={t.id} />
                <button type="submit" className="flex min-h-12 w-full items-center text-left text-inkt hover:bg-zaal">
                  {t.naam}
                </button>
              </form>
            </li>
          ))}
          {lijst.length === 0 && <li className="py-3 text-leisteen">Geen team gevonden.</li>}
        </ul>
        <form action={weiger} className="p-4 pt-2">
          <button
            type="submit"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-knop border-[1.5px] border-nacht font-semibold text-nacht hover:bg-zaal"
          >
            Nee, bedankt
          </button>
        </form>
      </div>
    </div>
  );
}

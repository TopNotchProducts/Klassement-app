// Het invoerscherm van één wedstrijd (token-link of ingelogd): eigen weergave zonder navigatie.
import Link from "next/link";
import type { ReactNode } from "react";
import { datumKop } from "@/lib/fase";
import { invoerGegevens, nietInvoerbaar, type Geopend, type Toegang } from "@/lib/scheidsrechter";
import { Beeldmerk, ClubLogo } from "./merk";
import { ScheidsrechterFormulier } from "./scheidsrechter-formulier";

/** Kop van de scheidsrechters- en aanvoerdersweergave: klein Klassement, clublogo en naam. Geen tabs. */
export function ScheidsKop({ organisatie, rechts, rol = "scheidsrechter" }: { organisatie: { naam: string; logo_url: string | null }; rechts?: ReactNode; rol?: string }) {
  return (
    <header className="bg-nacht text-white">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 py-3">
        <ClubLogo naam={organisatie.naam} logo={organisatie.logo_url} klein />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{organisatie.naam}</span>
          <span className="flex items-center gap-1 text-xs text-white/75">
            <Beeldmerk className="size-3" /> <span className="truncate">{rol}</span>
          </span>
        </span>
        {rechts}
      </div>
    </header>
  );
}

export async function WedstrijdInvoer({ g, toegang, terug }: { g: Geopend; toegang: Toegang; terug: string | null }) {
  const w = g.wedstrijd;
  const gegevens = await invoerGegevens(g);
  const reden = nietInvoerbaar(w, gegevens.handmatig);
  return (
    <div className="flex flex-col gap-3">
      {terug && (
        <Link href={terug} className="inline-flex min-h-11 items-center self-start pr-3 font-medium text-leisteen">
          ← Wedstrijden
        </Link>
      )}
      <p className="text-leisteen">{[w.onderdeel, w.datum ? datumKop(w.datum) : null, w.starttijd, w.veld].filter(Boolean).join(" · ")}</p>
      {reden || !gegevens.thuis || !gegevens.uit || !["gepland", "bezig", "bevestigd"].includes(w.status) ? (
        <p className="rounded-xl border border-lijn bg-white p-4">{reden ?? "Deze wedstrijd kan niet worden ingevoerd."}</p>
      ) : (
        <ScheidsrechterFormulier
          toegang={toegang}
          status={w.status as "gepland" | "bezig" | "bevestigd"}
          thuis={gegevens.thuis}
          uit={gegevens.uit}
          events={gegevens.events}
          knockout={w.knockout}
          strafschoppen={gegevens.strafschoppen}
          terug={terug}
        />
      )}
    </div>
  );
}

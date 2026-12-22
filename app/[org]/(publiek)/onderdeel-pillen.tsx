import type { Club } from "@/lib/publiek";
import { Pillen } from "@/components/club";

/** Filter per onderdeel (Alles · Competitie · Beker …); verschijnt pas bij meer dan één onderdeel. */
export function OnderdeelPillen({ club, pad, gekozen }: { club: Club; pad: string; gekozen: string | null }) {
  if (club.onderdelen.length < 2) return null;
  return (
    <Pillen
      label="Onderdeel"
      items={[{ label: "Alles", href: pad, actief: !gekozen }, ...club.onderdelen.map((o) => ({ label: o.naam, href: `${pad}?o=${o.id}`, actief: gekozen === o.id }))]}
    />
  );
}

/** Het gekozen onderdeel uit ?o=, als dat bestaat. */
export const kiesOnderdeel = (club: Club, o: string | string[] | undefined) => (typeof o === "string" && club.onderdelen.some((x) => x.id === o) ? o : null);

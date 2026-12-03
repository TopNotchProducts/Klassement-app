// Gedeeld door de fasepagina's: de fase laden (met onderdeel en seizoen) en de kop met tabbladen.
import Link from "next/link";
import { notFound } from "next/navigation";
import { vereisBeheerder } from "@/lib/auth";
import { faseNaam } from "@/lib/fase";
import { leesRegelset } from "@/lib/regelset";
import { eerste } from "@/lib/stand";
import { Melding, PaginaKop } from "@/components/ui";

export async function laadFase(org: string, faseId: string) {
  const ctx = await vereisBeheerder(org);
  const { data: fase } = await ctx.supabase
    .from("fase")
    .select(
      "id, type, volgorde, ranglijst, regelset, onderdeel (id, naam, vorm, seizoen_id, seizoen (id, naam), fase (id, type, volgorde)), poule (id, naam, volgorde), bracket (id, naam)",
    )
    .eq("id", faseId)
    .eq("organisatie_id", ctx.organisatie.id)
    .maybeSingle();
  const onderdeel = eerste(fase?.onderdeel);
  if (!fase || !onderdeel) notFound();
  const seizoen = eerste(onderdeel.seizoen)!;
  const fasen = [...onderdeel.fase].sort((a, b) => a.volgorde - b.volgorde);
  return {
    ...ctx,
    fase: {
      ...fase,
      regelset: leesRegelset(fase.regelset),
      poules: [...fase.poule].sort((a, b) => a.volgorde - b.volgorde),
      brackets: [...fase.bracket].sort((a, b) => a.naam.localeCompare(b.naam, "nl")),
    },
    onderdeel,
    seizoen,
    fasen,
    naam: faseNaam(onderdeel, fase, fasen.length),
    /** De fase hierna (doel van de doorstroming), als die er is. */
    volgende: fasen[fasen.findIndex((f) => f.id === fase.id) + 1] ?? null,
  };
}

type Tab = "programma" | "stand" | "teams" | "regels";

export function FaseKop({
  org,
  data,
  actief,
  zoek,
}: {
  org: string;
  data: Awaited<ReturnType<typeof laadFase>>;
  actief: Tab;
  zoek: { ok?: string | string[]; fout?: string | string[] };
}) {
  const { fase, onderdeel, seizoen, naam } = data;
  const basis = `/${org}/beheer/fasen/${fase.id}`;
  const tabs: { id: Tab; label: string; href: string }[] = [
    { id: "programma", label: fase.type === "knockout" ? "Schema" : "Programma", href: basis },
    ...(fase.type !== "knockout" ? [{ id: "stand" as const, label: "Stand", href: `${basis}/stand` }] : []),
    ...(fase.type !== "knockout" ? [{ id: "teams" as const, label: "Teams", href: `${basis}/teams` }] : []),
    { id: "regels", label: "Regels", href: `${basis}/regels` },
  ];
  // Eén fase: terug naar het seizoen; meer fasen: naar het overzicht van het onderdeel.
  const terug =
    data.fasen.length > 1
      ? { href: `/${org}/beheer/onderdelen/${onderdeel.id}`, tekst: onderdeel.naam }
      : { href: `/${org}/beheer/seizoenen/${seizoen.id}`, tekst: seizoen.naam };
  return (
    <>
      <Link href={terug.href} className="mb-3 inline-block text-sm text-zinc-600 underline">
        ← {terug.tekst}
      </Link>
      <PaginaKop titel={naam} uitleg={seizoen.naam} />
      <nav aria-label="Onderdelen van deze fase" className="-mt-3 mb-5 flex gap-1 overflow-x-auto border-b border-zinc-200">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={t.id === actief ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 font-medium ${
              t.id === actief ? "border-[var(--merk)] text-zinc-900" : "border-transparent text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <Melding zoek={zoek} />
    </>
  );
}

/** Alle velden van de organisatie, met de locatie erbij als er meer dan één locatie is. */
export async function laadVelden(data: Awaited<ReturnType<typeof laadFase>>) {
  const { data: locaties } = await data.supabase
    .from("locatie")
    .select("naam, veld (id, naam, volgorde)")
    .eq("organisatie_id", data.organisatie.id)
    .order("naam");
  return (locaties ?? []).flatMap((l) =>
    [...l.veld]
      .sort((a, b) => a.volgorde - b.volgorde)
      .map((v) => ({ id: v.id, naam: (locaties ?? []).length > 1 ? `${l.naam} · ${v.naam}` : v.naam })),
  );
}

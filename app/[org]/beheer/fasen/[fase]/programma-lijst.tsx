"use client";
// Programma per datum → per veld → tijden. Op een groot scherm kun je een wedstrijd naar een
// ander tijdslot slepen (ook een bezet slot: dan ruilen ze). Plekken waar dat niet mag (een team
// speelt die avond al) kleuren rood. Zonder slepen: tik op een wedstrijd voor de bewerkpagina.
import Link from "next/link";
import { useRef, useState } from "react";
import { datumKop, WEDSTRIJD_STATUS_TEKST } from "@/lib/fase";
import { controleerVerplaatsing, type Doel, type PlanWedstrijd } from "@/lib/verplaatsen";

export interface LijstWedstrijd extends PlanWedstrijd {
  thuis: string;
  uit: string;
  klasse: string | null;
  score: string | null;
}

export interface LijstDag {
  datum: string | null;
  velden: { veldId: string | null; naam: string | null; rijen: { slot: Doel | null; wedstrijd: LijstWedstrijd | null }[] }[];
}

const STATUS_KLEUR: Record<string, string> = {
  bezig: "bg-blue-100 text-blue-900",
  bevestigd: "bg-green-100 text-green-900",
  afgelast: "bg-red-100 text-red-900",
  uitgesteld: "bg-orange-100 text-orange-900",
  gestaakt: "bg-red-100 text-red-900",
};

export function ProgrammaLijst({
  dagen,
  alle,
  teamNamen,
  basis,
  verplaats,
  av,
}: {
  dagen: LijstDag[];
  alle: PlanWedstrijd[];
  teamNamen: Record<string, string>;
  basis: string;
  verplaats: (formData: FormData) => Promise<void>;
  av: { org: string; terug: string };
}) {
  const [gesleept, setGesleept] = useState<LijstWedstrijd | null>(null);
  const [boven, setBoven] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const formulier = useRef<HTMLFormElement>(null);
  const idVeld = useRef<HTMLInputElement>(null);
  const slotVeld = useRef<HTMLInputElement>(null);
  const naam = (t: string) => teamNamen[t] ?? "?";
  const sleutel = (s: Doel) => `${s.datum}|${s.starttijd}|${s.veldId}`;
  const verplaatsbaar = (w: LijstWedstrijd) => ["concept", "gepland", "uitgesteld"].includes(w.status);
  const uitkomst = (slot: Doel) => (gesleept ? controleerVerplaatsing(gesleept, slot, alle, naam) : null);

  return (
    <div className="flex flex-col gap-4">
      <form ref={formulier} action={verplaats} hidden>
        <input type="hidden" name="org" value={av.org} />
        <input type="hidden" name="terug" value={av.terug} />
        <input ref={idVeld} type="hidden" name="id" />
        <input ref={slotVeld} type="hidden" name="slot" />
      </form>
      {gesleept && (
        <p role="status" className="pointer-events-none fixed bottom-4 left-1/2 z-20 hidden max-w-xl -translate-x-1/2 rounded-lg bg-zinc-900 px-3 py-2 text-sm text-white shadow-lg md:block">
          {melding ?? `${gesleept.thuis} – ${gesleept.uit}: sleep naar een vrije plek, of op een andere wedstrijd om te ruilen.`}
        </p>
      )}
      {dagen.map((dag) => (
        <section key={dag.datum ?? "zonder"} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-lg font-semibold text-zinc-900">{dag.datum ? datumKop(dag.datum) : "Nog zonder datum"}</h2>
            {dag.datum && dag.velden.some((v) => v.rijen.some((r) => r.wedstrijd && verplaatsbaar(r.wedstrijd))) && (
              <Link href={`${basis}/avond/${dag.datum}`} className="inline-flex min-h-11 items-center text-sm text-zinc-600 underline">
                Avond verplaatsen
              </Link>
            )}
          </div>
          <div className="flex flex-col gap-3">
            {dag.velden.map((veld) => (
              <div key={veld.veldId ?? "geen"} className={veld.rijen.some((r) => r.wedstrijd) ? "" : "hidden md:block"}>
                {(veld.naam || dag.velden.length > 1) && <h3 className="mb-1 text-sm font-semibold text-zinc-600">{veld.naam ?? "Nog geen veld"}</h3>}
                <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
                  {veld.rijen.map(({ slot, wedstrijd: w }, i) => {
                    const doel = slot ? uitkomst(slot) : null;
                    const isBoven = slot && boven === sleutel(slot);
                    const kleur =
                      gesleept && slot && gesleept.id !== w?.id
                        ? doel?.ok
                          ? isBoven
                            ? "bg-green-100"
                            : "md:bg-green-50/60"
                          : isBoven
                            ? "bg-red-100"
                            : "md:bg-red-50/60"
                        : "";
                    const dropProps = slot
                      ? {
                          onDragOver: (e: React.DragEvent) => {
                            if (!gesleept) return;
                            setBoven(sleutel(slot));
                            setMelding(doel && !doel.ok ? doel.reden : doel?.ruilMet ? "Loslaten om te ruilen." : "Loslaten om te verplaatsen.");
                            if (doel?.ok) e.preventDefault();
                          },
                          onDragLeave: () => setBoven(null),
                          onDrop: (e: React.DragEvent) => {
                            e.preventDefault();
                            if (!gesleept || !doel?.ok) return;
                            idVeld.current!.value = gesleept.id;
                            slotVeld.current!.value = sleutel(slot);
                            formulier.current!.requestSubmit();
                          },
                        }
                      : {};
                    if (!w) {
                      // Lege plek: alleen zichtbaar op een groot scherm, als doel om naartoe te slepen.
                      return (
                        <li key={`leeg-${i}`} {...dropProps} className={`hidden min-h-9 items-center gap-3 py-1 text-sm text-zinc-400 md:flex ${kleur}`}>
                          <span className="w-12 shrink-0 tabular-nums">{slot?.starttijd}</span>
                          <span className="border-b border-dashed border-zinc-300">vrij</span>
                        </li>
                      );
                    }
                    return (
                      <li
                        key={w.id}
                        {...dropProps}
                        draggable={verplaatsbaar(w)}
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = "move";
                          setGesleept(w);
                        }}
                        onDragEnd={() => {
                          setGesleept(null);
                          setBoven(null);
                          setMelding(null);
                        }}
                        className={`${kleur} ${gesleept?.id === w.id ? "opacity-50" : ""} ${verplaatsbaar(w) ? "md:cursor-grab" : ""}`}
                      >
                        <Link href={`${basis}/wedstrijd/${w.id}`} className="flex min-h-11 items-center gap-3 py-1.5 hover:bg-zinc-50">
                          <span className="w-16 shrink-0 self-start pt-0.5 sm:w-12 sm:self-center sm:pt-0">
                            <span className="block tabular-nums text-zinc-500">{w.starttijd?.slice(0, 5) ?? "—"}</span>
                            {w.klasse && <span className="block truncate text-xs text-zinc-500 sm:hidden">{w.klasse}</span>}
                          </span>
                          {w.klasse && <span className="hidden w-28 shrink-0 truncate text-sm text-zinc-500 sm:block">{w.klasse}</span>}
                          <span className="min-w-0 flex-1">
                            <span className="block sm:inline">{w.thuis}</span>
                            <span className="hidden text-zinc-400 sm:inline"> – </span>
                            <span className="block sm:inline">{w.uit}</span>
                          </span>
                          {w.score && <span className="font-semibold tabular-nums">{w.score}</span>}
                          {STATUS_KLEUR[w.status] && (
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_KLEUR[w.status]}`}>
                              {WEDSTRIJD_STATUS_TEKST[w.status as keyof typeof WEDSTRIJD_STATUS_TEKST]}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

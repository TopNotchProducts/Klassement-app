// Standen van een fase uit de database: haalt inschrijvingen, bevestigde wedstrijden,
// correcties en kaarten op en rekent met lib/ranglijst. Niets wordt opgeslagen.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/database.types";
import { berekenRanglijst, KAARTPUNTEN, type Regel } from "./ranglijst";
import { leesRegelset, type Regelset } from "./regelset";

type Client = SupabaseClient<Database>;

export interface StandGroep {
  pouleId: string | null; // null bij een totaalranglijst
  naam: string;
  regels: Regel[];
  waarschuwingen: string[];
}

export interface FaseStand {
  regelset: Regelset;
  groepen: StandGroep[];
  /** Wedstrijden die nog niet bevestigd zijn (exclusief afgelast). */
  open: number;
}

/** Eén-op-één-relaties kunnen als object of als lijst terugkomen. */
export const eerste = <T>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

export async function laadStand(supabase: Client, faseId: string): Promise<FaseStand | null> {
  const { data: fase } = await supabase
    .from("fase")
    .select("id, ranglijst, regelset, poule (id, naam, volgorde, inschrijving (team_id, team (naam), punt_correctie (punten)))")
    .eq("id", faseId)
    .maybeSingle();
  if (!fase) return null;
  const regelset = leesRegelset(fase.regelset);

  const { data: wedstrijden } = await supabase
    .from("wedstrijd")
    .select("id, thuis_team_id, uit_team_id, status, wedstrijd_uitslag (score_thuis, score_uit)")
    .eq("fase_id", faseId)
    .neq("status", "concept");
  const bevestigd = (wedstrijden ?? []).filter((w) => w.status === "bevestigd" && w.thuis_team_id && w.uit_team_id);
  const open = (wedstrijden ?? []).filter((w) => !["bevestigd", "afgelast"].includes(w.status)).length;
  const gespeeld = bevestigd.map((w) => {
    const u = eerste(w.wedstrijd_uitslag);
    return { thuis: w.thuis_team_id!, uit: w.uit_team_id!, scoreThuis: u?.score_thuis ?? 0, scoreUit: u?.score_uit ?? 0 };
  });

  const kaarten = new Map<string, number>();
  if (regelset.tiebreakers.includes("minste_kaarten") && bevestigd.length > 0) {
    const { data: events } = await supabase
      .from("wedstrijd_event")
      .select("team_id, type")
      .in("wedstrijd_id", bevestigd.map((w) => w.id))
      .in("type", ["groen", "geel", "rood"]);
    for (const e of events ?? []) {
      kaarten.set(e.team_id, (kaarten.get(e.team_id) ?? 0) + KAARTPUNTEN[e.type as keyof typeof KAARTPUNTEN]);
    }
  }

  const poules = [...fase.poule].sort((a, b) => a.volgorde - b.volgorde);
  const teamsVan = (p: (typeof poules)[number]) =>
    p.inschrijving.map((i) => ({ id: i.team_id, naam: eerste(i.team)?.naam ?? "?" }));
  const correcties = new Map<string, number>();
  for (const p of poules) {
    for (const i of p.inschrijving) {
      const som = i.punt_correctie.reduce((s, c) => s + c.punten, 0);
      if (som !== 0) correcties.set(i.team_id, (correcties.get(i.team_id) ?? 0) + som);
    }
  }

  const reken = (teams: { id: string; naam: string }[]) =>
    berekenRanglijst({ teams, wedstrijden: gespeeld, regelset, correcties, kaarten });

  const groepen: StandGroep[] =
    fase.ranglijst === "totaal"
      ? [{ pouleId: null, naam: "Totaal", ...reken(poules.flatMap(teamsVan)) }]
      : poules.map((p) => ({ pouleId: p.id, naam: p.naam, ...reken(teamsVan(p)) }));
  return { regelset, groepen, open };
}

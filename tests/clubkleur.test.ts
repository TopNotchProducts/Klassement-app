import { describe, expect, it } from "vitest";
import { clubThema, contrast, KLASSEMENT, luminantie, mengMetWit, normaliseer, tekstOp } from "@/lib/clubkleur";

describe("clubkleur", () => {
  it("testgevallen uit docs/huisstijl.md: tekst op de clubkleur", () => {
    expect(tekstOp("#C8102E")).toBe(KLASSEMENT.wit); // rood
    expect(tekstOp("#FFD100")).toBe(KLASSEMENT.inkt); // geel
    expect(tekstOp("#F26B1D")).toBe(KLASSEMENT.inkt); // oranje
    expect(tekstOp("#0B7A3B")).toBe(KLASSEMENT.wit); // groen
  });

  it("wit valt terug op de tweede kleur, en zonder tweede kleur op nachtblauw", () => {
    expect(clubThema("#FFFFFF", "#C8102E")).toMatchObject({ kleur: "#C8102E", tekst: KLASSEMENT.wit, teLicht: true });
    expect(clubThema("#FFFFFF", null)).toMatchObject({ kleur: KLASSEMENT.nacht, tekst: KLASSEMENT.wit, teLicht: true });
    // Ook een te lichte tweede kleur telt niet.
    expect(clubThema("#FFFFFF", "#FFFDE0").kleur).toBe(KLASSEMENT.nacht);
  });

  it("geen of een ongeldige kleur: nachtblauw", () => {
    expect(clubThema(null).kleur).toBe(KLASSEMENT.nacht);
    expect(clubThema("rood").kleur).toBe(KLASSEMENT.nacht);
    expect(normaliseer("#c8102e")).toBe("#C8102E");
    expect(normaliseer("#fff")).toBeNull();
  });

  it("tint: clubkleur 12 % over wit, met inkt goed leesbaar", () => {
    const rood = clubThema("#C8102E");
    expect(rood.tint).toBe(mengMetWit("#C8102E", 0.12));
    expect(contrast(rood.tint, KLASSEMENT.inkt)).toBeGreaterThan(12);
    expect(rood.streep).toBe("#C8102E");
    // Een lichte (maar niet witte) clubkleur is zelf de tint.
    expect(clubThema("#FFF3A0").tint).toBe("#FFF3A0");
  });

  it("tekst op het thema haalt altijd minstens WCAG AA voor grote tekst (3:1)", () => {
    for (const k of ["#C8102E", "#FFD100", "#F26B1D", "#0B7A3B", "#FFFFFF", "#0057B8", "#7F7F7F", "#000000"]) {
      const t = clubThema(k);
      expect(contrast(t.kleur, t.tekst)).toBeGreaterThanOrEqual(3);
    }
  });

  it("luminantie: zwart 0, wit 1", () => {
    expect(luminantie("#000000")).toBe(0);
    expect(luminantie("#FFFFFF")).toBeCloseTo(1);
  });
});

// Favoriet team zonder account (CLAUDE.md, Publiek): cookies per organisatie. Puur, zodat de
// proxy (die het bezoek telt) en de pagina's (die de popover tonen) dezelfde regels gebruiken.

/** Cookie met het favoriete team (team-id). Eén team per organisatie. */
export const favorietCookie = (slug: string) => `k_fav_${slug}`;
/** Cookie met het aantal bezoekdagen en de laatste dag: "3|2026-12-22". */
export const bezoekCookie = (slug: string) => `k_bezoek_${slug}`;
/** Cookie dat de popover al eens getoond, weggeklikt of gebruikt is. */
export const vraagCookie = (slug: string) => `k_vraag_${slug}`;

/** Een jaar, in seconden (functionele cookies). */
export const COOKIE_DUUR = 60 * 60 * 24 * 365;

/** Bij het hoeveelste bezoek (kalenderdag) de popover verschijnt. */
export const VRAAG_BIJ_BEZOEK = 3;

export function leesBezoek(waarde: string | undefined): { aantal: number; dag: string | null } {
  const m = waarde?.match(/^(\d{1,4})\|(\d{4}-\d{2}-\d{2})$/);
  return m ? { aantal: Number(m[1]), dag: m[2] } : { aantal: 0, dag: null };
}

/** De nieuwe cookiewaarde na een bezoek op `vandaag`; null als er niets verandert (zelfde dag). */
export function telBezoek(waarde: string | undefined, vandaag: string): string | null {
  const { aantal, dag } = leesBezoek(waarde);
  if (dag === vandaag) return null;
  return `${Math.min(aantal + 1, 9999)}|${vandaag}`;
}

/** Popover tonen: vanaf het 3e bezoek, alleen zonder favoriet en als hij nog nooit getoond is. */
export function moetVragen({ bezoek, favoriet, gevraagd }: { bezoek: string | undefined; favoriet: string | undefined; gevraagd: string | undefined }): boolean {
  return !favoriet && !gevraagd && leesBezoek(bezoek).aantal >= VRAAG_BIJ_BEZOEK;
}

/** Tweede padsegment waarop géén bezoek geteld wordt (niet-publieke delen van een club). */
const NIET_PUBLIEK = new Set(["beheer", "scheidsrechter", "aanvoerder"]);
/** Eerste padsegmenten die geen club zijn. */
const GEEN_CLUB = new Set(["_next", "login", "platform", "auth", "uitloggen", "api", "s", "manifest.webmanifest", "icon.svg", "apple-icon.png"]);

/** De club-slug als dit pad een publieke clubpagina is, anders null. */
export function publiekeClub(pad: string): string | null {
  const [eerste, tweede] = pad.split("/").filter(Boolean);
  if (!eerste || GEEN_CLUB.has(eerste) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(eerste)) return null;
  if (tweede && NIET_PUBLIEK.has(tweede)) return null;
  return eerste;
}

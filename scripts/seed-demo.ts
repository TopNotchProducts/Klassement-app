// Demo-organisatie `demo` op klassement-dev (NOOIT op productie): fictieve teams met logo's,
// spelers, locatie en velden, een competitie in 2 klassen en een beker (poules → knockout),
// deels gespeeld (uitslagen, doelpunten, kaarten). Alleen fictieve namen.
//
// Gebruik:
//   npx tsx --env-file=.env.local scripts/seed-demo.ts            # maakt `demo` als die nog niet bestaat
//   npx tsx --env-file=.env.local scripts/seed-demo.ts --opnieuw  # verwijdert `demo` en maakt hem opnieuw
//
// Idempotent: bestaat `demo` al, dan gebeurt er niets (tenzij --opnieuw). De planning gebruikt de
// echte generatoren uit lib/ (dezelfde als het beheer), met de service role.
import { createClient } from "@supabase/supabase-js";
import { deflateSync } from "node:zlib";
import type { Database } from "../lib/supabase/database.types";
import { bouwStructuur } from "../lib/sjabloon";
import { genereerProgramma, maakToernooi, planKnockoutRondes, voerDoorstromingUit } from "../lib/programma";

const DEV_REF = "vwvwjtlxjgycvxrhmvgn"; // klassement-dev
const SLUG = "demo";
const VANDAAG = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY ontbreken (.env.local).");
if (!new URL(url).hostname.startsWith(`${DEV_REF}.`)) {
  throw new Error(`Dit script draait alleen tegen klassement-dev (${DEV_REF}), niet tegen ${new URL(url).hostname}.`);
}
const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function ok<T>(r: { data: T; error: { message: string } | null }, wat: string): NonNullable<T> {
  if (r.error) throw new Error(`${wat}: ${r.error.message}`);
  return r.data as NonNullable<T>;
}
function klaar(r: { fout: string } | { ok: string }, wat: string) {
  if ("fout" in r) throw new Error(`${wat}: ${r.fout}`);
  console.log(`  ${wat}: ${r.ok}`);
}

// Vaste willekeur (mulberry32): elke run geeft een vergelijkbare demo (de volgorde uit de database kan verschillen).
let zaad = 20261222;
function kans(): number {
  zaad = (zaad + 0x6d2b79f5) | 0;
  let t = Math.imul(zaad ^ (zaad >>> 15), 1 | zaad);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const kies = <T,>(lijst: readonly T[]) => lijst[Math.floor(kans() * lijst.length)];
const doelpunten = () => kies([0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 5, 6]);

// ---------- Fictieve gegevens ----------

const CLUB = { naam: "Zaalvoetbal Demostad", logo: { vorm: "schild", patroon: "band", kleuren: ["#1F6F4A", "#FFFFFF"] } } as const;

type Logo = { vorm: "rond" | "schild"; patroon: "strepen" | "helft" | "band" | "sjerp" | "kwart" | "ring"; kleuren: readonly [string, string] };
const TEAMS: { naam: string; logo: Logo }[][] = [
  [
    { naam: "Café De Kromme Hoek", logo: { vorm: "schild", patroon: "strepen", kleuren: ["#B3202A", "#FFFFFF"] } },
    { naam: "Bouwbedrijf Van Damme", logo: { vorm: "rond", patroon: "helft", kleuren: ["#F2A900", "#1C1C1C"] } },
    { naam: "FC Zwaluwstraat", logo: { vorm: "schild", patroon: "sjerp", kleuren: ["#1E4FA0", "#FFFFFF"] } },
    { naam: "De Witte Brug", logo: { vorm: "rond", patroon: "ring", kleuren: ["#FFFFFF", "#2B2B2B"] } },
    { naam: "Autobedrijf Stokman", logo: { vorm: "schild", patroon: "kwart", kleuren: ["#E35205", "#1B3A6B"] } },
    { naam: "Bakkerij Korrel", logo: { vorm: "rond", patroon: "band", kleuren: ["#7A4B2A", "#F3D9A4"] } },
    { naam: "Sportcafé Het Doel", logo: { vorm: "schild", patroon: "helft", kleuren: ["#0B7A3B", "#F4E04D"] } },
    { naam: "Installatie Vonk", logo: { vorm: "rond", patroon: "sjerp", kleuren: ["#5B2C83", "#F7C948"] } },
  ],
  [
    { naam: "De Oude Molen", logo: { vorm: "schild", patroon: "ring", kleuren: ["#3A5F0B", "#E8E1C4"] } },
    { naam: "Fietsplaza Noord", logo: { vorm: "rond", patroon: "strepen", kleuren: ["#0077B6", "#FFFFFF"] } },
    { naam: "Snackbar 't Hoekje", logo: { vorm: "schild", patroon: "band", kleuren: ["#D62828", "#FCBF49"] } },
    { naam: "Dynamo Demostad", logo: { vorm: "rond", patroon: "kwart", kleuren: ["#111111", "#C8102E"] } },
    { naam: "Schildersbedrijf Kwast", logo: { vorm: "schild", patroon: "sjerp", kleuren: ["#2A9D8F", "#264653"] } },
    { naam: "Real Lindeplein", logo: { vorm: "rond", patroon: "helft", kleuren: ["#FFFFFF", "#6A0DAD"] } },
    { naam: "Kapsalon Knip", logo: { vorm: "schild", patroon: "kwart", kleuren: ["#FF6F91", "#2E2E2E"] } },
    { naam: "Groentehal Vers", logo: { vorm: "rond", patroon: "band", kleuren: ["#4CAF50", "#FFFFFF"] } },
  ],
];

const VOORNAMEN = ["Daan", "Sem", "Lucas", "Milan", "Levi", "Finn", "Bram", "Thijs", "Ruben", "Jesse", "Luuk", "Stijn", "Tim", "Niels", "Koen", "Jasper", "Joris", "Tygo", "Mats", "Jelle", "Rik", "Wout", "Gijs", "Pim", "Mees", "Siem", "Teun", "Floris", "Hidde", "Ivo", "Lars", "Olaf", "Quinten", "Vince", "Yannick", "Mohamed", "Ayoub", "Emre", "Noah", "Sven"];
const ACHTERNAMEN = ["Verhoeven", "Kuijpers", "Smulders", "Van Rooij", "Bekkers", "Hermans", "Van den Broek", "Peeters", "Willems", "Van Lierop", "Martens", "Swinkels", "Coppens", "Van Kessel", "Raaijmakers", "Verbeek", "Aarts", "Habraken", "Van Gerwen", "Donkers", "Manders", "Cuijpers", "Jacobs", "Van Dijk", "Bosmans", "Thijssen", "Hendriks", "Rovers", "Sanders", "Van Hout"];

// ---------- Kleine PNG-maker voor de fictieve logo's (geen extra dependency) ----------

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blok(type: string, data: Buffer): Buffer {
  const lengte = Buffer.alloc(4);
  lengte.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([lengte, td, crc]);
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Een badge van 160×160 (rond of schild) met een patroon in twee kleuren en een donkere rand. */
function logoPng(logo: Logo): Buffer {
  const N = 160;
  const SS = 3; // supersampling voor gladde randen
  const [a, b] = logo.kleuren.map(rgb);
  const rand = [22, 24, 29];
  const binnen = (x: number, y: number, marge: number) => {
    // x, y in 0..1
    if (logo.vorm === "rond") return Math.hypot(x - 0.5, y - 0.5) <= 0.47 - marge;
    const top = 0.06 + marge;
    if (y < top || y > 0.95 - marge) return false;
    if (y < 0.55) return x >= 0.1 + marge && x <= 0.9 - marge;
    // onderkant loopt rond toe naar een punt
    const t = (y - 0.55) / (0.4 - marge);
    const halve = (0.4 - marge) * Math.sqrt(Math.max(0, 1 - t * t));
    return Math.abs(x - 0.5) <= halve;
  };
  const patroon = (x: number, y: number) => {
    switch (logo.patroon) {
      case "strepen": return Math.floor(x * 7) % 2 === 0 ? a : b;
      case "helft": return x < 0.5 ? a : b;
      case "band": return y > 0.38 && y < 0.62 ? b : a;
      case "sjerp": return Math.abs(x - y) < 0.14 ? b : a;
      case "kwart": return (x < 0.5) === (y < 0.5) ? a : b;
      case "ring": return Math.hypot(x - 0.5, y - 0.5) < 0.2 ? b : a;
    }
  };
  const rijen: Buffer[] = [];
  for (let py = 0; py < N; py++) {
    const rij = Buffer.alloc(1 + N * 4);
    for (let px = 0; px < N; px++) {
      let r = 0, g = 0, bl = 0, al = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / N;
          const y = (py + (sy + 0.5) / SS) / N;
          if (!binnen(x, y, 0)) continue;
          const kleur = binnen(x, y, 0.035) ? patroon(x, y) : rand;
          r += kleur[0]; g += kleur[1]; bl += kleur[2]; al += 1;
        }
      }
      const o = 1 + px * 4;
      if (al) {
        rij[o] = Math.round(r / al); rij[o + 1] = Math.round(g / al); rij[o + 2] = Math.round(bl / al);
        rij[o + 3] = Math.round((255 * al) / (SS * SS));
      }
    }
    rijen.push(rij);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(N, 0);
  ihdr.writeUInt32BE(N, 4);
  ihdr[8] = 8; // bitdiepte
  ihdr[9] = 6; // RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), blok("IHDR", ihdr), blok("IDAT", deflateSync(Buffer.concat(rijen))), blok("IEND", Buffer.alloc(0))]);
}

async function uploadLogo(pad: string, logo: Logo): Promise<string> {
  const opslag = db.storage.from("logo");
  ok(await opslag.upload(pad, logoPng(logo), { contentType: "image/png", upsert: true }), `upload ${pad}`);
  return opslag.getPublicUrl(pad).data.publicUrl;
}

// ---------- Opbouw ----------

async function verwijderDemo(id: string) {
  const { data } = await db.storage.from("logo").list(id, { limit: 1000 });
  if (data?.length) await db.storage.from("logo").remove(data.map((f) => `${id}/${f.name}`));
  ok(await db.from("organisatie").delete().eq("id", id), "demo verwijderen");
}

async function main() {
  const opnieuw = process.argv.includes("--opnieuw");
  const { data: bestaand, error: zoekFout } = await db.from("organisatie").select("id").eq("slug", SLUG).maybeSingle();
  if (zoekFout) throw new Error(`zoeken: ${zoekFout.message}`);
  if (bestaand && !opnieuw) {
    console.log(`De organisatie "${SLUG}" bestaat al; er is niets veranderd. Gebruik --opnieuw om hem opnieuw op te bouwen.`);
    return;
  }
  if (bestaand) {
    console.log(`"${SLUG}" bestaat al: verwijderen en opnieuw opbouwen.`);
    await verwijderDemo(bestaand.id);
  }

  console.log("Organisatie, locatie, velden");
  const org = ok(await db.from("organisatie").insert({ naam: CLUB.naam, slug: SLUG }).select("id").single(), "organisatie");
  const O = { organisatie_id: org.id };
  try {
    ok(await db.from("organisatie").update({ logo_url: await uploadLogo(`${org.id}/logo-demo.png`, CLUB.logo) }).eq("id", org.id), "clublogo");
    const locatie = ok(await db.from("locatie").insert({ ...O, naam: "Sporthal Het Middelpunt", plaats: "Demostad" }).select("id").single(), "locatie");
    const velden = ok(
      await db.from("veld").insert([1, 2].map((n) => ({ ...O, locatie_id: locatie.id, naam: `Veld ${n}`, volgorde: n }))).select("id, naam"),
      "velden",
    ).sort((a, b) => a.naam.localeCompare(b.naam));

    const seizoen = ok(await db.from("seizoen").insert({ ...O, naam: "2026-27", status: "actief", startdatum: "2026-10-06", einddatum: "2027-04-30" }).select("id").single(), "seizoen");
    ok(
      await db.from("speelmoment").insert({ ...O, seizoen_id: seizoen.id, weekdag: 2, starttijden: ["19:00", "19:50", "20:40", "21:30"], velden: velden.map((v) => v.id) }),
      "speelmoment",
    );

    console.log("Teams, logo's, spelers en selecties");
    const teamIds: string[][] = [];
    const spelersVan = new Map<string, string[]>();
    for (const klasse of TEAMS) {
      const ids: string[] = [];
      for (const t of klasse) {
        const team = ok(await db.from("team").insert({ ...O, naam: t.naam }).select("id").single(), "team");
        ok(await db.from("team").update({ foto_url: await uploadLogo(`${org.id}/team-${team.id}.png`, t.logo), foto_toestemming: true }).eq("id", team.id), "teamlogo");
        const nummers = [...new Set(Array.from({ length: 20 }, () => 1 + Math.floor(kans() * 30)))].slice(0, 8);
        const spelers = ok(
          await db
            .from("speler")
            .insert(nummers.map((nr) => ({ ...O, naam: `${kies(VOORNAMEN)} ${kies(ACHTERNAMEN)}`, rugnummer: nr })))
            .select("id"),
          "spelers",
        );
        ok(await db.from("selectie").insert(spelers.map((s) => ({ ...O, seizoen_id: seizoen.id, team_id: team.id, speler_id: s.id }))), "selectie");
        spelersVan.set(team.id, spelers.map((s) => s.id));
        ids.push(team.id);
      }
      teamIds.push(ids);
    }

    // Beker eerst aanmaken: de competitie slaat de bekeravonden over.
    console.log("Beker (poules → knockout)");
    const beker = ok(await db.from("onderdeel").insert({ ...O, seizoen_id: seizoen.id, naam: "Beker", vorm: "toernooi", volgorde: 1 }).select("id").single(), "beker");
    const bekerOpzet = bouwStructuur({ sjabloon: "poules_knockouts", poules: 4, knockouts: [{ naam: "Beker", van: 1, tot: 2 }] });
    if (!bekerOpzet.structuur) throw new Error(bekerOpzet.fout);
    klaar(await maakToernooi(db, org.id, beker.id, bekerOpzet.structuur), "opzet beker");
    const bekerFasen = ok(await db.from("fase").select("id, type, poule (id, volgorde), bracket (id)").eq("onderdeel_id", beker.id).order("volgorde"), "bekerfasen");
    const [groep, knockout] = bekerFasen;
    const bekerDagen = ["2026-10-27", "2026-11-17", "2026-12-08"];
    ok(await db.from("fase").update({ regelset: { planning: { schema: "data", datums: bekerDagen, zonder: [], geen_competitie: true } } }).eq("id", groep.id), "speelschema beker");
    // Elke poule: één team uit elke klasse-helft, zodat de klassen gemengd zijn.
    const poules = [...groep.poule].sort((a, b) => a.volgorde - b.volgorde);
    const alleTeams = [...teamIds[0], ...teamIds[1]];
    ok(
      await db.from("inschrijving").insert(alleTeams.map((team_id, i) => ({ ...O, poule_id: poules[i % 4].id, team_id }))),
      "inschrijving beker",
    );

    console.log("Competitie (2 klassen, heen en terug)");
    const comp = ok(await db.from("onderdeel").insert({ ...O, seizoen_id: seizoen.id, naam: "Competitie", vorm: "competitie", volgorde: 0 }).select("id").single(), "competitie");
    const compOpzet = bouwStructuur({ sjabloon: "competitie", poules: 2, keer: 2, knockouts: [] });
    if (!compOpzet.structuur) throw new Error(compOpzet.fout);
    klaar(await maakToernooi(db, org.id, comp.id, compOpzet.structuur), "opzet competitie");
    const compFase = ok(await db.from("fase").select("id, regelset, poule (id, volgorde)").eq("onderdeel_id", comp.id).single(), "competitiefase");
    const kerst = ["2026-12-29"];
    ok(
      await db
        .from("fase")
        .update({ regelset: { ...(compFase.regelset as object), planning: { schema: "wekelijks", begindatum: "2026-10-06", zonder: kerst, datums: [], geen_competitie: true } } })
        .eq("id", compFase.id),
      "speelschema competitie",
    );
    const klassen = [...compFase.poule].sort((a, b) => a.volgorde - b.volgorde);
    ok(
      await db.from("inschrijving").insert(teamIds.flatMap((ids, k) => ids.map((team_id) => ({ ...O, poule_id: klassen[k].id, team_id })))),
      "inschrijving competitie",
    );

    console.log("Programma's genereren en publiceren");
    const c = await genereerProgramma(db, org.id, compFase.id, { van: "2026-10-06", zonder: kerst });
    klaar(c, "competitie");
    const g = await genereerProgramma(db, org.id, groep.id, { datums: bekerDagen });
    klaar(g, "bekerpoules");
    if (c.nietGepland || g.nietGepland) throw new Error("Niet alle wedstrijden zijn ingepland.");
    ok(await db.from("wedstrijd").update({ status: "gepland" }).in("fase_id", [compFase.id, groep.id]).eq("status", "concept"), "publiceren");

    console.log("Gespeelde wedstrijden (tot vandaag)");
    await speel([compFase.id, groep.id], spelersVan, O.organisatie_id);

    console.log("Doorstroming beker → knockout");
    klaar(await voerDoorstromingUit(db, org.id, groep.id, { ookMetOpenWedstrijden: false }), "doorstroming");
    const bracketId = knockout.bracket[0].id;
    klaar(await planKnockoutRondes(db, bracketId, new Map([[1, "2027-02-09"], [2, "2027-03-09"], [3, "2027-03-09"]])), "knockout inplannen");
    ok(await db.from("wedstrijd").update({ status: "gepland" }).eq("fase_id", knockout.id).eq("status", "concept"), "knockout publiceren");

    console.log("Nieuws en historie");
    ok(
      await db.from("nieuws").insert([
        { ...O, titel: "Beker: loting kwartfinales bekend", datum: "2026-12-10", inhoud: "De poulefase van de beker zit erop. De kwartfinales worden op dinsdag 9 februari gespeeld." },
        { ...O, titel: "Programma: geen wedstrijden op 29 december", datum: "2026-12-15", inhoud: "Tussen kerst en oud en nieuw ligt de competitie stil. Op 5 januari gaan we verder." },
      ]),
      "nieuws",
    );
    ok(
      await db.from("historie_eindstand").insert(
        TEAMS[0].slice(0, 5).map((t, i) => ({ ...O, seizoen_naam: "2025-26", onderdeel_naam: "1e klasse", positie: i + 1, team_naam: t.naam, gespeeld: 14, punten: 32 - i * 4 })),
      ),
      "historie eindstand",
    );
    ok(await db.from("historie_bekerwinnaar").insert({ ...O, seizoen_naam: "2025-26", beker_naam: "Beker", winnaar_team_naam: "Sportcafé Het Doel", finalist_team_naam: "Dynamo Demostad", uitslag: "4-3" }), "historie beker");
    ok(await db.from("historie_topscorer").insert({ ...O, seizoen_naam: "2025-26", onderdeel_naam: "Competitie", speler_naam: "Bram Swinkels", team_naam: "Café De Kromme Hoek", doelpunten: 27 }), "historie topscorer");
  } catch (e) {
    console.error("Mislukt; de half aangemaakte demo wordt opgeruimd.");
    await verwijderDemo(org.id);
    throw e;
  }

  const tel = async (t: "team" | "speler" | "wedstrijd") => (await db.from(t).select("id", { count: "exact", head: true }).eq("organisatie_id", org.id)).count;
  const { count: gespeeld } = await db.from("wedstrijd").select("id", { count: "exact", head: true }).eq("organisatie_id", org.id).eq("status", "bevestigd");
  console.log(`Klaar: ${await tel("team")} teams, ${await tel("speler")} spelers, ${await tel("wedstrijd")} wedstrijden (${gespeeld} gespeeld).`);
}

/** Alle wedstrijden vóór vandaag krijgen doelpunten en kaarten en worden bevestigd; één wedstrijd is uitgesteld. */
async function speel(faseIds: string[], spelersVan: Map<string, string[]>, organisatieId: string) {
  const wedstrijden = ok(
    await db.from("wedstrijd").select("id, datum, thuis_team_id, uit_team_id").in("fase_id", faseIds).lt("datum", VANDAAG).order("datum").order("starttijd"),
    "gespeelde wedstrijden",
  );
  // De laatste competitieavond vóór vandaag: één wedstrijd uitgesteld (laat zien hoe dat eruitziet).
  const uitgesteld = wedstrijden.findLast((w) => w.datum! < VANDAAG)?.id;
  const events: Database["public"]["Tables"]["wedstrijd_event"]["Insert"][] = [];
  const bevestig: string[] = [];
  for (const w of wedstrijden) {
    if (w.id === uitgesteld) continue;
    for (const [team, aantal] of [[w.thuis_team_id!, doelpunten()], [w.uit_team_id!, doelpunten()]] as const) {
      const spelers = spelersVan.get(team)!;
      for (let i = 0; i < aantal; i++) {
        // De eerste spelers scoren vaker (zo is er een duidelijke topscorer).
        const speler = spelers[Math.floor(kans() ** 2 * spelers.length)];
        events.push({ organisatie_id: organisatieId, wedstrijd_id: w.id, type: "doelpunt", team_id: team, speler_id: speler, minuut: 1 + Math.floor(kans() * 40) });
      }
      const r = kans();
      const kaart = r < 0.25 ? "geel" : r < 0.33 ? "groen" : r < 0.35 ? "rood" : null;
      if (kaart) events.push({ organisatie_id: organisatieId, wedstrijd_id: w.id, type: kaart, team_id: team, speler_id: kies(spelers), minuut: 1 + Math.floor(kans() * 40) });
    }
    bevestig.push(w.id);
  }
  for (let i = 0; i < events.length; i += 500) ok(await db.from("wedstrijd_event").insert(events.slice(i, i + 500)), "events");
  for (let i = 0; i < bevestig.length; i += 100) ok(await db.from("wedstrijd").update({ status: "bevestigd" }).in("id", bevestig.slice(i, i + 100)), "bevestigen");
  if (uitgesteld) ok(await db.from("wedstrijd").update({ status: "uitgesteld" }).eq("id", uitgesteld), "uitgesteld");
  console.log(`  ${bevestig.length} wedstrijden bevestigd, ${events.length} events${uitgesteld ? ", 1 uitgesteld" : ""}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

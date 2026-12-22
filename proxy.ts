// Ververst de Supabase-sessie bij elk verzoek, zodat server components een
// geldige sessie zien. Autorisatie gebeurt in de pagina's en via RLS, niet hier.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { bezoekCookie, COOKIE_DUUR, publiekeClub, telBezoek } from "./lib/bezoek";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Ververst zo nodig het token (en schrijft via setAll de nieuwe cookies).
  await supabase.auth.getClaims();

  // Favoriet team: bezoeken aan de publieke pagina's van een club tellen per kalenderdag
  // (functionele cookie; de popover verschijnt bij het 3e bezoek, zie lib/bezoek.ts).
  const club = request.method === "GET" ? publiekeClub(request.nextUrl.pathname) : null;
  if (club && !request.headers.has("next-action") && request.headers.get("purpose") !== "prefetch" && !request.headers.has("next-router-prefetch")) {
    const vandaag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
    const nieuw = telBezoek(request.cookies.get(bezoekCookie(club))?.value, vandaag);
    if (nieuw) {
      // Ook op het verzoek zetten, zodat de pagina dit bezoek al meetelt.
      request.cookies.set(bezoekCookie(club), nieuw);
      const vervolg = NextResponse.next({ request });
      response.cookies.getAll().forEach((c) => vervolg.cookies.set(c));
      response.headers.forEach((waarde, sleutel) => {
        if (sleutel !== "set-cookie" && !sleutel.startsWith("x-middleware")) vervolg.headers.set(sleutel, waarde);
      });
      response = vervolg;
      response.cookies.set(bezoekCookie(club), nieuw, { maxAge: COOKIE_DUUR, sameSite: "lax", path: "/" });
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

import { describe, expect, it } from "vitest";
import { leesBezoek, moetVragen, publiekeClub, telBezoek } from "@/lib/bezoek";

describe("bezoek tellen per kalenderdag", () => {
  it("eerste bezoek", () => expect(telBezoek(undefined, "2026-12-22")).toBe("1|2026-12-22"));
  it("zelfde dag telt niet opnieuw", () => expect(telBezoek("1|2026-12-22", "2026-12-22")).toBeNull());
  it("volgende dag telt", () => expect(telBezoek("2|2026-12-20", "2026-12-22")).toBe("3|2026-12-22"));
  it("ongeldige waarde begint opnieuw", () => expect(telBezoek("rommel", "2026-12-22")).toBe("1|2026-12-22"));
  it("lezen", () => expect(leesBezoek("3|2026-12-22")).toEqual({ aantal: 3, dag: "2026-12-22" }));
});

describe("popover favoriet team", () => {
  it("niet bij het 2e bezoek", () => expect(moetVragen({ bezoek: "2|2026-12-22", favoriet: undefined, gevraagd: undefined })).toBe(false));
  it("wel bij het 3e bezoek", () => expect(moetVragen({ bezoek: "3|2026-12-22", favoriet: undefined, gevraagd: undefined })).toBe(true));
  it("niet als er al een favoriet is", () => expect(moetVragen({ bezoek: "5|2026-12-22", favoriet: "x", gevraagd: undefined })).toBe(false));
  it("nooit meer na tonen of wegklikken", () => expect(moetVragen({ bezoek: "9|2026-12-22", favoriet: undefined, gevraagd: "1" })).toBe(false));
});

describe("welke paden tellen als bezoek", () => {
  it("publieke clubpagina's", () => {
    expect(publiekeClub("/demo")).toBe("demo");
    expect(publiekeClub("/demo/stand")).toBe("demo");
    expect(publiekeClub("/wac-gemert/teams/123")).toBe("wac-gemert");
  });
  it("beheer, scheidsrechter en aanvoerder niet", () => {
    expect(publiekeClub("/demo/beheer")).toBeNull();
    expect(publiekeClub("/demo/scheidsrechter")).toBeNull();
    expect(publiekeClub("/demo/aanvoerder/x")).toBeNull();
  });
  it("platformpagina's niet", () => {
    for (const p of ["/", "/login", "/platform", "/auth/confirm", "/s/abc", "/api/health"]) expect(publiekeClub(p)).toBeNull();
  });
});

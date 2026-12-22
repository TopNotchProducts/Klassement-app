import type { MetadataRoute } from "next";
import { MERK } from "@/lib/merk";

/** PWA-manifest: Klassement als app op het beginscherm (nachtblauwe tegel, docs/huisstijl.md). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Klassement",
    short_name: "Klassement",
    description: "Programma, uitslagen en standen van je competitie",
    start_url: "/",
    display: "standalone",
    background_color: MERK.nacht,
    theme_color: MERK.nacht,
    icons: [
      { src: "/icons/icoon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icoon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icoon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

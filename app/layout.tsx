import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Barlow_Semi_Condensed, Inter } from "next/font/google";
import { KLASSEMENT } from "@/lib/clubkleur";
import "./globals.css";

// Huisstijl: Inter voor tekst en UI, Barlow Semi Condensed voor koppen en cijfers (docs/huisstijl.md).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Semi_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Klassement", template: "%s · Klassement" },
  description: "Competitiebeheer voor clubs",
  applicationName: "Klassement",
};

export const viewport: Viewport = {
  themeColor: KLASSEMENT.nacht,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className={`${inter.variable} ${barlow.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {/* Cache Components: alles wat sessie- of requestdata leest, staat binnen deze grens. */}
        <Suspense fallback={<p className="p-6 text-leisteen">Laden…</p>}>{children}</Suspense>
      </body>
    </html>
  );
}

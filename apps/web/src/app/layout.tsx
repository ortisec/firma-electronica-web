import type { Metadata, Viewport } from "next";

import { displayFont, monoFont, sansFont } from "./fonts";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const description =
  "Suba un PDF, coloque su firma en el lugar exacto y conserve la constancia de cada cambio.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Firma Electrónica — Firme en el lugar exacto",
    template: "%s · Firma Electrónica",
  },
  description,
  applicationName: "Firma Electrónica",
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Firma Electrónica",
    title: "Firma Electrónica — Firme en el lugar exacto",
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: "Firma Electrónica — Firme en el lugar exacto",
    description,
  },
};

export const viewport: Viewport = {
  themeColor: "#f8f5ed",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${sansFont.variable} ${displayFont.variable} ${monoFont.variable}`}
    >
      <body className="min-h-dvh bg-paper text-ink antialiased">
        <a
          href="#contenido"
          className="sr-only rounded-[3px] bg-ink px-4 py-2 text-sm font-medium text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}

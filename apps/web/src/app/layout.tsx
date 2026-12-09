import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Firma Electrónica — Firme en el lugar exacto",
    template: "%s · Firma Electrónica",
  },
  description:
    "Suba un PDF, coloque su firma en el lugar exacto y conserve evidencia de cada cambio.",
  applicationName: "Firma Electrónica",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-paper text-ink antialiased">{children}</body>
    </html>
  );
}

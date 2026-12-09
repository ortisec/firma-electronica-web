import localFont from "next/font/local";

export const displayFont = localFont({
  src: [
    { path: "./fonts/fraunces-latin.woff2", weight: "300 700", style: "normal" },
    { path: "./fonts/fraunces-latin-italic.woff2", weight: "300 700", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const sansFont = localFont({
  src: "./fonts/instrument-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-instrument",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "sans-serif"],
});

export const monoFont = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 600",
  variable: "--font-jetbrains",
  display: "swap",
  fallback: ["ui-monospace", "Cascadia Mono", "Consolas", "monospace"],
});

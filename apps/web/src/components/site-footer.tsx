import Link from "next/link";

import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <Logo />
        <div className="flex flex-col gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ash sm:items-end">
          <span>Firma electrónica simple · 2026</span>
          <div className="flex gap-5">
            <Link href="/documents" className="hover:text-ink">
              Documentos
            </Link>
            <a
              href="https://github.com/ortisec/firma-electronica-web"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink"
            >
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

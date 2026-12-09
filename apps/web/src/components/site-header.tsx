import Link from "next/link";

import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function SiteHeader({ active }: { active?: "documents" | "signatures" }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" aria-label="Firma Electrónica, inicio">
          <Logo />
        </Link>

        <nav className="flex items-center gap-6">
          <div className="hidden items-center gap-7 text-sm text-ash sm:flex">
            <Link href="#pasos" className="transition-colors hover:text-ink">
              Cómo funciona
            </Link>
            <Link href="#evidencia" className="transition-colors hover:text-ink">
              Evidencia
            </Link>
            <Link
              href="/documents"
              aria-current={active === "documents" ? "page" : undefined}
              className={cn(
                "transition-colors hover:text-ink",
                active === "documents" && "text-ink",
              )}
            >
              Documentos
            </Link>
            <Link
              href="/signatures"
              aria-current={active === "signatures" ? "page" : undefined}
              className={cn(
                "transition-colors hover:text-ink",
                active === "signatures" && "text-ink",
              )}
            >
              Firmas
            </Link>
          </div>
          <Link
            href="/documents"
            className={buttonClasses({ size: "md", className: "h-9 px-4 text-xs" })}
          >
            Abrir panel
          </Link>
        </nav>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { CloseIcon, MenuIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const links = [
  { href: "/#como-funciona", label: "Cómo funciona", match: null },
  { href: "/#evidencia", label: "Evidencia", match: null },
  { href: "/documents", label: "Documentos", match: "documents" },
  { href: "/signatures", label: "Firmas", match: "signatures" },
] as const;

export function SiteHeader({ active }: { active?: "documents" | "signatures" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const current =
    active ??
    (pathname.startsWith("/documents")
      ? "documents"
      : pathname.startsWith("/signatures")
        ? "signatures"
        : undefined);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-6 px-5 sm:px-6">
        <Link href="/" aria-label="Firma Electrónica, inicio" className="shrink-0">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Principal">
          {links.map((link) => {
            const isActive = Boolean(link.match && link.match === current);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative rounded-[3px] px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "font-medium text-ink"
                    : "text-ash hover:bg-wash hover:text-ink",
                )}
              >
                {link.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-seal"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/documents"
            className={buttonClasses({ size: "sm", className: "hidden sm:inline-flex" })}
          >
            Abrir panel
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            className="grid size-9 cursor-pointer place-items-center rounded-[3px] border border-line-strong text-ink transition-colors hover:bg-wash md:hidden"
          >
            {open ? <CloseIcon className="size-5" /> : <MenuIcon className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-nav" className="border-t border-line bg-paper md:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-4" aria-label="Móvil">
            {links.map((link) => {
              const isActive = Boolean(link.match && link.match === current);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "rounded-[3px] px-3 py-2.5 text-sm transition-colors",
                    isActive
                      ? "bg-wash font-medium text-ink"
                      : "text-ash hover:bg-wash hover:text-ink",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/documents"
              onClick={() => setOpen(false)}
              className={buttonClasses({ size: "md", className: "mt-2 w-full" })}
            >
              Abrir panel
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}

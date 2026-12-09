import Link from "next/link";

import { Logo } from "@/components/logo";
import { SignatureRule } from "@/components/rule";

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <SignatureRule />
        <div className="mt-8 flex flex-col gap-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ash">
              Firma electrónica simple, con la posición exacta y la constancia de
              cada cambio.
            </p>
          </div>

          <div className="flex gap-12 text-sm">
            <div>
              <p className="font-medium">Producto</p>
              <ul className="mt-3 space-y-2 text-ash">
                <li>
                  <Link href="/documents" className="transition-colors hover:text-ink">
                    Documentos
                  </Link>
                </li>
                <li>
                  <Link href="/signatures" className="transition-colors hover:text-ink">
                    Firmas
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#como-funciona"
                    className="transition-colors hover:text-ink"
                  >
                    Cómo funciona
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="font-medium">Recursos</p>
              <ul className="mt-3 space-y-2 text-ash">
                <li>
                  <a
                    href="https://github.com/ortisec/firma-electronica-web"
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-ink"
                  >
                    GitHub
                  </a>
                </li>
                <li>
                  <Link href="/#evidencia" className="transition-colors hover:text-ink">
                    Evidencia
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-1.5 border-t border-line pt-5 text-xs text-ash sm:flex-row sm:items-center sm:justify-between">
          <p>Firma electrónica simple, 2026</p>
          <p>Diseñado para firmar sin fricción.</p>
        </div>
      </div>
    </footer>
  );
}

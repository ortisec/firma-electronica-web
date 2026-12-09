import Link from "next/link";

import { ArrowLeft } from "@/components/icons";
import { SectionMark } from "@/components/rule";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main id="contenido" tabIndex={-1} className="flex flex-1 items-center justify-center px-5 py-24">
        <div className="w-full max-w-md text-center">
          <SectionMark className="justify-center">Página no encontrada</SectionMark>
          <h1 className="mt-4 text-4xl font-semibold">No encontramos esta página.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ash">
            Puede que el enlace haya cambiado o que la página ya no exista.
          </p>
          <Link href="/" className={buttonClasses({ className: "mt-7" })}>
            <ArrowLeft className="size-4" />
            Volver al inicio
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

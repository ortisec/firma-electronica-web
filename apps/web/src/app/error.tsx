"use client";

import { useEffect } from "react";

import { AlertIcon, RefreshIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      id="contenido"
      tabIndex={-1}
      className="flex min-h-dvh flex-col items-center justify-center bg-paper px-5 py-24 text-center"
    >
      <span className="grid size-12 place-items-center rounded-full border border-seal/35 bg-seal-wash text-seal">
        <AlertIcon className="size-5" />
      </span>
      <h1 className="mt-5 text-3xl font-semibold">Algo salió mal.</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ash">
        No pudimos completar esta acción. Puede intentarlo de nuevo; si el problema
        continúa, recargue la página.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className={buttonClasses()}>
          <RefreshIcon className="size-4" />
          Reintentar
        </button>
        <a href="/" className={buttonClasses({ variant: "secondary" })}>
          Volver al inicio
        </a>
      </div>
    </main>
  );
}

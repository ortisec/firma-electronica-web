import { CheckIcon, FileIcon, MoveIcon } from "@/components/icons";

function Ruler() {
  return (
    <div aria-hidden="true" className="flex items-end justify-between px-1">
      {Array.from({ length: 45 }, (_, index) => (
        <span
          key={index}
          className={
            index % 5 === 0 ? "h-2.5 w-px bg-line-strong" : "h-1.5 w-px bg-line"
          }
        />
      ))}
    </div>
  );
}

export function HeroPreview() {
  return (
    <div className="relative" aria-hidden="true">
      <div
        aria-hidden="true"
        className="absolute inset-x-5 -bottom-3 top-8 rounded-[6px] border border-line bg-wash"
      />

      <div className="relative overflow-hidden rounded-[5px] border border-line-strong bg-paper shadow-[0_24px_60px_-34px_rgba(22,36,44,0.5)]">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-wash/50 px-4 py-2.5">
          <span className="flex min-w-0 items-center gap-2 text-[11px] text-ash">
            <FileIcon className="size-3.5 shrink-0" />
            <span className="truncate">contrato-servicios.pdf</span>
          </span>
          <span className="font-mono text-[10px] tabular-nums text-ash">1 / 3</span>
        </div>

        <div className="border-b border-line bg-wash/30 px-4 py-1.5">
          <Ruler />
        </div>

        <div className="relative p-4 sm:p-6">
          <div className="rounded-[2px] border border-line bg-white px-5 py-6 sm:px-6">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <p className="font-display text-[15px] font-semibold leading-none">
                  Ríos &amp; Asociados
                </p>
                <p className="mt-1.5 text-[9px] text-ash">
                  Servicios legales y notariales
                </p>
              </div>
              <span className="font-mono text-[9px] text-ash">N.º 0241</span>
            </div>

            <p className="mt-5 font-display text-[13px] font-medium leading-snug text-ink">
              Contrato de prestación de servicios
            </p>
            <p className="mt-2.5 text-[9px] leading-[1.75] text-ash">
              Entre las partes, Ríos &amp; Asociados y María Fernanda Ríos, se acuerda
              la prestación de los servicios descritos en el anexo I, con una vigencia
              de doce meses desde la fecha de suscripción.
            </p>

            <div className="mt-5 grid grid-cols-[0.85fr_1.15fr] gap-4">
              <div>
                <p className="text-[9px] text-ash">Parte firmante</p>
                <p className="mt-1 text-[10px] font-medium leading-snug">
                  María Fernanda Ríos
                </p>
                <p className="mt-0.5 font-mono text-[8px] text-ash">
                  09 · 12 · 2026
                </p>
              </div>

              <div className="relative rounded-[2px] border border-dashed border-seal/60 bg-seal-wash/40 p-2.5">
                <span className="absolute -top-2.5 left-1.5 inline-flex items-center gap-1 rounded-[2px] bg-ink px-1.5 py-0.5 text-[8px] font-medium text-paper">
                  <MoveIcon className="size-2.5" />
                  Su firma
                </span>

                {[
                  "-top-1 -left-1",
                  "-top-1 -right-1",
                  "-bottom-1 -left-1",
                  "-bottom-1 -right-1",
                ].map((position) => (
                  <span
                    key={position}
                    aria-hidden="true"
                    className={`absolute size-1.5 border border-seal bg-paper ${position}`}
                  />
                ))}

                <svg
                  viewBox="0 0 240 80"
                  className="h-11 w-full text-ink"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path
                    className="ink-stroke"
                    d="M12 60c17-29 28-43 34-41 7 2-6 32-2 39 3 6 13-8 19-18 7-11 12-15 15-11 4 5-4 19 0 23 4 4 12-3 18-10 8-9 13-12 17-8"
                  />
                </svg>
                <p className="mt-1 border-t border-seal/30 pt-1 text-center text-[8px] text-ash">
                  Firma de la parte
                </p>
              </div>
            </div>
          </div>

          <div
            className="seal-press pointer-events-none absolute -bottom-1 right-6 grid size-[74px] -rotate-[9deg] place-items-center rounded-full border-2 border-seal/80 bg-paper/95 text-seal shadow-[0_6px_16px_-8px_rgba(158,61,46,0.55)]"
            aria-hidden="true"
          >
            <span className="grid size-[60px] place-items-center rounded-full border border-seal/55 text-center leading-none">
              <span>
                <CheckIcon className="mx-auto size-4" />
                <span className="mt-1 block font-display text-[10px] font-semibold italic">
                  Firmado
                </span>
              </span>
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-ash">
        <MoveIcon className="size-3.5 text-seal" />
        Arrastre, gire y ajuste. La posición queda guardada.
      </div>
    </div>
  );
}

import { MoveIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

function TextLine({ className }: { className?: string }) {
  return <div className={cn("h-1.5 bg-mist", className)} />;
}

export function HeroPreview() {
  return (
    <div className="relative">
      <div className="flex items-center justify-between border border-b-0 border-line bg-mist px-4 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ash">
          Vista previa
        </span>
        <span className="font-mono text-[10px] tabular-nums text-ash">1 / 3</span>
      </div>

      <div className="border border-line bg-white p-6 sm:p-9">
        <div className="mx-auto max-w-[330px]">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.16em]">
              Contrato de servicios
            </span>
            <span className="font-mono text-[9px] text-ash">N.º 0241</span>
          </div>

          <div className="mt-6 space-y-2.5">
            <TextLine className="w-11/12" />
            <TextLine className="w-full" />
            <TextLine className="w-4/5" />
          </div>

          <div className="mt-8 grid grid-cols-[1fr_1.1fr] gap-5">
            <div>
              <div className="h-px bg-line" />
              <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                Nombre
              </p>
              <p className="mt-1 text-[10px]">María Fernanda Ríos</p>
              <p className="mt-0.5 font-mono text-[8px] text-ash">09 · 12 · 2026</p>
            </div>

            <div className="relative border border-dashed border-ink/35 bg-paper p-2">
              {[
                "-top-1 -left-1",
                "-top-1 -right-1",
                "-bottom-1 -left-1",
                "-bottom-1 -right-1",
              ].map((position) => (
                <span
                  key={position}
                  className={cn(
                    "absolute size-2 border border-ink bg-white",
                    position,
                  )}
                />
              ))}
              <svg
                viewBox="0 0 240 80"
                className="h-12 w-full text-ink"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 60c17-29 28-43 34-41 7 2-6 32-2 39 3 6 13-8 19-18 7-11 12-15 15-11 4 5-4 19 0 23 4 4 12-3 18-10 8-9 13-12 17-8" />
              </svg>
              <p className="text-center font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                Firma
              </p>
            </div>
          </div>

          <div className="mt-8 space-y-2.5">
            <TextLine className="w-full" />
            <TextLine className="w-10/12" />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
        <MoveIcon className="size-3.5" />
        Arrastrar · Redimensionar
      </div>
    </div>
  );
}

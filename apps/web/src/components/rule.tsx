import { cn } from "@/lib/cn";

/** Marca de sección: un punto de lacre y una etiqueta en caja baja. */
export function SectionMark({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("flex items-center gap-2 text-xs font-medium text-ash", className)}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-seal" />
      {children}
    </p>
  );
}

/** Línea de firma: el recurso estructural que separa las secciones. */
export function SignatureRule({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex items-center gap-2.5", className)}>
      <span className="text-[13px] leading-none text-seal">×</span>
      <span className="h-px flex-1 bg-line-strong" />
      <span className="size-1 rounded-full bg-line-strong" />
    </div>
  );
}

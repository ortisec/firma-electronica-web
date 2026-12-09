import { SignatureIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-9 place-items-center bg-ink text-paper">
        <SignatureIcon className="size-5" />
      </span>
      <span className="leading-none">
        <span className="block text-[15px] font-semibold tracking-tight">Firma</span>
        <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.22em] text-ash">
          electrónica
        </span>
      </span>
    </span>
  );
}

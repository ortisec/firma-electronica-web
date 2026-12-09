import { SignatureIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <span className="relative grid size-10 place-items-center rounded-[4px] bg-ink text-paper shadow-[0_1px_0_rgba(22,36,44,0.18)]">
        <SignatureIcon className="size-6" />
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 size-2.5 rounded-full bg-seal ring-2 ring-paper"
        />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[20px] font-semibold tracking-[-0.01em]">
          Firma
        </span>
        <span className="mt-1 block text-[11px] leading-none text-ash">
          electrónica
        </span>
      </span>
    </span>
  );
}

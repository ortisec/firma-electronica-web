import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

type Variant = "primary" | "seal" | "secondary" | "ghost" | "onDark";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[3px] border font-medium " +
  "transition-[background-color,border-color,color,box-shadow] duration-150 " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-45";

const variants: Record<Variant, string> = {
  primary: "border-ink bg-ink text-paper hover:border-graphite hover:bg-graphite",
  seal: "border-seal bg-seal text-paper hover:border-seal-deep hover:bg-seal-deep",
  secondary:
    "border-line-strong bg-transparent text-ink hover:border-ink hover:bg-wash",
  ghost: "border-transparent bg-transparent text-ash hover:bg-wash hover:text-ink",
  onDark:
    "border-paper/35 bg-transparent text-paper hover:border-paper/60 hover:bg-paper/10",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-10 px-4.5 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
} = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses({ variant, size, className })} {...props} />;
}

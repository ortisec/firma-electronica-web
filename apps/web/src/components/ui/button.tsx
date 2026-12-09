import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-none border text-sm font-medium " +
  "transition-colors disabled:pointer-events-none disabled:opacity-40";

const variants: Record<Variant, string> = {
  primary: "border-ink bg-ink text-paper hover:border-graphite hover:bg-graphite",
  secondary: "border-ink bg-paper text-ink hover:bg-mist",
  ghost: "border-transparent bg-transparent text-ink hover:bg-mist",
};

const sizes: Record<Size, string> = {
  md: "h-10 px-5",
  lg: "h-12 px-7 text-[15px]",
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

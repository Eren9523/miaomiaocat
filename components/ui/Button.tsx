import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "teal";

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-[#986d36] bg-[#986d36] text-white shadow-none hover:bg-[#805827]",
  secondary:
    "border-[#dfc9ac] bg-[#fffdf8] text-[#765638] shadow-none hover:bg-[#faf2e5]",
  ghost: "border-transparent bg-transparent text-[#8b684b] shadow-none",
  danger:
    "border-[#e6c6bb] bg-[#fff5ef] text-[#a54432] shadow-none",
  teal: "border-[#426c61] bg-[#426c61] text-white shadow-none",
};

const base =
  "tap-surface inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-5 py-3 text-center text-sm font-bold transition active:translate-y-1 active:shadow-none disabled:pointer-events-none disabled:opacity-60";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(base, variants[variant], className)}
      type={type}
      {...props}
    />
  );
}

type ButtonLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  children: ReactNode;
  href: string;
  variant?: ButtonVariant;
};

export function ButtonLink({
  className,
  variant = "primary",
  href,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={cn(base, variants[variant], className)}
      href={href}
      {...props}
    />
  );
}

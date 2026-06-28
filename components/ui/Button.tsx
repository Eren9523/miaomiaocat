import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "teal";

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-[#d08924] bg-[#f3ad45] text-white shadow-[0_8px_0_#b87925] hover:-translate-y-0.5 hover:bg-[#f1a12d]",
  secondary:
    "border-[#e2c9a9] bg-[#fffaf1] text-[#6f4b32] shadow-[0_6px_0_#e5cfb1] hover:bg-white",
  ghost: "border-transparent bg-transparent text-[#8b684b] shadow-none",
  danger:
    "border-[#f3a59b] bg-[#fff1ef] text-[#cf3d31] shadow-[0_5px_0_#f2c4bd]",
  teal: "border-[#72ad9f] bg-[#86c5b5] text-white shadow-[0_6px_0_#5f9b8d]",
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

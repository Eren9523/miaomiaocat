import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-[#eadbc5] bg-[#fff7e6] px-3 py-1 text-xs font-bold text-[#8b684b] shadow-[0_6px_18px_rgba(111,75,50,0.06)]",
        className
      )}
      {...props}
    />
  );
}

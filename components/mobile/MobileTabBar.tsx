"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  {
    href: "/",
    label: "首页",
    icon: "M4 11l8-7 8 7 M6 10v9h12v-9",
  },
  {
    href: "/generate",
    label: "模板",
    icon: "M6 3h9l3 3v15H6z M14 3v4h4",
  },
  {
    href: "/koi-pond",
    label: "锦鲤池",
    icon: "M4 12c4-5 12-5 16 0-4 5-12 5-16 0z M17 12l3-2v4z",
  },
  {
    href: "/wish-wall",
    label: "愿望墙",
    icon: "M4 5h16v14H4z M4 9h16 M9 9v10",
  },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#f0e7d6] bg-white/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-md items-stretch justify-around px-2">
        {TABS.map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <Link
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-bold transition-colors",
                active ? "text-[#b9894f]" : "text-[#b0a085]"
              )}
              href={tab.href}
              key={tab.href}
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                <path d={tab.icon} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

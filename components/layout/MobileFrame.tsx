"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { navItems } from "@/data/mock";
import { cn } from "@/lib/utils";

type MobileFrameProps = {
  children: ReactNode;
  bottomNav?: boolean;
};

function isActivePath(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname.startsWith(href);
}

export function MobileFrame({ children, bottomNav = true }: MobileFrameProps) {
  const pathname = usePathname();
  const publicNavItems = navItems.filter((item) => item.href !== "/admin");
  const bottomNavItems = publicNavItems.filter((item) =>
    ["/", "/generate", "/koi-pond", "/wish-wall"].includes(item.href)
  );

  return (
    <div className="app-shell relative min-h-screen overflow-hidden">
      <header className="site-header sticky top-0 z-30 border-b border-[#eadbc5]/65 bg-white/88 backdrop-blur-xl">
        <nav className="mx-auto flex min-h-[72px] w-full max-w-6xl items-center justify-between gap-4 px-4 lg:px-6">
          <Link className="flex min-h-11 items-center gap-3 font-black text-[#2d2a26]" href="/">
            <span className="grid h-12 w-12 overflow-hidden rounded-full border border-white/75 bg-white shadow-[0_10px_28px_rgba(111,75,50,0.14)] ring-1 ring-[#eadbc5]/80">
              <Image
                alt="四六级作文喵庙妙 logo"
                className="h-full w-full object-cover"
                height={96}
                priority
                src="/assets/cat-koi/cat-avatar-logo.png"
                width={96}
              />
            </span>
            <span className="text-base leading-tight tracking-tight lg:text-lg">
              四六级作文
              <br />
              喵庙妙~
            </span>
          </Link>

          <div className="liquid-glass hidden items-center gap-1 rounded-full p-1 text-sm font-bold text-[#6f4b32] md:flex">
            {publicNavItems.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <Link
                  className={cn(
                    "liquid-nav-item tap-surface inline-flex min-h-11 items-center rounded-full px-5 py-2",
                    active ? "is-active" : ""
                  )}
                  href={item.href}
                  key={item.href}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <Link
            className="tap-surface hidden min-h-11 items-center rounded-full border border-[#d08924] bg-[#f3ad45] px-5 py-2 text-sm font-black text-white shadow-[0_7px_0_#b87925] lg:inline-flex"
            href="/generate"
          >
            开始生成
          </Link>

          <div className="flex items-center gap-2 md:hidden">
            {publicNavItems
              .filter((item) => ["/generate", "/koi-pond"].includes(item.href))
              .map((item) => (
                <Link
                  className={cn(
                    "liquid-nav-item tap-surface inline-flex min-h-11 items-center rounded-2xl px-3 py-2 text-xs font-black",
                    isActivePath(pathname, item.href) ? "is-active" : ""
                  )}
                  href={item.href}
                  key={item.href}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </nav>
      </header>

      <div className="site-main relative mx-auto w-full max-w-6xl">
        {children}
      </div>

      {bottomNav ? (
        <nav className="liquid-glass fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto grid max-w-[406px] grid-cols-4 gap-1 rounded-[28px] p-2 md:hidden">
          {bottomNavItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                className={cn(
                  "liquid-nav-item tap-surface flex min-h-[58px] items-center justify-center rounded-3xl text-xs font-black",
                  active ? "is-active" : ""
                )}
                href={item.href}
                key={item.href}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}

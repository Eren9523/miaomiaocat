"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "首页" },
  { href: "/generate", label: "作文定制" },
  { href: "/koi-pond", label: "锦鲤池" },
  { href: "/wish-wall", label: "愿望墙" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function DesktopHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-[#efe7d6]/70 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[74px] w-full max-w-[1280px] items-center justify-between px-8">
        <div className="flex items-center gap-9">
          <Link className="flex items-center gap-2.5" href="/">
            <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-[#eadbc5] bg-white shadow-[0_6px_16px_rgba(111,75,50,0.12)]">
              <Image
                alt="四六级作文喵庙妙~"
                className="h-full w-full object-cover"
                height={80}
                priority
                src="/assets/cat-koi/cat-avatar-logo.png"
                width={80}
              />
            </span>
            <span className="text-base font-black leading-tight tracking-[0.03em] text-[#3f2b1f]">
              四六级作文
              <br />
              喵庙妙~
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  className={cn(
                    "relative px-4 py-2 text-[15px] font-bold transition-colors",
                    active ? "text-[#6f4b32]" : "text-[#a08a6b] hover:text-[#6f4b32]"
                  )}
                  href={item.href}
                  key={item.href}
                >
                  {item.label}
                  {active ? (
                    <span className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-[#c9a06c]" />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            className="rounded-full border border-[#e4d6bb] px-5 py-2 text-sm font-bold text-[#6f4b32] transition-colors hover:bg-[#f7efe1]"
            type="button"
          >
            登录
          </button>
          <Link
            className="tap-surface rounded-full bg-gradient-to-b from-[#c9a06c] to-[#b9894f] px-5 py-2 text-sm font-black text-white shadow-[0_6px_0_#9a6f3f]"
            href="/generate"
          >
            注册 / 开始使用
          </Link>
        </div>
      </div>
    </header>
  );
}

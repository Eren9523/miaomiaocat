"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandIcon } from "@/components/brand/BrandIcon";
import { BrandMark } from "@/components/brand/BrandMark";
import { GARDEN_NAVIGATION, isGardenRouteActive } from "@/lib/garden-navigation";

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="garden-header">
      <a className="garden-skip" href="#main-content">跳至正文</a>
      <div className="garden-header__inner">
        <BrandMark />
        <nav aria-label="主导航" className="garden-nav">
          {GARDEN_NAVIGATION.map((item) => (
            <Link aria-current={isGardenRouteActive(pathname, item.href) ? "page" : undefined} href={item.href} key={item.href} prefetch={false}>
              <BrandIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <Link className="garden-button garden-header__action" href="/generate" prefetch={false}>
          开始写作 <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}

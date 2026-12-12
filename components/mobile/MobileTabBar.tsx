"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandIcon } from "@/components/brand/BrandIcon";
import { GARDEN_NAVIGATION, isGardenRouteActive } from "@/lib/garden-navigation";

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav aria-label="底部导航" className="garden-tabbar">
      {GARDEN_NAVIGATION.map((tab) => (
        <Link aria-current={isGardenRouteActive(pathname, tab.href) ? "page" : undefined} href={tab.href} key={tab.href} prefetch={false}>
          <BrandIcon name={tab.icon} />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}

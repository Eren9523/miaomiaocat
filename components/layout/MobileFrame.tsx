import type { ReactNode } from "react";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileTabBar } from "@/components/mobile/MobileTabBar";

type MobileFrameProps = {
  children: ReactNode;
  bottomNav?: boolean;
};

export function MobileFrame({ children, bottomNav = true }: MobileFrameProps) {
  return (
    <div className={`garden-shell garden-frame ${bottomNav ? "garden-frame--tabs" : ""}`}>
      <SiteHeader />
      <div className="site-main relative mx-auto w-full max-w-6xl" id="main-content">{children}</div>
      {bottomNav ? <MobileTabBar /> : null}
    </div>
  );
}

import type { ReactNode } from "react";

import { BrandIcon, type BrandIconName } from "@/components/brand/BrandIcon";

type GardenPageIntroProps = {
  eyebrow: string;
  title: string;
  description: string;
  icon: BrandIconName;
  action?: ReactNode;
};

export function GardenPageIntro({ eyebrow, title, description, icon, action }: GardenPageIntroProps) {
  return (
    <div className="garden-page-intro">
      <div>
        <p className="garden-eyebrow">{eyebrow}</p>
        <div className="garden-page-intro__title"><h1>{title}</h1><BrandIcon name={icon} /></div>
        <p className="garden-page-intro__description">{description}</p>
      </div>
      {action}
    </div>
  );
}

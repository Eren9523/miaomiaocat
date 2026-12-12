import type { MetadataRoute } from "next";

import { resolvePublicSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const publicSiteUrl = resolvePublicSiteUrl();

  return {
    rules: {
      allow: "/",
      disallow: ["/admin", "/api/", "/result/mock", "/result"],
      userAgent: "*",
    },
    ...(publicSiteUrl
      ? {
          host: publicSiteUrl.origin,
          sitemap: new URL("/sitemap.xml", publicSiteUrl).toString(),
        }
      : {}),
  };
}

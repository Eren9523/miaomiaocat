import type { MetadataRoute } from "next";

import { resolvePublicSiteUrl } from "@/lib/site-url";

const INDEXED_ROUTES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/generate", changeFrequency: "monthly", priority: 0.9 },
  { path: "/koi-pond", changeFrequency: "weekly", priority: 0.8 },
  { path: "/wish-wall", changeFrequency: "weekly", priority: 0.7 },
  { path: "/write-wish", changeFrequency: "monthly", priority: 0.6 },
  { path: "/repay", changeFrequency: "weekly", priority: 0.6 },
  { path: "/feed", changeFrequency: "monthly", priority: 0.4 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const publicSiteUrl = resolvePublicSiteUrl();
  if (!publicSiteUrl) {
    return [];
  }

  return INDEXED_ROUTES.map((route) => ({
    changeFrequency: route.changeFrequency,
    priority: route.priority,
    url: new URL(route.path, publicSiteUrl).toString(),
  }));
}

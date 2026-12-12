import type { MetadataRoute } from "next";

import { APP_DESCRIPTION, APP_NAME, PRODUCT_NAME } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: PRODUCT_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fffefd",
    theme_color: "#fffefd",
    lang: "zh-CN",
    categories: ["education", "productivity"],
    prefer_related_applications: false,
    icons: [
      {
        src: "/assets/brand/garden-v1/logo-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/brand/garden-v1/logo-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}

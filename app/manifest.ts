import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "四六级作文喵庙妙~",
    short_name: "喵庙妙",
    description: "用中文想法生成更适合自己的四六级作文模板。",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      {
        src: "/assets/cat-koi/cat-avatar-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

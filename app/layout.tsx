import type { Metadata, Viewport } from "next";

import { APP_DESCRIPTION, APP_NAME, PRODUCT_NAME } from "@/lib/brand";
import { resolvePublicSiteUrl } from "@/lib/site-url";

import "./globals.css";
import "./garden.css";

const publicSiteUrl = resolvePublicSiteUrl();

export const metadata: Metadata = {
  ...(publicSiteUrl
    ? {
        alternates: { canonical: "./" },
        metadataBase: publicSiteUrl,
      }
    : {}),
  title: PRODUCT_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: PRODUCT_NAME,
    description: APP_DESCRIPTION,
    locale: "zh_CN",
    siteName: APP_NAME,
    type: "website",
    ...(publicSiteUrl ? { url: "./" } : {}),
  },
  twitter: {
    card: "summary",
    description: APP_DESCRIPTION,
    title: PRODUCT_NAME,
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  initialScale: 1,
  themeColor: "#fffefd",
  width: "device-width",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}

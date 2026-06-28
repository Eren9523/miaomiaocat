import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "四六级作文喵庙妙~",
  description: "用中文想法生成更适合自己的四六级作文模板。",
  applicationName: "四六级作文喵庙妙~",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "喵庙妙",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: "四六级作文喵庙妙~",
    description: "用中文想法生成更适合自己的四六级作文模板。",
    locale: "zh_CN",
    siteName: "四六级作文喵庙妙~",
    type: "website",
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  initialScale: 1,
  themeColor: "#ffffff",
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

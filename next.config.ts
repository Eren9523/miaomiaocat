import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "10.*.*.*",
    "172.*.*.*",
    "192.168.*.*",
    "*.ngrok-free.app",
    "*.loca.lt",
    "*.trycloudflare.com",
    "*.cfargotunnel.com",
    "*.cpolar.cn",
    "*.vip.cpolar.cn",
    "*.cpolar.top",
    "*.cpolar.io",
    "*.cpolar.com",
  ],
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;

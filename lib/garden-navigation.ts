export const GARDEN_NAVIGATION = [
  { href: "/", label: "首页", icon: "home" },
  { href: "/generate", label: "作文定制", icon: "write" },
  { href: "/koi-pond", label: "锦鲤池", icon: "pond" },
  { href: "/wish-wall", label: "愿望墙", icon: "wish" },
] as const;

export function isGardenRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/wish-wall") return ["/wish-wall", "/write-wish", "/repay"].some((route) => pathname.startsWith(route));
  if (href === "/generate") return pathname.startsWith("/generate") || pathname.startsWith("/result");
  return pathname.startsWith(href);
}

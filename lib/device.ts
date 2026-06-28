import { cookies, headers } from "next/headers";

export type DeviceType = "desktop" | "mobile";

const MOBILE_UA =
  /Mobi|Android|iPhone|iPod|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini/i;

/**
 * Server-side device detection for the desktop/mobile split.
 *
 * A `viewport` cookie (set by `proxy.ts` or a manual toggle) wins so users can
 * force a layout; otherwise we fall back to a User-Agent sniff. Reading headers
 * opts the route into dynamic rendering, which is fine for this interactive app.
 */
export async function getDeviceType(): Promise<DeviceType> {
  const override = (await cookies()).get("viewport")?.value;
  if (override === "mobile" || override === "desktop") {
    return override;
  }

  const ua = (await headers()).get("user-agent") ?? "";
  return MOBILE_UA.test(ua) ? "mobile" : "desktop";
}

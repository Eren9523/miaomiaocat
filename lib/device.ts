import { cookies, headers } from "next/headers";

export type DeviceType = "desktop" | "mobile";

const MOBILE_UA =
  /Mobi|Android|iPhone|iPod|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini/i;

/**
 * Legacy server-side device detection retained for future routes that truly
 * need an explicit device override. The static home route intentionally does
 * not call this helper because cookies/headers opt the whole route into dynamic
 * rendering; its desktop/mobile split is handled with responsive CSS instead.
 */
export async function getDeviceType(): Promise<DeviceType> {
  const override = (await cookies()).get("viewport")?.value;
  if (override === "mobile" || override === "desktop") {
    return override;
  }

  const ua = (await headers()).get("user-agent") ?? "";
  return MOBILE_UA.test(ua) ? "mobile" : "desktop";
}

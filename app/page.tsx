import { DesktopHome } from "@/components/desktop/home/DesktopHome";
import { MobileHome } from "@/components/mobile/home/MobileHome";
import { getDeviceType } from "@/lib/device";

export default async function Page() {
  const device = await getDeviceType();
  return device === "mobile" ? <MobileHome /> : <DesktopHome />;
}

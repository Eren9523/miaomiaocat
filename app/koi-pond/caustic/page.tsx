import type { Metadata } from "next";
import CausticPond from "@/src/components/pond/CausticPond";

export const metadata: Metadata = {
  title: "溪光水池 · 无底图水体试验",
  robots: { index: false, follow: false },
};
export default function Page() { return <CausticPond />; }

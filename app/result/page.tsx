import type { Metadata } from "next";
import { ResultPage } from "@/components/result/ResultPage";

export const metadata: Metadata = {
  title: "我的写作练习",
  robots: { follow: false, index: false },
};

export default function Page() {
  return <ResultPage />;
}

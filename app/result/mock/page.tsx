import type { Metadata } from "next";

import { ResultPage } from "@/components/result/ResultPage";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default function Page() {
  return <ResultPage showExample />;
}

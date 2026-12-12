import type { Metadata } from "next";

import { ResultPage } from "@/components/result/ResultPage";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const { example } = await searchParams;
  return <ResultPage showExample={example === "1"} />;
}

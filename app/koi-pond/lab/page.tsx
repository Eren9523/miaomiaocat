import type { Metadata } from "next";
import PondLab from "@/src/components/pond/PondLab";

export const metadata: Metadata = {
  title: "一池清欢 · 水境实验 | 喵喵庙",
  description: "一处独立的池塘视觉实验，观察水波、锦鲤与荷叶的相遇。",
  robots: { index: false, follow: false },
};

export default function PondLabPage() {
  return <PondLab />;
}

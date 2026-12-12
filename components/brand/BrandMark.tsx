import Image from "next/image";
import Link from "next/link";

import { APP_NAME } from "@/lib/brand";

export function BrandMark() {
  return (
    <Link aria-label={`${APP_NAME} · 返回首页`} className="garden-brand" href="/" prefetch={false}>
      <Image alt="" className="garden-brand__cat" height={112} priority src="/assets/brand/garden-v1/logo.webp" unoptimized width={112} />
      <span className="garden-brand__type">
        <strong>{APP_NAME}</strong>
        <small>四六级作文 · 一起慢慢来</small>
      </span>
    </Link>
  );
}

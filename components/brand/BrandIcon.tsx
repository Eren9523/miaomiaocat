import Image from "next/image";

export type BrandIconName = "home" | "write" | "pond" | "wish";

export function BrandIcon({ name, className = "" }: { name: BrandIconName; className?: string }) {
  return (
    <Image
      alt=""
      aria-hidden="true"
      className={`garden-icon garden-icon--${name} ${className}`}
      height={80}
      src={`/assets/brand/garden-v1/${name}.webp`}
      width={80}
      unoptimized
    />
  );
}

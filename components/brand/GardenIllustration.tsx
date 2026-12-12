import Image from "next/image";

type GardenIllustrationProps = {
  scene: "reading-garden" | "writing-veranda";
  alt: string;
  className?: string;
};

export function GardenIllustration({ scene, alt, className }: GardenIllustrationProps) {
  const base = `/assets/brand/watercolor-v2/${scene}`;
  return (
    <picture className="garden-illustration">
      <source media="(max-width: 767px)" srcSet={`${base}-640.webp`} />
      <Image alt={alt} className={className} height={1280} width={1280} src={`${base}-1280.webp`} unoptimized loading="eager" fetchPriority="high" />
    </picture>
  );
}

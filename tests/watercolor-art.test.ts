import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

describe("watercolor illustration delivery", () => {
  it.each(["reading-garden", "writing-veranda"])("serves real transparent responsive artwork for %s", async (scene) => {
    for (const width of [640, 1280]) {
      const bytes = readFileSync(`public/assets/brand/watercolor-v2/${scene}-${width}.webp`);
      const metadata = await sharp(bytes).metadata();
      expect(metadata.format).toBe("webp");
      expect(metadata.width).toBe(width);
      expect(metadata.hasAlpha).toBe(true);
      expect(bytes.length).toBeLessThan(width === 640 ? 250000 : 750000);
    }
  });

  it("keeps generated assets identical to the recorded output", () => {
    const assets = JSON.parse(readFileSync("docs/brand-watercolor-assets-20261002.json", "utf8")) as Array<{ file: string; sha256: string }>;
    for (const asset of assets) {
      expect(createHash("sha256").update(readFileSync(asset.file)).digest("hex")).toBe(asset.sha256);
    }
  });

  it("does not route already optimized hero images through the dynamic image service", () => {
    const source = readFileSync("components/brand/GardenIllustration.tsx", "utf8");
    expect(source).toContain("unoptimized");
    expect(source).toContain('<source media="(max-width: 767px)"');
    expect(source).toContain("-640.webp");
    expect(source).toContain("-1280.webp");
  });
});

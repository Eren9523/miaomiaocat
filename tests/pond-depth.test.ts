import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makePondDepthMap, waterTransmittance, pondDepthGLSL } from "@/src/engine/h-lotus/pondDepth";

function rectangleMask(width: number, height: number) {
  const mask = new Uint8ClampedArray(width * height * 4);
  for (let row = 4; row < height - 4; row++) {
    for (let column = 4; column < width - 4; column++) mask[(row * width + column) * 4 + 3] = 255;
  }
  return mask;
}

describe("optical depth follows the existing pond silhouette", () => {
  it("keeps dry land empty and slopes from shallow shore to a deeper basin without changing the mask", () => {
    const mask = rectangleMask(100, 80);
    const original = mask.slice();
    const depth = makePondDepthMap(mask, 100, 80);
    const sample = (horizontal: number, vertical: number) => depth.pixels[(vertical * 100 + horizontal) * 4];
    expect(sample(0, 0)).toBe(0);
    expect(sample(5, 40)).toBeLessThan(sample(10, 40));
    expect(sample(10, 40)).toBeLessThan(sample(50, 40));
    expect(sample(50, 40)).toBeGreaterThan(210);
    expect(mask).toEqual(original);
  });

  it("treats inner islands and narrow channels as shore rather than a centered ellipse", () => {
    const mask = rectangleMask(100, 80);
    for (let row = 25; row < 55; row++) {
      for (let column = 40; column < 60; column++) mask[(row * 100 + column) * 4 + 3] = 0;
    }
    const depth = makePondDepthMap(mask, 100, 80);
    expect(depth.pixels[(40 * 100 + 50) * 4 + 3]).toBe(0);
    expect(depth.pixels[(40 * 100 + 39) * 4]).toBeLessThan(20);
    expect(depth.pixels[(40 * 100 + 20) * 4]).toBeGreaterThan(depth.pixels[(40 * 100 + 39) * 4]);
  });

  it("keeps a thin shallow shelf while giving the inner basin substantial depth", () => {
    const depth = makePondDepthMap(rectangleMask(200, 160), 200, 160);
    const sample = (horizontal: number) => depth.pixels[(80 * 200 + horizontal) * 4] / 255;
    expect(sample(5)).toBeLessThan(0.04);
    expect(sample(12)).toBeLessThan(0.2);
    expect(sample(30)).toBeGreaterThan(0.84);
    expect(sample(100)).toBeGreaterThan(0.84);
  });

  it("bounds map resolution and handles fully wet or fully dry inputs", () => {
    const map = makePondDepthMap(rectangleMask(800, 600), 800, 600);
    expect([map.width, map.height]).toEqual([384, 288]);
    expect(makePondDepthMap(new Uint8ClampedArray(16 * 16 * 4), 16, 16).pixels.every(value => value === 0)).toBe(true);
    const wet = new Uint8ClampedArray(16 * 16 * 4).fill(255);
    expect(makePondDepthMap(wet, 16, 16).pixels.every(value => Number.isFinite(value))).toBe(true);
  });
});

describe("clear water transmission rather than a dark overlay", () => {
  it("preserves shallow colors and lets blue-green light travel farther than red", () => {
    expect(waterTransmittance(0)).toEqual([1, 1, 1]);
    const deep = waterTransmittance(1);
    expect(deep[0]).toBeLessThan(deep[1]);
    expect(deep[1]).toBeLessThan(deep[2]);
    expect(deep[0]).toBeGreaterThan(0.7);
    expect(deep[1]).toBeGreaterThan(0.8);
    expect(deep[2]).toBeGreaterThan(0.85);
    expect(deep[2] / deep[0]).toBeLessThan(1.15);
    expect(waterTransmittance(0.02)[1]).toBeGreaterThan(0.97);
    expect(waterTransmittance(0.1)[1]).toBeGreaterThan(deep[1]);
    expect(waterTransmittance(-4)).toEqual(waterTransmittance(0));
    expect(waterTransmittance(8)).toEqual(waterTransmittance(1));
    expect(pondDepthGLSL).toContain("bedLight * transmission");
    expect(pondDepthGLSL).toContain("exp(-max(radiance");
    expect(pondDepthGLSL).not.toContain("pow(max(litBed");
    const light = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(light).toContain("opticalBedRadiance(albedo, opticalDistance, sunMask, focusEnergy)");
    expect(light).not.toContain("slopeLight");
  });

  it("adds only bounded reflection above fish and beneath rigid leaves, without disturbing water physics", () => {
    const sheen = readFileSync("src/engine/h-lotus/WaterGlaze.ts", "utf8");
    expect(sheen).toContain("min(0.055,");
    expect(sheen).toContain("texture(uInteraction, interactionUv)");
    expect(sheen).not.toContain("injectAt");
    expect(sheen).not.toContain('blendMode = "add"');
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    const overlay = engine.indexOf("this.scene.addChild(this.waterGlaze.view)");
    expect(overlay).toBeGreaterThan(engine.indexOf("this.scene.addChild(this.fishLayer)"));
    expect(overlay).toBeLessThan(engine.indexOf("this.scene.addChild(this.waterDecorLayer)"));
  });
});

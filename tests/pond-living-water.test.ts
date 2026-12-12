import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isOutletWaterPixel, makeWaterDomainPixels, WaterDomainSampler } from "@/src/engine/h-lotus/waterDomain";

describe("surface water and fish domains remain separate", () => {
  it("admits teal outlet water but excludes warm rocks, dry grass and transparent pixels", () => {
    expect(isOutletWaterPixel(0.77, 0.92, 90, 140, 127, 255)).toBe(true);
    expect(isOutletWaterPixel(0.77, 0.92, 192, 182, 151, 255)).toBe(false);
    expect(isOutletWaterPixel(0.77, 0.92, 80, 110, 55, 255)).toBe(false);
    expect(isOutletWaterPixel(0.77, 0.92, 90, 140, 127, 0)).toBe(false);
    expect(isOutletWaterPixel(0.1, 0.1, 90, 140, 127, 255)).toBe(false);
  });

  it("extends only the water mask and leaves the fish mask bytes unchanged", () => {
    const primary = new Uint8ClampedArray(100 * 100 * 4);
    const artwork = new Uint8ClampedArray(primary.length);
    const outletOffset = (92 * 100 + 77) * 4;
    const centerOffset = (50 * 100 + 50) * 4;
    primary[centerOffset + 3] = 255;
    artwork.set([90, 140, 127, 255], outletOffset);
    const result = makeWaterDomainPixels(primary, artwork, 100, 100);
    expect(primary[outletOffset + 3]).toBe(0);
    expect(result[outletOffset + 3]).toBe(255);
    expect(result[centerOffset + 3]).toBe(255);
    const domain = new WaterDomainSampler(result, 100, 100);
    domain.rect = { x: 20, y: 30, w: 200, h: 100 };
    expect(domain.contains({ x: 175, y: 122.5 })).toBe(true);
    expect(domain.contains({ x: 175, y: 140 })).toBe(false);
  });

  it("refracts the coplanar outlet with the bottom and drives inlet waves through the existing solver", () => {
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain("this.waterRipples.setBoundary(this.waterDomain ?? boundary)");
    expect(engine).toContain("this.baseLayer.addChild(this.outletPort.waterLayer, this.outletPort.spillLayer, this.inletPort.spillLayer)");
    expect(engine).toContain("this.waterRipples.injectAt(point.x, point.y, strength)");
    expect(engine).toContain("this.scene.addChild(this.inletPort.waterLayer)");
    expect(engine).toContain("rim-grass-crisp-v1.png");
    expect(engine).toContain("this.waterCausticLayer.container.visible = false");
  });

  it("absorbs waves smoothly only at the open outlet, not against ordinary banks", () => {
    const domain = new WaterDomainSampler(new Uint8ClampedArray(16), 2, 2);
    expect(domain.attenuationAt({ x: 0.77, y: 0.85 })).toBe(1);
    expect(domain.attenuationAt({ x: 0.77, y: 0.9 })).toBeLessThan(1);
    expect(domain.attenuationAt({ x: 0.77, y: 0.97 })).toBeLessThan(domain.attenuationAt({ x: 0.77, y: 0.9 }));
    expect(domain.attenuationAt({ x: 0.77, y: 0.99 })).toBeCloseTo(0.68);
    expect(domain.attenuationAt({ x: 0.5, y: 0.99 })).toBe(1);
  });

  it("keeps independent sunlight separate from wave height and removes additive white haze layers", () => {
    const light = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(light).toContain("vec2(core, shoulder)");
    expect(light).toContain("density * 16.0 - 1.15");
    expect(light).toContain("illuminateBed(albedo, sunMask, focusedLight)");
    expect(light).not.toContain('this.view.blendMode = "add"');
    expect(light).not.toContain("waterRipples");
    expect(light).not.toContain("injectAt");
  });
});

import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { ridgeAt, makeLightPixels } from "../scripts/pond-history/semistatic/light-texture.mjs";

const prepared = fs.existsSync("output/pond-history/experiment-20261002-semistatic/manifest.json");

describe("independent semistatic bottom light", () => {
  it("uses deterministic, separate C-style ridge fields", () => {
    const first = makeLightPixels(64), second = makeLightPixels(64);
    expect(first).toEqual(second);
    let different = 0, peak = 0, empty = 0;
    for (let index = 0; index < first.length; index += 4) {
      if (first[index] !== first[index + 1]) different++;
      peak = Math.max(peak, first[index]);
      if (first[index] < 3) empty++;
      expect(first[index + 3]).toBe(255);
    }
    expect(different).toBeGreaterThan(2048);
    expect(peak).toBeGreaterThan(245);
    expect(empty).toBeGreaterThan(500);
  });
  it("tiles without an abrupt edge", () => {
    for (const seed of [12.4, 39.8]) for (let index = -30; index < 30; index++) {
      const horizontal = index * 0.213, vertical = index * 0.157;
      expect(ridgeAt(horizontal, vertical, seed)).toBeCloseTo(ridgeAt(horizontal + 8, vertical - 8, seed), 10);
    }
  });
  it.runIf(prepared)("has no virtual wave or optical photon projection in the prepared engine", () => {
    const source = fs.readFileSync("output/pond-history/experiment-20261002-semistatic/sources/p/src/engine/pond3d/causticVolume/CausticPondEngine.ts", "utf8");
    expect(source).not.toMatch(/visualWaves|photons|photonMaterial|causticTarget|uCaus\b/);
    expect(source).toContain("createBottomLight()");
    expect(source).toContain("this.gpu.compute()");
  });
  it("only adds bounded light to the bed, without reading wind or interaction state", () => {
    const source = fs.readFileSync("scripts/pond-history/semistatic/BottomLight.ts", "utf8");
    expect(source).not.toMatch(/uSim|uSurf|uW\b|uA\b|visualWave|waveHeight/);
    expect(source).toContain("sunlight * (1.0 + addedLight)");
    expect(source).toContain("* sunPatch(position.xz)");
    expect(source).toContain("clamp(uLightStrength, 0.0, 2.0)");
  });
  it.runIf(prepared)("uses a zero-integral localized impulse, not a positive-only volume injection", () => {
    const source = fs.readFileSync("output/pond-history/experiment-20261002-semistatic/sources/p/src/engine/pond3d/causticVolume/CausticShaders.ts", "utf8");
    expect(source).toContain("(1.0 - distanceSquared) * exp(-distanceSquared)");
    let integral = 0;
    const step = 0.0005;
    for (let radius = step / 2; radius < 6; radius += step) integral += (1 - radius * radius) * Math.exp(-radius * radius) * 2 * Math.PI * radius * step;
    expect(Math.abs(integral)).toBeLessThan(0.00001);
    expect(source).not.toContain("localBend");
    expect(source).toContain("water(vPos, refract(d, n, 1.0 / IOR))");
  });
});

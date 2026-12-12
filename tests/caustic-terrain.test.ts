import { describe, expect, it } from "vitest";
import { createCausticPondBoundary } from "../src/engine/pond3d/causticVolume/CausticPondBoundary";
import { causticBedHeight, createCausticTerrain } from "../src/engine/pond3d/causticVolume/CausticTerrain";
import { createCausticWaves } from "../src/engine/pond3d/causticVolume/CausticWaves";

function fixture() {
  const width = 256, height = 192, pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (((x / width - 0.5) / 0.38) ** 2 + ((y / height - 0.5) / 0.39) ** 2 < 1)
      pixels.set([0, 255, 0, 255], (y * width + x) * 4);
  }
  return createCausticPondBoundary(pixels, width, height);
}

describe("sloping caustic pond bed", () => {
  it("preserves the registered footprint and provides signed distances rather than a second border", () => {
    const boundary = fixture(), original = boundary.inside.slice();
    const terrain = createCausticTerrain(boundary);
    expect(boundary.inside).toEqual(original);
    expect(terrain.sample(0, 0)).toBeGreaterThan(0.6);
    expect(terrain.sample(1.9, 1.4)).toBeLessThan(-0.2);
    expect(terrain.data.every(Number.isFinite)).toBe(true);
  });
  it("keeps the shore shallow while changing central depth, without rocks piercing the surface", () => {
    const terrain = createCausticTerrain(fixture());
    for (const depth of [0.18, 0.62, 0.8]) {
      expect(depth - causticBedHeight(terrain, 1.48, 0, depth)).toBeLessThan(0.06);
      expect(depth - causticBedHeight(terrain, 0, 0, depth)).toBeGreaterThan(depth - 0.07);
      for (let z = -1.3; z < 1.3; z += 0.04) for (let x = -1.7; x < 1.7; x += 0.04) {
        if (terrain.sample(x, z) > 0) expect(causticBedHeight(terrain, x, z, depth)).toBeLessThan(depth - 0.019);
      }
    }
  });
  it("adds deterministic raised pebbles, without putting terrain in dry pixels", () => {
    const terrain = createCausticTerrain(fixture()), other = createCausticTerrain(fixture());
    expect(terrain.data).toEqual(other.data);
    let pebbles = 0;
    for (let i = 0; i < terrain.data.length; i += 4) {
      if (terrain.data[i + 2] > 0) {
        pebbles++;
        expect(terrain.data[i]).toBeGreaterThan(0);
        expect(terrain.data[i + 2]).toBeLessThan(0.06);
      }
    }
    expect(pebbles).toBeGreaterThan(100);
  });
});

describe("breeze calibration", () => {
  it("supports genuinely calm water and increases energy smoothly without centimetre-scale waves exploding", () => {
    const waves = createCausticWaves();
    const energy: number[] = [];
    for (const wind of [0, 0.5, 1, 1.8]) {
      waves.update(17, wind, 0.35);
      const square = waves.amplitudes.reduce((sum, a) => sum + a * a / 2, 0);
      energy.push(square);
      expect(Math.sqrt(square)).toBeLessThan(0.04);
    }
    expect(energy[0]).toBe(0);
    expect(energy[1]).toBeGreaterThan(0);
    expect(energy[2]).toBeGreaterThan(energy[1]);
    expect(energy[3]).toBeGreaterThan(energy[2]);
    // The recommended middle position retains substantial visible motion.
    expect(energy[2] / energy[3]).toBeGreaterThan(0.35);
  });
});

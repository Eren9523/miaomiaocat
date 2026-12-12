import { describe, expect, it } from "vitest";
import { createCausticPondBoundary } from "../src/engine/pond3d/causticVolume/CausticPondBoundary";

function mask() {
  const width = 160, height = 120, pixels = new Uint8ClampedArray(width * height * 4);
  const paint = (x: number, y: number) => pixels.set([0, 255, 0, 255], (y * width + x) * 4);
  for (let y = 30; y < 90; y++) for (let x = 45; x < 115; x++) paint(x, y);
  for (let y = 1; y < 5; y++) for (let x = 1; x < 5; x++) paint(x, y);
  return { width, height, pixels };
}

describe("caustic pond shoreline", () => {
  it("rejects an empty mask rather than inventing a circular pond", () => {
    expect(() => createCausticPondBoundary(new Uint8ClampedArray(48), 4, 3)).toThrow("水域轮廓为空");
  });
  it("keeps the main water component and excludes disconnected mask corners", () => {
    const { width, height, pixels } = mask();
    const boundary = createCausticPondBoundary(pixels, width, height);
    expect(boundary.contains(0, 0)).toBe(true);
    expect(boundary.inside[2 * width + 2]).toBe(0);
    expect(boundary.contains(2, 0)).toBe(false);
    expect(boundary.contains(-2.01, 0)).toBe(false);
    expect(boundary.contains(0, 1.51)).toBe(false);
  });
  it("does not create a spurious bank on the empty rectangular artboard frame", () => {
    const { width, height, pixels } = mask();
    const boundary = createCausticPondBoundary(pixels, width, height);
    for (const i of [0, width - 1, width * (height - 1), width * height - 1]) {
      expect(boundary.inside[i]).toBe(0);
      expect(boundary.distance[i]).toBeGreaterThan(0.18);
    }
    expect(boundary.distance[60 * width + 44]).toBe(0);
    expect(boundary.distance[60 * width + 45]).toBe(0);
    expect(boundary.distance[60 * width + 42]).toBeCloseTo(0.05, 5);
  });
});

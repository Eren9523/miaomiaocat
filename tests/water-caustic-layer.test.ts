import { describe, expect, it } from "vitest";

import { fillCausticTextureData } from "@/src/engine/WaterCausticLayer";

function pseudoRandom(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 43.17) * 43758.5453;
  return value - Math.floor(value);
}

function makeLegacyTextureData(size: number, seed: number) {
  const data = new Uint8ClampedArray(size * size * 4);
  const gridN = 8;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const fx = (x / size) * gridN;
      const fy = (y / size) * gridN;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      let f1 = 9;
      let f2 = 9;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const cx = ix + dx;
          const cy = iy + dy;
          const wx = ((cx % gridN) + gridN) % gridN;
          const wy = ((cy % gridN) + gridN) % gridN;
          const px = cx + pseudoRandom(wx, wy, seed);
          const py = cy + pseudoRandom(wx, wy, seed + 5);
          const d = Math.hypot(px - fx, py - fy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
      const ridge = Math.pow(Math.max(0, 1 - Math.min(1, (f2 - f1) / 0.38)), 2.2);
      const offset = (y * size + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = ridge * 255;
    }
  }
  return data;
}

describe("fillCausticTextureData", () => {
  it.each([
    [192, 12.4],
    [256, 39.8],
  ])(
    "keeps the cached %i px feature-point output byte-identical to the legacy formula",
    (size, seed) => {
      const cached = new Uint8ClampedArray(size * size * 4);

      fillCausticTextureData(cached, size, seed);

      expect(cached).toEqual(makeLegacyTextureData(size, seed));
    }
  );

  it("rejects a buffer whose dimensions do not match the texture", () => {
    expect(() => fillCausticTextureData(new Uint8ClampedArray(4), 2, 39.8)).toThrow(
      RangeError
    );
  });
});

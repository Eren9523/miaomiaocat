import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeOptics, opticalRadiance, opticalTransmission, OPTICS_STORAGE, readOptics, saveOptics, waterOpticsGLSL } from "@/src/engine/h-lotus/waterOptics";

describe("optical depth changes light transport without moving the bottom", () => {
  it("transmits through zero depth and increasingly attenuates wavelengths over longer paths", () => {
    expect(opticalTransmission(0)).toEqual([1, 1, 1]);
    const shallow = opticalTransmission(0.25);
    const deep = opticalTransmission(2);
    deep.forEach((channel, index) => expect(channel).toBeLessThan(shallow[index]));
    expect(deep[0]).toBeLessThan(deep[1]);
    expect(deep[1]).toBeLessThan(deep[2]);
    const close = opticalRadiance([0.54, 0.68, 0.61], 0, 1, 0);
    const far = opticalRadiance([0.54, 0.68, 0.61], 2, 1, 0);
    expect(far[0] / close[0]).toBeLessThan(far[1] / close[1]);
    expect(far[1] / close[1]).toBeLessThan(far[2] / close[2]);
  });

  it("has no focus contribution in shade and keeps cloud lighting independent of the focus control", () => {
    for (const depth of [0, 0.75, 2]) {
      expect(opticalRadiance([0.6, 0.65, 0.58], depth, 0, 0)).toEqual(opticalRadiance([0.6, 0.65, 0.58], depth, 0, 80));
      const diffuse = opticalRadiance([0.6, 0.65, 0.58], depth, 1, 0);
      const focused = opticalRadiance([0.6, 0.65, 0.58], depth, 1, 12);
      focused.forEach((channel, index) => expect(channel).toBeGreaterThan(diffuse[index] * 3));
    }
    expect(waterOpticsGLSL).toContain("sunMask * (vec3(1.55");
    expect(waterOpticsGLSL).toContain("exp(-absorption * distance / 0.9)");
    expect(waterOpticsGLSL).toContain("material * incoming * transmission");
  });

  it("does not use depth for UVs, shadow offsets, alpha, wave amplitude or caustic timing", () => {
    const shader = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(shader).toContain("vec2 bedUv = vUv;");
    expect(shader).toContain("vec2 lightUv = vUv;");
    expect(shader).toContain("float opticalDistance = bedDepth * uOpticalDepth;");
    expect(shader).not.toMatch(/basinHit|basinProjection|uBasinHeight|slopeLight/);
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    const setter = engine.slice(engine.indexOf("private setOptics("), engine.indexOf("private getFishAssets()"));
    expect(setter).not.toMatch(/scale|position|alpha|injectAt|elapsed|setWeather|setCaustics/);
    expect(engine).not.toContain("applyBasinHeight");
    expect(shader).toContain("float silhouette = texture(uBed, vUv).a;");
  });

  it("preserves material detail and produces finite radiance across the supported range", () => {
    for (const depth of [0, 0.75, 2]) {
      for (const sun of [0, 0.5, 1]) {
        for (const focus of [0, 1, 80]) {
          const dark = opticalRadiance([0.3, 0.4, 0.35], depth, sun, focus);
          const light = opticalRadiance([0.6, 0.7, 0.65], depth, sun, focus);
          light.forEach((channel, index) => { expect(Number.isFinite(channel)).toBe(true); expect(channel).toBeGreaterThan(dark[index]); });
        }
      }
    }
  });
});

describe("separate optical controls with versioned local persistence", () => {
  it("clamps fields independently and never reads the rejected geometry slider's key", () => {
    expect(normalizeOptics({ depth: Infinity, focus: 9 })).toEqual({ depth: 0.75, focus: 2.5 });
    expect(normalizeOptics({ depth: -1, focus: NaN })).toEqual({ depth: 0, focus: 1 });
    const values = new Map([["pond-h-lotus-water-column-v15", "2.4"]]);
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(readOptics(storage)).toEqual(normalizeOptics());
    saveOptics(storage, { depth: 1.35, focus: 1.6 });
    expect(readOptics(storage)).toEqual({ depth: 1.35, focus: 1.6 });
    expect(values.has(OPTICS_STORAGE)).toBe(true);
    expect(values.get("pond-h-lotus-water-column-v15")).toBe("2.4");
  });

  it("survives invalid or unavailable storage", () => {
    for (const raw of [null, "", "{", "null", '"bad"', "[]", '{"depth":"2"}']) expect(readOptics({ getItem: () => raw })).toEqual(normalizeOptics());
    expect(readOptics({ getItem() { throw new Error("denied"); } })).toEqual(normalizeOptics());
    expect(() => saveOptics({ setItem() { throw new Error("denied"); } }, normalizeOptics())).not.toThrow();
  });
});

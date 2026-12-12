import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clampPondHeight, POND_HEIGHT, POND_HEIGHT_STORAGE, pondHeightOptics, readPondHeight, savePondHeight } from "@/src/engine/h-lotus/pondHeight";
import { CLEAR_WATER_OPTICAL_PATH, WATER_ABSORPTION } from "@/src/engine/h-lotus/pondDepth";

describe("historical height helpers are retained without driving the current renderer", () => {
  it("bounds height and rejects invalid saved values without leaking NaN to the shader", () => {
    expect(clampPondHeight(-1)).toBe(0);
    expect(clampPondHeight(90)).toBe(2.4);
    expect(clampPondHeight(1.35)).toBe(1.35);
    for (const invalid of [NaN, Infinity, -Infinity]) expect(clampPondHeight(invalid)).toBe(POND_HEIGHT.initial);
    for (const saved of [null, "", " ", "NaN", "broken"]) expect(readPondHeight({ getItem: () => saved })).toBe(1);
  });

  it("remembers only the chosen height and tolerates unavailable browser storage", () => {
    const entries = new Map<string, string>();
    const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
    savePondHeight(storage, 1.65);
    expect(readPondHeight(storage)).toBe(1.65);
    expect([...entries.keys()]).toEqual([POND_HEIGHT_STORAGE]);
    expect(readPondHeight({ getItem() { throw new Error("blocked"); } })).toBe(1);
    expect(() => savePondHeight({ setItem() { throw new Error("blocked"); } }, 2)).not.toThrow();
  });

  it("changes floor separation and refraction together while leaving comparison at its original settings", () => {
    expect(pondHeightOptics(0, false, true)).toEqual({ column: 0, refraction: 0 });
    expect(pondHeightOptics(2.4, false, true)).toEqual({ column: 2.4, refraction: 2.4 });
    expect(pondHeightOptics(2.4, true, true)).toEqual({ column: 1, refraction: 1 });
    expect(pondHeightOptics(2.4, false, false)).toEqual({ column: 2.4, refraction: 1 });
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).not.toContain("applyBasinHeight");
    const setter = engine.slice(engine.indexOf("private setOptics("), engine.indexOf("private getFishAssets()"));
    expect(setter).not.toContain("refractedBottomFilters");
    expect(setter).not.toMatch(/injectAt|alpha|setWeather|setCaustics|waterRipples\.(resize|update)|fish\./);
  });

  it("uses very weak spectral absorption and no added slope darkening in height mode", () => {
    const transmission = WATER_ABSORPTION.map(coefficient => Math.exp(-coefficient * POND_HEIGHT.max * CLEAR_WATER_OPTICAL_PATH));
    expect(Math.min(...transmission)).toBeGreaterThan(0.84);
    expect(transmission[2] / transmission[0]).toBeLessThan(1.09);
    const shader = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(shader).not.toContain("uLegacyDepth");
    expect(shader).toContain("float sunMask = sunlightAt(lightUv, uTime, uWeather) * clamp(1.0 - shadow * 1.7");
    const heightSetter = shader.slice(shader.indexOf("setOptics("), shader.indexOf("setWeather("));
    expect(heightSetter).not.toMatch(/uStrength|uTime|uWeather|uCausticsEnabled/);
  });
});

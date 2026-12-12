import { describe, expect, it } from "vitest";
import { getPondRenderResolution } from "@/src/engine/pondRenderBudget";

describe("pond pixel budget", () => {
  it("does not force desktop or mobile supersampling on native 1x displays", () => {
    expect(getPondRenderResolution(1, false)).toBe(1);
    expect(getPondRenderResolution(1, true)).toBe(1);
  });
  it("preserves fractional and retina density within the desktop budget", () => {
    expect(getPondRenderResolution(1.25, false)).toBe(1.25);
    expect(getPondRenderResolution(2, false)).toBe(2);
  });
  it("bounds high density filter targets", () => {
    expect(getPondRenderResolution(3, false)).toBe(2);
    expect(getPondRenderResolution(3, true)).toBe(1.75);
  });
  it("falls back to 1x for invalid ratios", () => {
    for (const ratio of [0, -1, NaN, Infinity]) expect(getPondRenderResolution(ratio, false)).toBe(1);
  });
});

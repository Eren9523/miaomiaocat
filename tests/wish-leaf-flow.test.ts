import { describe, expect, it } from "vitest";

import {
  getVisibleWishLeafCount,
  getWishLeafOutletPull,
  shouldWishLeafExit,
} from "@/src/engine/wishLeafFlow";

const bounds = { cx: 300, cy: 240, rx: 220, ry: 150 };
const outlet = { x: 380, y: 365 };

describe("wish leaf outlet flow", () => {
  it("pulls lower leaves toward the outlet instead of letting them pile at the rim", () => {
    const leaf = { x: 340, y: 330 };
    const pull = getWishLeafOutletPull(leaf, bounds, outlet);

    expect(pull.x).toBeGreaterThan(0);
    expect(pull.y).toBeGreaterThan(0);
    expect(pull.capture).toBeGreaterThan(0);
  });

  it("treats leaves near the outlet mouth as exited", () => {
    expect(shouldWishLeafExit({ x: outlet.x + 4, y: outlet.y - 3 }, bounds, outlet)).toBe(true);
    expect(shouldWishLeafExit({ x: outlet.x - 22, y: bounds.cy + bounds.ry * 0.72 }, bounds, outlet)).toBe(true);
    expect(shouldWishLeafExit({ x: bounds.cx, y: bounds.cy }, bounds, outlet)).toBe(false);
  });

  it("keeps the pond calm with only a few visible wish leaves", () => {
    expect(getVisibleWishLeafCount(20)).toBe(3);
    expect(getVisibleWishLeafCount(42)).toBe(3);
    expect(getVisibleWishLeafCount(42, 12)).toBe(12);
    expect(getVisibleWishLeafCount(1)).toBe(1);
    expect(getVisibleWishLeafCount(8, 0)).toBe(0);
  });
});

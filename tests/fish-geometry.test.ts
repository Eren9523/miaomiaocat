import { describe, expect, it } from "vitest";

import {
  FISH_REST_DUTY_RANGE,
  getFishContainmentPadding,
  getFishRestDutyCycle,
  getFishTargetLengths,
} from "@/src/engine/fishGeometry";

describe("fish geometry tuning", () => {
  it("keeps large fish away from the pond rim by padding from body radius", () => {
    expect(getFishContainmentPadding(60)).toBeGreaterThan(42);
    expect(getFishContainmentPadding(60)).toBeLessThan(56);
  });

  it("keeps a minimum rim padding for small fish", () => {
    expect(getFishContainmentPadding(12)).toBe(18);
  });

  it("uses smaller desktop target body lengths", () => {
    const desktopLengths = getFishTargetLengths(false);
    const mobileLengths = getFishTargetLengths(true);

    expect(Math.max(...desktopLengths)).toBeLessThanOrEqual(75);
    expect(Math.min(...desktopLengths)).toBeGreaterThanOrEqual(48);
    expect(Math.max(...mobileLengths)).toBeLessThanOrEqual(66);
    expect(mobileLengths.length).toBe(5);
  });

  it("keeps at least forty percent of the wander cycle relatively still", () => {
    const rest = 4.2 * FISH_REST_DUTY_RANGE.min;
    const active = 4.2 * (1 - FISH_REST_DUTY_RANGE.min);

    expect(getFishRestDutyCycle(rest, active)).toBeGreaterThanOrEqual(0.4);
    expect(FISH_REST_DUTY_RANGE.max).toBeGreaterThan(FISH_REST_DUTY_RANGE.min);
  });
});

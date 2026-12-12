import { describe, expect, it, vi } from "vitest";

import { FoodPellet } from "@/src/engine/FoodPellet";
import type { PondBounds } from "@/src/engine/fishBehavior";

const BOUNDS: PondBounds = {
  cx: 240,
  cy: 180,
  rx: 210,
  ry: 150,
};

describe("FoodPellet", () => {
  it("reuses its geometry while fading and shrinking over time", () => {
    const pellet = new FoodPellet({ x: BOUNDS.cx, y: BOUNDS.cy }, BOUNDS);
    const clearSpy = vi.spyOn(pellet.view, "clear");

    const expired = pellet.update(1, BOUNDS);

    expect(expired).toBe(false);
    expect(clearSpy).not.toHaveBeenCalled();
    expect(pellet.view.alpha).toBeLessThan(1);
    expect(pellet.view.scale.x).toBeLessThan(1);
    expect(pellet.view.scale.y).toBe(pellet.view.scale.x);

    pellet.destroy();
  });

  it("still expires immediately after being eaten", () => {
    const pellet = new FoodPellet({ x: BOUNDS.cx, y: BOUNDS.cy }, BOUNDS);

    pellet.markEaten();

    expect(pellet.update(1 / 60, BOUNDS)).toBe(true);
    pellet.destroy();
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { FLOWER_FRAMES, FLOWER_MAX_ANGLE, FlowerMotion } from "@/src/engine/h-lotus/flowerMotion";
import { FoodPellet } from "@/src/engine/h-lotus/FoodPellet";
import { FoodPellet as HistoricalFoodPellet } from "@/src/engine/accepted-h/FoodPellet";

const still = { x: 0, y: 0, height: 0 };
const bounds = { cx: 240, cy: 180, rx: 210, ry: 150 };

describe("rigid flowers driven by the shared wave field", () => {
  it("moves both visible blooms independently without stretching the petals", () => {
    const flowers = FLOWER_FRAMES.map(() => new FlowerMotion());
    for (let frame = 0; frame < 240; frame++) flowers.forEach((motion, index) => motion.update(1 / 60, frame / 60, FLOWER_FRAMES[index].phase, still));
    expect(flowers.every(motion => Math.abs(motion.angle) > 0.001)).toBe(true);
    expect(Math.abs(flowers[0].angle - flowers[1].angle)).toBeGreaterThan(0.003);
    const source = readFileSync("src/engine/h-lotus/LotusFlowerLayer.ts", "utf8");
    expect(source).not.toContain("Mesh");
    expect(source).toContain("shadow.rotation = sprite.rotation");
  });

  it("responds to a passing wave then settles to ambient sway", () => {
    const disturbed = new FlowerMotion();
    const reference = new FlowerMotion();
    let peak = 0;
    for (let frame = 0; frame < 600; frame++) {
      const water = frame < 12 ? { x: 0.8, y: 0.4, height: 0.3 } : still;
      disturbed.update(1 / 60, frame / 60, 2.4, water);
      reference.update(1 / 60, frame / 60, 2.4, still);
      peak = Math.max(peak, Math.abs(disturbed.angle - reference.angle));
    }
    expect(peak).toBeGreaterThan(0.02);
    expect(disturbed.angle).toBeCloseTo(reference.angle, 5);
    expect(disturbed.lift).toBeCloseTo(0, 5);
  });

  it.each([30, 60, 120])("remains bounded with repeated disturbances at %i fps", rate => {
    const motion = new FlowerMotion();
    for (let frame = 0; frame < rate * 12; frame++) {
      motion.update(1 / rate, frame / rate, 0.7, { x: Math.sin(frame / 5) * 100, y: 60, height: 100 });
      expect(Math.abs(motion.angle)).toBeLessThanOrEqual(FLOWER_MAX_ANGLE);
      expect(Math.abs(motion.lift)).toBeLessThan(1);
    }
    const angle = motion.angle;
    motion.update(0, 200, 0.7, still);
    expect(motion.angle).toBe(angle);
  });
});

describe("small matte fish food", () => {
  it("keeps compatibility with the frozen fish feeding contract and reuses geometry", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    expect(food).toBeInstanceOf(HistoricalFoodPellet);
    expect(food.grainRadius).toBeGreaterThanOrEqual(3.1);
    expect(food.grainRadius).toBeLessThanOrEqual(4.1);
    const clear = vi.spyOn(food.view, "clear");
    expect(food.update(1, bounds)).toBe(false);
    expect(clear).not.toHaveBeenCalled();
    expect(Math.abs(food.view.scale.x - 1)).toBeLessThanOrEqual(0.025);
    food.markEaten();
    expect(food.update(1 / 60, bounds)).toBe(true);
    food.destroy();
  });

  it("floats at full opacity first, then expires without being counted as eaten", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    for (let frame = 0; frame < 1200; frame++) expect(food.update(1 / 60, bounds)).toBe(false);
    expect(food.view.alpha).toBe(1);
    for (let frame = 0; frame < 900 && !food.expired; frame++) food.update(1 / 60, bounds);
    expect(food.expired).toBe(true);
    expect(food.eaten).toBe(false);
    expect(food.view.alpha).toBe(0);
    expect(food.afloatSeconds).toBeLessThanOrEqual(32.05);
    food.destroy();
  });
});

it("injects physical waves without drawing legacy hard rings for clicks or fish wakes", () => {
  const source = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
  expect(source).not.toContain("new Ripple(");
  expect(source).not.toContain("this.addRipple(");
  expect(source).toContain("this.waterRipples.injectAt(point.x, point.y, strength)");
  expect(source).toContain("this.flowerLayer?.update(deltaSeconds, this.elapsed, point => this.waterRipples.sampleAt(point))");
});

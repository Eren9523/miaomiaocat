import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FoodPellet } from "@/src/engine/h-lotus/FoodPellet";
import { resolveGrainCollisions, sweptGrainContact, type FloatingGrain } from "@/src/engine/h-lotus/foodPhysics";

const bounds = { cx: 240, cy: 180, rx: 210, ry: 150 };
const body = (horizontal: number, speed: number): FloatingGrain => ({ position: { x: horizontal, y: 0 }, surfaceVelocity: { x: speed, y: 0 }, collisionRadius: 2, eaten: false });

describe("finite floating food volumes", () => {
  it("separates overlapping grains and applies a small damped bounce", () => {
    const first = body(0, 2);
    const second = body(3, -2);
    expect(resolveGrainCollisions([first, second])).toBe(1);
    expect(second.position.x - first.position.x).toBeGreaterThanOrEqual(4);
    expect(first.surfaceVelocity.x).toBeLessThan(0);
    expect(second.surfaceVelocity.x).toBeGreaterThan(0);
    expect(first.surfaceVelocity.x + second.surfaceVelocity.x).toBeCloseTo(0);
  });

  it("handles coincident centers and ignores grains already eaten", () => {
    const first = body(0, 0);
    const second = body(0, 0);
    const eaten = { ...body(0, 0), eaten: true };
    expect(resolveGrainCollisions([first, second, eaten])).toBe(1);
    expect(Math.abs(first.position.x - second.position.x)).toBeGreaterThanOrEqual(4);
    expect(eaten.position.x).toBe(0);
  });

  it("does not produce contacts across distant hash cells", () => {
    const bodies = Array.from({ length: 1500 }, (_, index) => body(index * 12, 0));
    expect(resolveGrainCollisions(bodies)).toBe(0);
  });

  it("drifts with the current and retains its full radius at the bank", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    Object.assign(food.position, { x: 420, y: 180 });
    const initial = food.position.x;
    for (let frame = 0; frame < 600; frame++) food.update(1 / 60, bounds, null, { x: 30, y: 0 });
    expect(food.position.x).toBeGreaterThan(initial);
    expect(food.position.x + food.collisionRadius).toBeLessThan(bounds.cx + bounds.rx);
    expect(food.view.alpha).toBe(1);
    expect(food.view.position.x).toBe(food.position.x);
    food.destroy();
  });

  it("leaves position and lifetime unchanged when paused", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    const position = { ...food.position };
    food.update(0, bounds, null, { x: 200, y: 200 });
    expect(food.position).toEqual(position);
    expect(food.afloatSeconds).toBe(0);
    food.destroy();
  });
});

describe("mouth-only consumption", () => {
  it("does not consume a pellet just because the fish center or tail is nearby", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
    Object.assign(food.position, { x: 240, y: 180 });
    Object.assign(food.previousPosition, food.position);
    expect(food.tryConsume({ x: 270, y: 180 }, { x: 271, y: 180 }, 2)).toBe(false);
    expect(food.eaten).toBe(false);
    expect(food.tryConsume({ x: 237, y: 180 }, { x: 240, y: 180 }, 2)).toBe(true);
    expect(food.eaten).toBe(true);
    expect(food.view.visible).toBe(false);
    expect(food.update(1 / 60, bounds)).toBe(true);
    expect(food.tryConsume({ x: 240, y: 180 }, { x: 240, y: 180 }, 2)).toBe(false);
    food.destroy();
  });

  it("uses relative swept circles so a low-frame-rate mouth cannot tunnel through a moving grain", () => {
    expect(sweptGrainContact({ x: 5, y: 0 }, { x: 7, y: 0 }, { x: 0, y: 0 }, { x: 12, y: 0 }, 3)).toBe(true);
    expect(sweptGrainContact({ x: 5, y: 8 }, { x: 7, y: 8 }, { x: 0, y: 0 }, { x: 12, y: 0 }, 3)).toBe(false);
  });

  it("wires the candidate fish to visible mouth geometry, not the historical center-distance shortcut", () => {
    const fish = readFileSync("src/engine/h-lotus/Fish.ts", "utf8");
    expect(fish).not.toContain("distance(this.position, this.targetFood.position) < 28");
    expect(fish).toContain("this.targetFood?.tryConsume(previousMouth, this.getMouthPosition(), this.getMouthRadius())");
    expect(fish).toContain("this.bodyWidth * this.view.scale.x * 0.45");
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain('import { Fish } from "./Fish"');
    expect(engine).toContain("resolveGrainCollisions(this.foods)");
  });
});

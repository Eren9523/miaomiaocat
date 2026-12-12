import { describe, expect, it, vi } from "vitest";
import { normalizeSceneColor, sceneColorMatrix, readSceneColor } from "@/src/engine/h-lotus/sceneColor";
import { FoodPellet } from "@/src/engine/h-lotus/FoodPellet";
import { Fish } from "@/src/engine/h-lotus/Fish";
import { Texture, TextureSource } from "pixi.js";
import { FlowField } from "@/src/engine/accepted-h/FlowField";

vi.mock("pixi.js", async importOriginal => ({
  ...await importOriginal<typeof import("pixi.js")>(),
  BlurFilter: class { destroy() {} },
}));

const bounds = { cx: 240, cy: 180, rx: 210, ry: 150 };
const floatFood = () => {
  const food = new FoodPellet({ x: 240, y: 180 }, bounds);
  for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
  return food;
};

describe("neutral, bounded scene grading", () => {
  it("is exactly identity by default and leaves alpha unchanged", () => {
    expect(sceneColorMatrix({})).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    expect(sceneColorMatrix({ exposure: 0.6, tint: 1 }).slice(15)).toEqual([0, 0, 0, 1, 0]);
  });
  it("bounds corrupt saved values and restores missing values", () => {
    expect(normalizeSceneColor({ saturation: 999, exposure: NaN })).toMatchObject({ saturation: 1.6, exposure: 0 });
    expect(readSceneColor({ getItem: () => "broken" })).toEqual(normalizeSceneColor());
    expect(readSceneColor({ getItem: () => "null" })).toEqual(normalizeSceneColor());
  });
  it("increases red and decreases blue with warmth, without changing alpha", () => {
    const matrix = sceneColorMatrix({ warmth: 1 });
    expect(matrix[0]).toBeGreaterThan(1);
    expect(matrix[12]).toBeLessThan(1);
  });
});

describe("bounded food lifecycle and exclusive pursuit", () => {
  it("is not edible in flight, reserves a grain for one fish, then releases stale claims", () => {
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    expect(food.available).toBe(false);
    for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
    const first = {}, second = {};
    food.claim(first);
    expect(food.availableFor(first)).toBe(true);
    expect(food.availableFor(second)).toBe(false);
    for (let frame = 0; frame < 36; frame++) food.update(1 / 60, bounds);
    expect(food.availableFor(second)).toBe(true);
    food.destroy();
  });
  it.each([30, 60, 120])("retires outlet food smoothly in three seconds at %i fps", rate => {
    const food = floatFood();
    food.retire();
    expect(food.available).toBe(false);
    for (let frame = 0; frame < rate; frame++) food.update(1 / rate, bounds);
    expect(food.view.alpha).toBeGreaterThan(0);
    expect(food.view.alpha).toBeLessThan(1);
    for (let frame = 0; frame < rate * 2 + 2; frame++) food.update(1 / rate, bounds);
    expect(food.expired).toBe(true);
    expect(food.eaten).toBe(false);
    food.destroy();
  });
  it("assigns different grains to different fish and releases retired targets", () => {
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const fishes = [0, 1].map(index => new Fish(texture, bounds, null, 0.5, 25, { spawnPoint: { x: 220 + index * 20, y: 180 } }));
    const foods = [floatFood(), floatFood()];
    fishes.forEach(fish => fish.seekFoodAt({ x: 240, y: 180 }, foods, bounds, null));
    expect(fishes[0].target).not.toBe(fishes[1].target);
    foods.forEach(food => food.retire());
    fishes.forEach(fish => fish.update(1 / 60, 1, bounds, null, foods, new FlowField(), fishes));
    expect(fishes.every(fish => fish.state === "wander")).toBe(true);
    fishes.forEach(fish => fish.destroy());
    foods.forEach(food => food.destroy());
    texture.destroy(true);
  });
  it("gives up an uneaten target instead of circling it forever", () => {
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const fish = new Fish(texture, bounds, null, 0.5, 25, { spawnPoint: { x: 80, y: 180 } });
    const food = floatFood();
    Object.assign(food.position, { x: 350, y: 180 });
    fish.seekFoodAt(food.position, [food], bounds, null);
    expect(fish.state).toBe("seekFood");
    const flow = new FlowField();
    flow.setBounds(bounds);
    for (let frame = 0; frame < 425; frame++) {
      Object.assign(fish.position, { x: 80, y: 180 });
      fish.update(1 / 60, frame / 60, bounds, null, [food], flow, [fish]);
    }
    expect(food.eaten).toBe(false);
    expect(fish.state).toBe("wander");
    expect(food.availableFor({})).toBe(true);
    fish.destroy(); food.destroy(); texture.destroy(true);
  });
  it.each([30, 60, 120])("creates bounded tail wakes during real swimming at %i fps", rate => {
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const wakes: number[] = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    const fish = new Fish(texture, bounds, null, 0.5, 25, { spawnPoint: { x: 240, y: 180 }, onTailWake: (_point, strength) => wakes.push(strength) });
    const flow = new FlowField(); flow.setBounds(bounds);
    for (let frame = 0; frame < rate * 2.5; frame++) fish.update(1 / rate, frame / rate, bounds, null, [], flow, [fish]);
    expect(wakes.length).toBeGreaterThan(1);
    expect(wakes.length).toBeLessThan(10);
    expect(wakes.every(strength => strength > 0 && strength <= 1)).toBe(true);
    random.mockRestore(); fish.destroy(); texture.destroy(true);
  });
});

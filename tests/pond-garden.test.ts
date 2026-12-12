import { describe, expect, it, vi } from "vitest";
import { Texture, TextureSource } from "pixi.js";
import { Fish } from "@/src/engine/h-lotus/Fish";
import { pondFishLength, selectKoi, isLayeredBed } from "@/src/engine/h-lotus/gardenPond";
import { statSync } from "node:fs";

vi.mock("pixi.js", async original => ({
  ...await original<typeof import("pixi.js")>(),
  BlurFilter: class { destroy() {} },
}));

describe("garden pond", () => {
  it("uses live illumination by default with the old composition still reachable", () => {
    expect(isLayeredBed("")).toBe(true);
    expect(isLayeredBed("?lotusBed=layered")).toBe(true);
    expect(isLayeredBed("?lotusBed=baked")).toBe(false);
  });

  it.each([5, 7])("keeps a balanced, distinct shoal of %i fish", count => {
    const pool = Array.from({length: 26}, (_, i) => ({ key: "fish." + i }));
    const result = selectKoi(pool, count);
    expect(new Set(result.map(fish => fish.key)).size).toBe(count);
    expect(result.slice(0, 3).map(fish => fish.key)).toEqual(["fish.0", "fish.1", "fish.6"]);
    expect(pool).toHaveLength(26);
    expect(selectKoi(pool.slice(15), count)).toHaveLength(count);
  });

  it("keeps the fish, mouth and shadows on the same scale on resize", () => {
    const bounds = { cx: 500, cy: 360, rx: 400, ry: 320 };
    const texture = new Texture({ source: new TextureSource({width: 150, height: 65}) });
    const fish = new Fish(texture, bounds, null, 1, 25, {spawnPoint: {x: 600, y: 280}});
    const radius = fish.getMouthRadius();
    const next = { cx: 250, cy: 180, rx: 200, ry: 160 };
    fish.reflow(bounds, next, pondFishLength(500, 0, false));
    expect(fish.position).toEqual({ x: 300, y: 140 });
    expect(fish.getMouthRadius()).toBeCloseTo(radius * 101 / 150);
    fish.reflow(next, bounds, pondFishLength(1000, 0, false));
    expect(fish.position).toEqual({ x: 600, y: 280 });
    expect(fish.getMouthRadius()).toBeCloseTo(radius);
    fish.destroy();
    texture.destroy(true);
  });

  it("bounds the four shared environment layers", () => {
    const bytes = ["bed", "rim", "flowers", "grasses"].reduce((sum, layer) =>
      sum + statSync("public/assets/pond-lotus/" + layer + "-garden.webp").size, 0);
    expect(bytes).toBeLessThan(1050000);
  });
});

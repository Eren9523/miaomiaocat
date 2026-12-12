import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { Texture, TextureSource } from "pixi.js";
import { makeWaterDomainPixels } from "@/src/engine/h-lotus/waterDomain";
import { grassBend } from "@/src/engine/h-lotus/grassMotion";
import { pushGrainsFromMouth, resolveGrainCollisions, type FloatingGrain } from "@/src/engine/h-lotus/foodPhysics";
import { FoodPellet } from "@/src/engine/h-lotus/FoodPellet";
import { Fish } from "@/src/engine/h-lotus/Fish";
import { FlowField } from "@/src/engine/accepted-h/FlowField";

vi.mock("pixi.js", async importOriginal => ({ ...await importOriginal<typeof import("pixi.js")>(), BlurFilter: class { destroy() {} } }));

describe("shore refraction shader contracts", () => {
  it("matches shared uniform precision and preserves the undisplaced shoreline alpha", () => {
    const shader = readFileSync("src/engine/h-lotus/ShoreRefractionFilter.ts", "utf8");
    expect(shader).toContain("uniform highp vec4 uInputSize;");
    expect(shader).toContain("manager.calculateSpriteMatrix(this.mapping.uniforms.uWaveMatrix, this.interaction)");
    expect(shader).not.toContain("vTextureCoord * uInputSize.xy + uOutputFrame.xy");
    expect(shader).toContain("vec4(color * original.a, original.a)");
    expect(shader).toContain("original.a * 0.98");
    expect(shader).not.toContain("shifted.a > 0.995");
    expect(shader).toContain("smoothstep(0.018, 0.05");
  });
  it("does not assume that the actual bed artwork is fully opaque", async () => {
    const bed = await sharp("public/assets/pond-lotus/bed-diffuse-v1.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height } = bed.info;
    let rejectedByOldThreshold = 0;
    let samples = 0;
    for (let row = Math.floor(height * 0.35); row < height * 0.65; row++) {
      for (let column = Math.floor(width * 0.35); column < width * 0.65; column++) {
        const alpha = bed.data[(row * width + column) * 4 + 3] / 255;
        expect(alpha).toBeGreaterThan(0.9);
        if (alpha <= 0.995) rejectedByOldThreshold++;
        samples++;
      }
    }
    expect(rejectedByOldThreshold / samples).toBeGreaterThan(0.95);
  });
});

describe("water coverage follows artwork, not fish bounds or a rectangle", () => {
  it("extends connected water past the old outlet rectangle without flooding dry stone", () => {
    const width = 20, height = 20;
    const mask = new Uint8ClampedArray(width * height * 4);
    const art = new Uint8ClampedArray(mask.length);
    mask[(10 * width + 10) * 4 + 3] = 255;
    for (let row = 10; row < 20; row++) for (let column = 10; column < 19; column++) art.set([80, 140, 125, 255], (row * width + column) * 4);
    art.set([190, 181, 158, 255], (12 * width + 13) * 4);
    const result = makeWaterDomainPixels(mask, art, width, height);
    expect(result[(19 * width + 18) * 4 + 3]).toBe(255);
    expect(result[(12 * width + 13) * 4 + 3]).toBe(0);
    expect(mask[(19 * width + 18) * 4 + 3]).toBe(0);
  });
  it("fills real-art shore and outlet pixels omitted by the fish activity map", async () => {
    const art = await sharp("public/assets/pond-lotus/bed-diffuse-v1.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const original = await sharp("public/assets/pond-h/layered/v3/activity-mask.png").resize(art.info.width, art.info.height).ensureAlpha().raw().toBuffer();
    const primary = new Uint8ClampedArray(original);
    for (let offset = 0; offset < primary.length; offset += 4) primary[offset + 3] = original[offset + 1] > 130 && original[offset + 1] > original[offset] * 1.45 && original[offset + 1] > original[offset + 2] * 1.45 ? 255 : 0;
    const result = makeWaterDomainPixels(primary, new Uint8ClampedArray(art.data), art.info.width, art.info.height);
    let addedShore = 0, addedOutletTip = 0;
    for (let row = 0; row < art.info.height; row++) for (let column = 0; column < art.info.width; column++) {
      const offset = (row * art.info.width + column) * 4;
      if (primary[offset + 3] === 0 && result[offset + 3] > 96) {
        if (column / art.info.width > 0.9) addedShore++;
        if (row / art.info.height > 0.94) addedOutletTip++;
      }
    }
    expect(addedShore).toBeGreaterThan(100);
    expect(addedOutletTip).toBeGreaterThan(100);
  });
});

describe("rooted plants", () => {
  it("keeps roots fixed and bends tips in a bounded continuous breeze", () => {
    for (let time = 0; time < 30; time += 0.1) {
      expect(grassBend(time, 0.7, 0, 100)).toBeCloseTo(0);
      expect(Math.abs(grassBend(time, 0.7, 100, 100))).toBeLessThan(6.5);
      expect(Math.abs(grassBend(time + 1 / 60, 0.7, 100, 100) - grassBend(time, 0.7, 100, 100))).toBeLessThan(0.2);
    }
    expect(grassBend(1, 0.7, 100, 100)).not.toBe(grassBend(2, 0.7, 100, 100));
  });
});

describe("mouth pushes grains before a visible bite consumes one", () => {
  it("transfers a mouth impulse through touching grains without deleting them", () => {
    const grain = (horizontal: number): FloatingGrain => ({ position: { x: horizontal, y: 0 }, surfaceVelocity: { x: 0, y: 0 }, collisionRadius: 4, eaten: false });
    const grains = [grain(5), grain(12)];
    expect(pushGrainsFromMouth(grains, { x: -1, y: 0 }, { x: 1, y: 0 }, 2, 1 / 60)).toBe(1);
    expect(resolveGrainCollisions(grains)).toBeGreaterThan(0);
    expect(grains[1].position.x).toBeGreaterThan(12);
    expect(grains[1].surfaceVelocity.x).toBeGreaterThan(0);
    expect(grains.every(grain => !grain.eaten)).toBe(true);
    expect(grains.every(grain => Math.hypot(grain.surfaceVelocity.x, grain.surfaceVelocity.y) <= 36)).toBe(true);
    const before = JSON.stringify(grains);
    expect(pushGrainsFromMouth(grains, { x: -1, y: 0 }, { x: 1, y: 0 }, 2, 0)).toBe(0);
    expect(JSON.stringify(grains)).toBe(before);
  });
  it("does not eat on first touch; the head animation precedes swallowing", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    const bounds = { cx: 240, cy: 180, rx: 210, ry: 150 };
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const fish = new Fish(texture, bounds, null, 0.7, 25, { spawnPoint: { x: 240, y: 180 } });
    const food = new FoodPellet({ x: 240, y: 180 }, bounds);
    for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
    Object.assign(food.position, fish.getMouthPosition());
    Object.assign(food.previousPosition, food.position);
    fish.seekFoodAt(food.position, [food], bounds, null);
    const flow = new FlowField(); flow.setBounds(bounds);
    fish.update(1 / 60, 0, bounds, null, [food], flow, [fish]);
    expect(fish.state).toBe("eating");
    expect(food.eaten).toBe(false);
    let maximumPeck = 0;
    for (let frame = 1; frame < 60; frame++) {
      const previousMouth = fish.getMouthPosition();
      food.update(1 / 60, bounds);
      fish.update(1 / 60, frame / 60, bounds, null, [food], flow, [fish]);
      if (!fish.isDrawingFood(food)) pushGrainsFromMouth([food], previousMouth, fish.getMouthPosition(), fish.getMouthRadius(), 1 / 60);
      maximumPeck = Math.max(maximumPeck, fish.peckAmount);
    }
    expect(maximumPeck).toBeGreaterThan(0.8);
    expect(food.eaten).toBe(true);
    random.mockRestore(); fish.destroy(); food.destroy(); texture.destroy(true);
  });
});

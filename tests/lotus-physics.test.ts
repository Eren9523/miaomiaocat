import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LOTUS_FRAMES, LOTUS_LAYOUT } from "@/src/engine/h-lotus/lotusLayout";
import { getLotusStemRadius, LOTUS_LIMITS, LotusSimulation, makeLotusBody, resolveLotusContact, stepLotus } from "@/src/engine/h-lotus/lotusPhysics";

const still = { x: 0, y: 0, height: 0 };

describe("stiff anchored lotus leaves", () => {
  it("has a unique leaf for every explicitly registered baked shadow", () => {
    expect(LOTUS_LAYOUT.length).toBeGreaterThan(17);
    expect(new Set(LOTUS_LAYOUT.map(leaf => leaf.id)).size).toBe(LOTUS_LAYOUT.length);
    for (const leaf of LOTUS_LAYOUT) {
      expect(leaf.shadowX - leaf.x).toBe(5);
      expect(leaf.shadowY - leaf.y).toBe(8);
      expect(LOTUS_FRAMES[leaf.frame]).toBeDefined();
    }
    for (const [left, top, width, height] of LOTUS_FRAMES) {
      expect(left + width).toBeLessThanOrEqual(1448);
      expect(top + height).toBeLessThanOrEqual(1086);
    }
  });

  it("lets a fish pass under the leaf edge without touching the central stem", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const fish = { position: { x: -42, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 };
    expect(resolveLotusContact(leaf, fish)).toBe(false);
    expect(leaf.velocity).toEqual({ x: 0, y: 0 });
    expect(fish.velocity.x).toBe(80);
  });

  it("retains reviewed shadow identities without registering stones or bare water", () => {
    const rejectedIds = [6, 11, 13, 14, 15, 16, 17, 18, 41, 47, 53, 54, 67];
    for (const id of rejectedIds) {
      expect(LOTUS_LAYOUT.some(leaf => leaf.id === `lotus-${String(id).padStart(2, "0")}`)).toBe(false);
    }
    expect(LOTUS_LAYOUT.find(leaf => leaf.id === "lotus-44")).toMatchObject({ x: 358, y: 565, frame: 9 });
    expect(LOTUS_LAYOUT.find(leaf => leaf.id === "lotus-112")).toMatchObject({ shadowX: 858, shadowY: 355, radius: 18 });
  });

  it("transfers a local contact impulse and applies a reaction to the fish", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const distant = makeLotusBody("distant", { x: 300, y: 300 }, 40);
    const fish = { position: { x: -10, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 };
    expect(resolveLotusContact(leaf, fish)).toBe(true);
    expect(resolveLotusContact(distant, fish)).toBe(false);
    expect(leaf.velocity.x).toBeGreaterThan(0);
    expect(fish.velocity.x).toBeLessThan(80);
    expect(distant.velocity).toEqual({ x: 0, y: 0 });
  });

  it("does not kick the leaf again as the fish leaves the stem", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const fish = { position: { x: 10, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 1 };
    expect(resolveLotusContact(leaf, fish)).toBe(false);
    expect(leaf.velocity).toEqual({ x: 0, y: 0 });
  });

  it("does not repeatedly pump energy while the same fish overlaps a stem", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const simulation = new LotusSimulation([leaf]);
    const contactKey = {};
    for (let frame = 0; frame < 120; frame++) simulation.update(1 / 60, [{ contactKey, position: { x: -10, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 }], () => still);
    expect(simulation.contactSteps).toBe(1);
    expect(Math.abs(leaf.offset.x)).toBeLessThan(0.01);
  });

  it("shudders for several small reversals and then settles", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    resolveLotusContact(leaf, { position: { x: -10, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 });
    let previous = 0;
    let reversals = 0;
    let peak = 0;
    for (let step = 0; step < 240; step++) {
      stepLotus(leaf, 1 / 120, still);
      peak = Math.max(peak, Math.abs(leaf.offset.x));
      if (Math.abs(leaf.offset.x) > 0.025 && Math.sign(leaf.offset.x) !== Math.sign(previous)) {
        if (previous !== 0) reversals++;
        previous = leaf.offset.x;
      }
    }
    expect(reversals).toBeGreaterThanOrEqual(3);
    expect(peak).toBeGreaterThan(0.8);
    expect(peak).toBeLessThan(2.4);
    expect(Math.abs(leaf.offset.x)).toBeLessThan(0.01);
  });

  it("slightly enlarges the stem and contact impulse without loosening the rigid limit", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    expect(getLotusStemRadius(leaf)).toBeCloseTo(5.6);
    resolveLotusContact(leaf, { position: { x: -12, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 });
    expect(leaf.velocity.x).toBeCloseTo(46.4);
    expect(LOTUS_LIMITS.offsetRadius).toBe(0.06);
  });

  it("rocks in response to a passing water pulse without a fish or direct kick", () => {
    const leaf = makeLotusBody("wave", { x: 0, y: 0 }, 32);
    const simulation = new LotusSimulation([leaf]);
    let peak = 0;
    let rotation = 0;
    for (let frame = 0; frame < 180; frame++) {
      const water = frame < 12 ? { x: 0.45, y: 0.2, height: 0.65 } : still;
      simulation.update(1 / 60, [], () => water);
      peak = Math.max(peak, Math.hypot(leaf.offset.x, leaf.offset.y));
      rotation = Math.max(rotation, Math.abs(leaf.angle));
    }
    expect(simulation.contactSteps).toBe(0);
    expect(peak).toBeGreaterThan(0.8);
    expect(peak).toBeLessThanOrEqual(1.92);
    expect(rotation).toBeGreaterThan(0.005);
    expect(Math.hypot(leaf.offset.x, leaf.offset.y)).toBeLessThan(0.01);
  });

  it("handles an exact-center hit without a zero normal or NaN", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    expect(resolveLotusContact(leaf, { position: { x: 0, y: 0 }, velocity: { x: 80, y: 0 }, radius: 8, surface: 0 })).toBe(true);
    expect(leaf.velocity.x).toBeGreaterThan(0);
    expect(Number.isFinite(leaf.velocity.y)).toBe(true);
  });

  it("bounds displacement and rotation even under repeated strong contacts", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const simulation = new LotusSimulation([leaf]);
    for (let frame = 0; frame < 1200; frame++) {
      simulation.update(1 / 60, [{ position: { x: -10, y: 4 }, velocity: { x: 1000, y: 300 }, radius: 8, surface: 1 }], () => ({ x: 500, y: 500, height: 500 }));
      expect(Math.hypot(leaf.offset.x, leaf.offset.y)).toBeLessThanOrEqual(40 * LOTUS_LIMITS.offsetRadius + 1e-9);
      expect(Math.abs(leaf.angle)).toBeLessThanOrEqual(LOTUS_LIMITS.angle);
      expect(Number.isFinite(leaf.velocity.x)).toBe(true);
    }
  });

  it("settles after contact rather than wobbling indefinitely", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    leaf.velocity.x = 30;
    leaf.angularVelocity = 0.8;
    for (let frame = 0; frame < 240; frame++) stepLotus(leaf, 1 / 120, still);
    expect(Math.abs(leaf.offset.x)).toBeLessThan(0.01);
    expect(Math.abs(leaf.angle)).toBeLessThan(0.0001);
  });

  it("matches 30, 60, and 120 fps using a fixed simulation step", () => {
    const results = [30, 60, 120].map(rate => {
      const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
      const simulation = new LotusSimulation([leaf]);
      for (let frame = 0; frame < rate * 2; frame++) simulation.update(1 / rate, [], () => ({ x: 0.5, y: 0.2, height: 0.4 }));
      return leaf;
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[1]).toEqual(results[2]);
  });

  it("keeps paused input still and caps a resumed long frame", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const simulation = new LotusSimulation([leaf]);
    simulation.update(0, [], () => ({ x: 1, y: 1, height: 1 }));
    expect(leaf.offset).toEqual({ x: 0, y: 0 });
    simulation.update(300, [], () => ({ x: 1, y: 1, height: 1 }));
    expect(Math.hypot(leaf.offset.x, leaf.offset.y)).toBeLessThanOrEqual(2.4);
  });

  it("retains the frozen wave equation apart from opt-in outlet absorption and the read-only sampler", () => {
    const original = readFileSync("src/engine/accepted-h/WaterRipples.ts", "utf8").replaceAll("\r\n", "\n").trim();
    const derivative = readFileSync("src/engine/h-lotus/WaterRipples.ts", "utf8")
      .replaceAll("\r\n", "\n")
      .replace('../accepted-h/PondBoundary', './PondBoundary')
      .replaceAll('(Pick<PondBoundary, "contains"> & { attenuationAt?: (point: { x: number; y: number }) => number })', 'PondBoundary')
      .replace(/        const attenuation = [^\n]+\n/, "")
      .replace('prev[i] = next * attenuation', 'prev[i] = next')
      .replace(/  sampleAt\([\s\S]*?(?=  destroy\(\))/, "").trim();
    expect(derivative).toBe(original);
  });

  it("draws fish below rigid leaf sprites and removes broad mesh bumps", () => {
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine.indexOf("this.scene.addChild(this.fishLayer)")).toBeLessThan(engine.indexOf("this.scene.addChild(this.waterDecorLayer)"));
    expect(engine).not.toContain("updateLotusInteractions");
    expect(engine).not.toContain("bumpLotusAt");
    const layer = readFileSync("src/engine/h-lotus/LotusLayer.ts", "utf8");
    expect(layer).not.toContain("Mesh");
  });
});

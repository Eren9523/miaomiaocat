import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LotusFishCoupling, type SwimmingFish } from "@/src/engine/h-lotus/lotusFishCoupling";
import { LotusSimulation, makeLotusBody } from "@/src/engine/h-lotus/lotusPhysics";
import { captureReviewFish, placeReviewFish, restoreReviewFish, type ReviewFish } from "@/src/engine/h-lotus/lotusReviewPose";

const rect = { x: 0, y: 0, w: 1448, h: 1086 };
const still = { x: 0, y: 0, height: 0 };
const makeFish = (): SwimmingFish => ({ position: { x: 200, y: 100 }, velocity: { x: 80, y: 0 }, view: { width: 80, height: 20, rotation: 0 }, state: "wander", target: { x: 200, y: 100 } });

describe("real fish to lotus coupling", () => {
  it("locates the head instead of waiting for the fish center to penetrate", () => {
    const fish = makeFish();
    fish.view.rotation = Math.PI / 2;
    const proxy = new LotusFishCoupling().sample(fish, { x: 100, y: 50, w: 724, h: 543 }, 1 / 60);
    expect(proxy.position.x).toBeCloseTo(200);
    expect(proxy.position.y).toBeCloseTo(148);
    expect(proxy.radius).toBe(8);
    expect(proxy.surface).toBe(0);
  });

  it("eases the feeding depth proxy in and out instead of switching instantly", () => {
    const fish = makeFish();
    const coupling = new LotusFishCoupling();
    coupling.sample(fish, rect, 1 / 60);
    fish.state = "eating";
    const rising = coupling.sample(fish, rect, 1 / 60);
    expect(rising.previousSurface).toBe(0);
    expect(rising.surface).toBeGreaterThan(0);
    expect(rising.surface).toBeLessThan(0.15);
    for (let frame = 0; frame < 60; frame++) coupling.sample(fish, rect, 1 / 60);
    fish.state = "wander";
    const sinking = coupling.sample(fish, rect, 1 / 60);
    expect(sinking.surface).toBeGreaterThan(0.8);
    for (let frame = 0; frame < 60; frame++) coupling.sample(fish, rect, 1 / 60);
    expect(coupling.sample(fish, rect, 1 / 60).surface).toBe(0);
  });

  it("does not turn distant food seeking into a shallow collision", () => {
    const fish = makeFish();
    fish.state = "seekFood";
    fish.target = { x: 900, y: 900 };
    expect(new LotusFishCoupling().sample(fish, rect, 0.1).surface).toBe(0);
  });

  it("resets motion history across resize or controlled pose restoration", () => {
    const fish = makeFish();
    const coupling = new LotusFishCoupling();
    coupling.sample(fish, rect, 1 / 60);
    fish.position.x = 600;
    coupling.reset(fish);
    const proxy = coupling.sample(fish, rect, 1 / 60);
    expect(proxy.previousPosition).toEqual(proxy.position);
  });

  it("detects a crossing between rendered frames instead of tunneling", () => {
    const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
    const simulation = new LotusSimulation([leaf]);
    simulation.update(1 / 30, [{ previousPosition: { x: -55, y: 0 }, position: { x: 55, y: 0 }, velocity: { x: 3300, y: 0 }, radius: 8, surface: 1 }], () => still);
    expect(simulation.contactSteps).toBeGreaterThan(0);
    expect(simulation.lastContactId).toBe("test");
    expect(leaf.offset.x).toBeGreaterThan(0);
  });

  it("keeps moving-contact response close across 30, 60 and 120 fps", () => {
    const peaks = [30, 60, 120].map(rate => {
      const leaf = makeLotusBody("test", { x: 0, y: 0 }, 40);
      const simulation = new LotusSimulation([leaf]);
      let peak = 0;
      const contactKey = {};
      for (let frame = 1; frame <= rate * 2; frame++) {
        simulation.update(1 / rate, [{ contactKey, previousPosition: { x: -70 + (frame - 1) / rate * 90, y: 7 }, position: { x: -70 + frame / rate * 90, y: 7 }, velocity: { x: 90, y: 0 }, radius: 8, surface: 1 }], () => still);
        peak = Math.max(peak, Math.hypot(leaf.offset.x, leaf.offset.y));
      }
      return peak;
    });
    expect(Math.min(...peaks)).toBeGreaterThan(0.5);
    expect(Math.max(...peaks) - Math.min(...peaks)).toBeLessThan(0.1);
  });
});

describe("honest review controls", () => {
  it("moves the shadow with the fish and restores the complete public pose", () => {
    const point = (x: number, y: number) => ({ x, y, set(nextX: number, nextY: number) { this.x = nextX; this.y = nextY; } });
    const fish: ReviewFish = { ...makeFish(), view: { position: point(200, 100), rotation: 0.4 }, shadow: { position: point(204, 108), rotation: 0.3 } };
    const original = captureReviewFish(fish);
    placeReviewFish(fish, { x: 350, y: 220 }, { x: 50, y: 0 }, true, original);
    expect(fish.shadow.position.x).toBe(354);
    expect(fish.shadow.position.y).toBe(228);
    expect(fish.view.rotation).toBe(fish.shadow.rotation);
    expect(fish.state).toBe("eating");
    restoreReviewFish(fish, original);
    expect(captureReviewFish(fish)).toEqual(original);
    expect(fish.view.position.x).toBe(fish.position.x);
    expect(fish.view.position.y).toBe(fish.position.y);
  });

  it("runs review fish through the normal coupling and never injects a second contact", () => {
    const review = readFileSync("src/engine/h-lotus/lotusReview.ts", "utf8");
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(review).not.toContain("resolveLotusContact");
    expect(review).not.toContain("onFeedRequest");
    expect(engine).toContain("feed: point => this.feedAt(point)");
    expect(engine).toContain("ripple: point => this.disturbWaterAt(point, 5)");
    expect(engine).toContain("this.disturbWaterAt(local, 5)");
    expect(engine.indexOf("this.lotusReview?.beforeFishUpdate(deltaSeconds)")).toBeLessThan(engine.indexOf("this.lotusLayer?.update(deltaSeconds"));
    expect(engine.indexOf("this.lotusReview?.afterUpdate(deltaSeconds)")).toBeGreaterThan(engine.indexOf("this.lotusLayer?.update(deltaSeconds"));
    expect(engine.indexOf("this.lotusReview?.destroy()")).toBeLessThan(engine.indexOf("this.fish.splice(0)"));
  });

  it("keeps surface ripple strokes below the opaque leaves", () => {
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    const ripple = engine.indexOf("this.scene.addChild(this.rippleLayer)");
    expect(ripple).toBeGreaterThanOrEqual(0);
    expect(ripple).toBeLessThan(engine.indexOf("this.scene.addChild(this.waterDecorLayer)"));
  });
});

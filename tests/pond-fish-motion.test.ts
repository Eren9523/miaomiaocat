import { describe, expect, it, vi } from "vitest";
import { Texture, TextureSource, type MeshSimple } from "pixi.js";
import { Fish } from "@/src/engine/h-lotus/Fish";
import { FoodPellet } from "@/src/engine/h-lotus/FoodPellet";
import { FlowField } from "@/src/engine/accepted-h/FlowField";
import { drawFoodTowardMouth, feedingSpeed, integrateSwimVelocity, swimDrive } from "@/src/engine/h-lotus/fishMotion";
import { pushGrainsFromMouth, resolveGrainCollisions } from "@/src/engine/h-lotus/foodPhysics";

vi.mock("pixi.js", async importOriginal => ({ ...await importOriginal<typeof import("pixi.js")>(), BlurFilter: class { destroy() {} } }));

describe("feeding approach and local suction", () => {
  it("brakes before the mouth reaches food and slows rather than orbiting a target behind it", () => {
    expect(feedingSpeed(2, 0, 50, 25)).toBeLessThan(feedingSpeed(60, 0, 50, 25) * 0.1);
    expect(feedingSpeed(60, Math.PI, 50, 25)).toBeLessThan(feedingSpeed(60, 0, 50, 25) * 0.1);
  });
  it("only draws nearby food ahead of an opening mouth, without teleporting or consuming it", () => {
    const grain = { position: { x: 8, y: 0 }, surfaceVelocity: { x: 0, y: 0 }, collisionRadius: 3, eaten: false };
    expect(drawFoodTowardMouth(grain, { x: 0, y: 0 }, { x: 1, y: 0 }, 15, 1, 1 / 60)).toBe(true);
    expect(grain.surfaceVelocity.x).toBeLessThan(0);
    expect(grain.position).toEqual({ x: 8, y: 0 });
    expect(grain.eaten).toBe(false);
    expect(drawFoodTowardMouth(grain, { x: 0, y: 0 }, { x: -1, y: 0 }, 15, 1, 1 / 60)).toBe(false);
    expect(drawFoodTowardMouth(grain, { x: 0, y: 0 }, { x: 1, y: 0 }, 4, 1, 1 / 60)).toBe(false);
  });
  it.each([30, 60, 120])("captures food from different headings at %i fps without pushing it away indefinitely", rate => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    const bounds = { cx: 300, cy: 240, rx: 270, ry: 210 };
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const flow = new FlowField(); flow.setBounds(bounds);
    const results: number[] = [];
    const trace: unknown[] = [];
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const fish = new Fish(texture, bounds, null, 0.5, 32, { spawnPoint: { x: 300, y: 240 } });
      const food = new FoodPellet({ x: 300, y: 240 }, bounds);
      for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
      Object.assign(food.position, { x: 300 + Math.cos(angle) * 95, y: 240 + Math.sin(angle) * 95 });
      Object.assign(food.previousPosition, food.position);
      food.surfaceVelocity.x = food.surfaceVelocity.y = 0;
      fish.seekFoodAt(food.position, [food], bounds, null);
      let capturedAt = Infinity;
      for (let frame = 0; frame < rate * 10; frame++) {
        food.update(1 / rate, bounds);
        const mouth = fish.getMouthPosition();
        fish.update(1 / rate, frame / rate, bounds, null, [food], flow, [fish]);
        if (fish.state === "eating") {
          fish.seekFoodAt(food.position, [food], bounds, null);
          expect(fish.state).toBe("eating");
        }
        if (!fish.isDrawingFood(food)) pushGrainsFromMouth([food], mouth, fish.getMouthPosition(), fish.getMouthRadius(), 1 / rate);
        resolveGrainCollisions([food]);
        if (angle === Math.PI && frame % (rate / 2) === 0) trace.push({ time: frame / rate, state: fish.motionState, position: { ...fish.position }, mouth: fish.getMouthPosition(), food: { ...food.position }, peck: fish.peckAmount });
        if (food.eaten) { capturedAt = frame / rate; break; }
        expect(Number.isFinite(fish.position.x + fish.position.y)).toBe(true);
      }
      results.push(capturedAt);
      fish.destroy(); food.destroy();
    }
    texture.destroy(true); random.mockRestore();
    expect(results.every(time => time < 8), JSON.stringify({ results, trace })).toBe(true);
  });
});

describe("swimming and resting cadence", () => {
  it("keeps a real fish's velocity from snapping to its head direction during a turn", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    const bounds = { cx: 500, cy: 500, rx: 480, ry: 480 };
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const fish = new Fish(texture, bounds, null, 0.5, 32, { spawnPoint: { x: 500, y: 500 } });
    const food = new FoodPellet({ x: 340, y: 500 }, bounds);
    for (let frame = 0; frame < 24; frame++) food.update(1 / 60, bounds);
    fish.seekFoodAt(food.position, [food], bounds, null);
    const flow = new FlowField(); flow.setBounds(bounds);
    let maximumSlip = 0;
    for (let frame = 0; frame < 45; frame++) {
      const previous = { ...fish.velocity };
      fish.update(1 / 60, frame / 60, bounds, null, [food], flow, [fish]);
      const speed = Math.hypot(fish.velocity.x, fish.velocity.y);
      maximumSlip = Math.max(maximumSlip, Math.abs(fish.velocity.y * Math.cos(fish.view.rotation) - fish.velocity.x * Math.sin(fish.view.rotation)) / Math.max(1, speed));
      expect(Math.hypot(fish.velocity.x - previous.x, fish.velocity.y - previous.y)).toBeLessThan(2);
    }
    expect(maximumSlip).toBeGreaterThan(0.06);
    fish.destroy(); food.destroy(); texture.destroy(true); random.mockRestore();
  });
  it("retains world momentum through a turn and bounds acceleration", () => {
    const velocity = { x: 30, y: 0 };
    const next = integrateSwimVelocity(velocity, { x: 0, y: 30 }, 2.6, 80, 1 / 60);
    expect(next.x).toBeGreaterThan(28);
    expect(next.y).toBeGreaterThan(0);
    expect(next.y).toBeLessThan(2);
    expect(Math.hypot(next.x - velocity.x, next.y - velocity.y)).toBeLessThanOrEqual(80 / 60 + 1e-6);
    expect(velocity).toEqual({ x: 30, y: 0 });
    expect(integrateSwimVelocity(velocity, { x: 0, y: 30 }, 2.6, 80, 0)).toEqual(velocity);
  });
  it.each([30, 60, 120])("coasts to rest instead of snapping to a stationary heading at %i fps", rate => {
    let velocity = { x: 30, y: 12 };
    let travelled = 0;
    for (let frame = 0; frame < rate; frame++) {
      velocity = integrateSwimVelocity(velocity, { x: 0, y: 0 }, 1.8, 80, 1 / rate);
      travelled += Math.hypot(velocity.x, velocity.y) / rate;
    }
    expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(Math.hypot(30, 12) * Math.exp(-1.8), 5);
    expect(travelled).toBeGreaterThan(14);
    expect(travelled).toBeLessThan(16);
  });
  it("alternates propulsion and glide, with continuous phase and low resting drive", () => {
    const samples = Array.from({ length: 300 }, (_, index) => swimDrive(index / 60, 0.8, false, false));
    expect(Math.max(...samples)).toBeGreaterThan(0.95);
    expect(Math.min(...samples)).toBeLessThan(0.2);
    expect(samples.slice(1).every((value, index) => Math.abs(value - samples[index]) < 0.05)).toBe(true);
    expect(swimDrive(0, 0, true, false)).toBeLessThan(0.05);
  });
  it("enters low-speed hovering without freezing its fins", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    const bounds = { cx: 300, cy: 240, rx: 270, ry: 210 };
    const texture = new Texture({ source: new TextureSource({ width: 100, height: 30 }) });
    const fish = new Fish(texture, bounds, null, 0.5, 32, { spawnPoint: { x: 300, y: 240 } });
    const flow = new FlowField(); flow.setBounds(bounds);
    const states = new Set<string>();
    let slowestHover = Infinity;
    let restingVertices: number[] | null = null;
    let finsMoved = false;
    for (let frame = 0; frame < 900; frame++) {
      fish.update(1 / 60, frame / 60, bounds, null, [], flow, [fish]);
      states.add(fish.motionState);
      if (fish.motionState === "hovering") {
        slowestHover = Math.min(slowestHover, Math.hypot(fish.velocity.x, fish.velocity.y));
        const vertices = Array.from((fish.view.children[0] as MeshSimple).geometry.getBuffer("aPosition").data);
        if (restingVertices) finsMoved ||= vertices.some((value, index) => Math.abs(value - restingVertices![index]) > 0.01);
        restingVertices = vertices;
      }
    }
    expect(states.has("hovering")).toBe(true);
    expect(states.has("gliding")).toBe(true);
    expect(slowestHover).toBeLessThan(4);
    expect(finsMoved).toBe(true);
    fish.destroy(); texture.destroy(true); random.mockRestore();
  });
});

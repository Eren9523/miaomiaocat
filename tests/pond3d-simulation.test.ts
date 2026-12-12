import { describe, expect, it } from "vitest";
import { isPondWater, POND_DEPTH, POND_WIDTH, PondSimulation } from "../src/engine/pond3d/PondSimulation";

function advance(sim: PondSimulation, seconds: number): void {
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) sim.step(1 / 60);
}

function squaredHeight(sim: PondSimulation): number {
  return sim.heights.reduce((sum, h) => sum + h * h, 0);
}

function world(sim: PondSimulation, col: number, row: number) {
  return { x: (col / (sim.cols - 1) - 0.5) * POND_WIDTH, z: (row / (sim.rows - 1) - 0.5) * POND_DEPTH };
}

describe("independent pond height field", () => {
  it("defines the requested dimensions, ports, and irregular bounded basin", () => {
    const sim = new PondSimulation();
    expect([POND_WIDTH, POND_DEPTH, sim.cols, sim.rows]).toEqual([12, 9, 96, 72]);
    expect(sim.heights).toBeInstanceOf(Float32Array);
    expect(sim.heights.length).toBe(96 * 72);
    expect(sim.inlet).toEqual({ x: -3.3, z: -2.3 });
    expect(sim.outlet).toEqual({ x: 3.65, z: 1.95 });
    for (const p of [{ x: 0, z: 0 }, sim.inlet, sim.outlet]) expect(isPondWater(p.x, p.z)).toBe(true);
    for (const [x, z] of [[5.1, 0], [-5.1, 0], [0, 3.35], [0, -3.35], [6, 4.5], [NaN, 0], [0, Infinity]]) {
      expect(isPondWater(x, z)).toBe(false);
    }
    // Equal elliptical radii on opposite shores do not imply equal membership.
    expect(isPondWater(4.92, 0)).toBe(true);
    expect(isPondWater(-4.92, 0)).toBe(false);
  });

  it("stays perfectly still without externally injected disturbances", () => {
    const sim = new PondSimulation();
    advance(sim, 2);
    expect(sim.heights.every((h) => h === 0)).toBe(true);
  });

  it("keeps buffer identity and samples the endpoint-grid layout bilinearly", () => {
    const sim = new PondSimulation();
    const buffer = sim.heights;
    expect(world(sim, 0, 0)).toEqual({ x: -6, z: -4.5 });
    expect(world(sim, 95, 71)).toEqual({ x: 6, z: 4.5 });
    const i = 35 * sim.cols + 47;
    sim.heights[i] = 0.1;
    sim.heights[i + 1] = 0.2;
    sim.heights[i + sim.cols] = 0.3;
    sim.heights[i + sim.cols + 1] = 0.4;
    const p = world(sim, 47.25, 35.75);
    expect(sim.sample(p.x, p.z)).toBeCloseTo(0.275, 7);
    const node = world(sim, 47, 35);
    expect(sim.sample(node.x, node.z)).toBeCloseTo(0.1, 7);
    sim.step(1 / 60);
    expect(sim.heights).toBe(buffer);
  });

  it("does not flip the z axis when disturbing and sampling", () => {
    const sim = new PondSimulation();
    sim.disturb(0, -1);
    expect(sim.sample(0, -1)).toBeGreaterThan(0);
    expect(sim.sample(0, 1)).toBe(0);
    const activeRows = Array.from(sim.heights, (h, i) => h > 0 ? Math.floor(i / sim.cols) : -1).filter((r) => r >= 0);
    expect(Math.max(...activeRows)).toBeLessThan(sim.rows / 2);
  });

  it("injects a local signed smooth displacement and resolves tiny radii", () => {
    const positive = new PondSimulation();
    const negative = new PondSimulation();
    positive.disturb(0, 0);
    negative.disturb(0, 0, -0.08);
    expect(positive.sample(0, 0)).toBeGreaterThan(0);
    expect(positive.sample(1, 0)).toBe(0);
    for (let i = 0; i < positive.heights.length; i++) expect(negative.heights[i] + positive.heights[i]).toBe(0);
    const tiny = new PondSimulation();
    tiny.disturb(0, 0, 0.08, 1e-12);
    expect(tiny.sample(0, 0)).toBeGreaterThan(0);
  });

  it("propagates beyond the original impulse support", () => {
    const sim = new PondSimulation();
    sim.disturb(0, 0);
    expect(sim.sample(0.8, 0)).toBe(0);
    let peak = 0;
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60);
      peak = Math.max(peak, Math.abs(sim.sample(0.8, 0)));
    }
    expect(peak).toBeGreaterThan(0.0001);
  });

  it("damps the late wave envelope after a single impulse", () => {
    const sim = new PondSimulation();
    sim.disturb(0, 0);
    const initial = squaredHeight(sim);
    advance(sim, 8);
    // Height² alone is not total energy and need not decrease at every step.
    let latePeak = 0;
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60);
      latePeak = Math.max(latePeak, squaredHeight(sim));
    }
    expect(latePeak).toBeLessThan(initial * 0.01);
  });

  it("keeps every dry node zero during shore impacts, with no outside sampling", () => {
    const sim = new PondSimulation();
    sim.disturb(sim.inlet.x, sim.inlet.z, 0.2, 1);
    sim.disturb(sim.outlet.x, sim.outlet.z, -0.2, 1);
    advance(sim, 1);
    for (let row = 0; row < sim.rows; row++) {
      for (let col = 0; col < sim.cols; col++) {
        const p = world(sim, col, row);
        if (!isPondWater(p.x, p.z)) expect(sim.heights[row * sim.cols + col]).toBe(0);
      }
    }
    expect(sim.sample(5.09, 0)).toBe(0);
    expect(sim.sample(-100, 100)).toBe(0);
  });

  it("accumulates substeps and is deterministic across frame partitions", () => {
    const a = new PondSimulation();
    const b = new PondSimulation();
    a.disturb(0.4, -0.3);
    b.disturb(0.4, -0.3);
    const before = a.heights.slice();
    a.step(1 / 240);
    expect(a.heights).toEqual(before);
    a.step(1 / 240);
    b.step(1 / 120);
    expect(a.heights).toEqual(b.heights);
    for (let i = 0; i < 60; i++) a.step(1 / 60);
    for (let i = 0; i < 30; i++) b.step(1 / 30);
    expect(a.heights).toEqual(b.heights);
  });

  it("caps large finite dt to twelve ticks and does not retain a backlog", () => {
    const a = new PondSimulation();
    const b = new PondSimulation();
    a.disturb(0, 0);
    b.disturb(0, 0);
    a.step(1 / 240);
    b.step(1 / 240);
    a.step(Number.MAX_VALUE);
    for (let i = 0; i < 12; i++) b.step(1 / 120);
    expect(a.heights).toEqual(b.heights);
    a.step(1 / 240);
    b.step(1 / 240);
    expect(a.heights).toEqual(b.heights);
  });

  it("ignores invalid time and disturbance arguments without poisoning state", () => {
    const sim = new PondSimulation();
    sim.disturb(0, 0);
    const before = sim.heights.slice();
    for (const dt of [0, -1, NaN, Infinity, -Infinity]) sim.step(dt);
    for (const bad of [NaN, Infinity, -Infinity]) {
      sim.disturb(bad, 0);
      sim.disturb(0, bad);
      sim.disturb(0, 0, bad);
      sim.disturb(0, 0, 0.08, bad);
      expect(sim.sample(bad, 0)).toBe(0);
      expect(sim.depthAt(0, bad)).toBe(0);
      expect(sim.flowAt(bad, 0)).toEqual({ x: 0, z: 0 });
      expect(sim.normalAt(0, bad)).toEqual({ x: 0, y: 1, z: 0 });
    }
    sim.disturb(0, 0, 0.08, 0);
    sim.disturb(0, 0, 0.08, -1);
    sim.disturb(0, 0, 0);
    sim.disturb(6, 0, 0.25, 10);
    expect(sim.heights).toEqual(before);
  });

  it("remains finite under repeated extreme disturbances and time spikes", () => {
    const sim = new PondSimulation();
    for (let frame = 0; frame < 120; frame++) {
      sim.disturb(Math.sin(frame) * 3, Math.cos(frame) * 2, frame % 2 ? -Number.MAX_VALUE : Number.MAX_VALUE, frame % 3 ? 0.22 : Number.MAX_VALUE);
      sim.step(frame % 7 ? 1 / 60 : 10000);
      expect(sim.heights.every(Number.isFinite)).toBe(true);
    }
    expect(Math.max(...sim.heights.map(Math.abs))).toBeLessThan(2);
  });

  it("returns upward unit normals that follow the sampled slope", () => {
    const sim = new PondSimulation();
    expect(sim.normalAt(0, 0)).toEqual({ x: -0, y: 1, z: -0 });
    sim.disturb(0, 0, 0.2, 0.7);
    expect(sim.normalAt(0.3, 0).x).toBeGreaterThan(0);
    expect(sim.normalAt(0, 0.3).z).toBeGreaterThan(0);
    for (let x = -5; x <= 5; x += 0.5) {
      const n = sim.normalAt(x, 0.1);
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 12);
      expect(n.y).toBeGreaterThan(0);
    }
    expect(sim.normalAt(6, 4.5)).toEqual({ x: 0, y: 1, z: 0 });
  });

  it("returns bounded rest depths, deepest in the center and zero outside", () => {
    const sim = new PondSimulation();
    expect(sim.depthAt(0, 0)).toBe(0.75);
    expect(sim.depthAt(4.8, 0)).toBeLessThan(sim.depthAt(2, 0));
    for (let row = 0; row < sim.rows; row++) {
      for (let col = 0; col < sim.cols; col++) {
        const p = world(sim, col, row);
        const depth = sim.depthAt(p.x, p.z);
        if (isPondWater(p.x, p.z)) {
          expect(depth).toBeGreaterThanOrEqual(0.1);
          expect(depth).toBeLessThanOrEqual(0.75);
        } else expect(depth).toBe(0);
      }
    }
  });

  it("flows away from the inlet and toward the outlet without singularities", () => {
    const sim = new PondSimulation();
    const fromInlet = sim.flowAt(sim.inlet.x + 0.3, sim.inlet.z + 0.3);
    const toOutlet = sim.flowAt(sim.outlet.x - 0.3, sim.outlet.z - 0.3);
    expect(fromInlet.x).toBeGreaterThan(0);
    expect(fromInlet.z).toBeGreaterThan(0);
    expect(toOutlet.x).toBeGreaterThan(0);
    expect(toOutlet.z).toBeGreaterThan(0);
    for (const p of [sim.inlet, sim.outlet, { x: 0, z: 0 }]) {
      const v = sim.flowAt(p.x, p.z);
      expect(Number.isFinite(v.x) && Number.isFinite(v.z)).toBe(true);
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.5);
    }
    expect(sim.flowAt(6, 4.5)).toEqual({ x: 0, z: 0 });
    const before = sim.flowAt(1, 1);
    sim.disturb(1, 1);
    advance(sim, 0.5);
    expect(sim.flowAt(1, 1)).toEqual(before);
  });
});

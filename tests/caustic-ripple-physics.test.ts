import { describe, expect, it } from "vitest";
import { CausticInteractions, IMPACT_PROFILES, RIPPLE_DAMPING, RIPPLE_STEP, rippleCoefficients, type ImpactKind } from "../src/engine/pond3d/causticVolume/CausticInteractions";
import { causticShaders } from "../src/engine/pond3d/causticVolume/CausticShaders";

class ReferenceField {
  current: Float64Array;
  previous: Float64Array;
  private next: Float64Array;
  readonly spacing: number;
  private readonly coefficient: number;

  constructor(readonly width: number) {
    this.current = new Float64Array(width * width);
    this.previous = new Float64Array(width * width);
    this.next = new Float64Array(width * width);
    this.spacing = 4 / width;
    this.coefficient = rippleCoefficients(width, width * 0.75).horizontal;
  }

  inject(kind: ImpactKind, positionX = 0, positionZ = 0) {
    const profile = IMPACT_PROFILES[kind];
    for (let row = 0; row < this.width; row++) for (let column = 0; column < this.width; column++) {
      const offsetX = ((column + 0.5) * this.spacing - 2 - positionX) / profile.radius;
      const offsetZ = ((row + 0.5) * this.spacing - 2 - positionZ) / profile.radius;
      const squared = offsetX ** 2 + offsetZ ** 2;
      const impulse = -profile.strength * (1 - squared) * Math.exp(-squared);
      const index = row * this.width + column;
      this.current[index] += impulse;
      this.previous[index] += impulse * profile.previousRatio;
    }
  }

  step(count: number) {
    const width = this.width;
    for (let frame = 0; frame < count; frame++) {
      for (let row = 0; row < width; row++) for (let column = 0; column < width; column++) {
        const index = row * width + column, centre = this.current[index];
        const left = Math.max(0, column - 1), right = Math.min(width - 1, column + 1);
        const up = Math.max(0, row - 1) * width, down = Math.min(width - 1, row + 1) * width;
        const axial = this.current[row * width + left] + this.current[row * width + right]
          + this.current[up + column] + this.current[down + column] - 4 * centre;
        const diagonal = this.current[up + left] + this.current[up + right]
          + this.current[down + left] + this.current[down + right] - 4 * centre;
        this.next[index] = centre + (centre - this.previous[index]) * RIPPLE_DAMPING
          + this.coefficient * (axial + (diagonal - 2 * axial) / 6);
      }
      const spare = this.previous;
      this.previous = this.current; this.current = this.next; this.next = spare;
    }
  }

  sample(positionX: number, positionZ: number) {
    const column = Math.max(0, Math.min(this.width - 1, Math.floor((positionX + 2) / this.spacing)));
    const row = Math.max(0, Math.min(this.width - 1, Math.floor((positionZ + 2) / this.spacing)));
    return this.current[row * this.width + column];
  }

  peak() { return this.current.reduce((peak, height) => Math.max(peak, Math.abs(height)), 0); }
  mass() { return this.current.reduce((sum, height) => sum + height, 0) * this.spacing ** 2; }
  energy() {
    let total = 0;
    for (let row = 0; row < this.width - 1; row++) for (let column = 0; column < this.width - 1; column++) {
      const index = row * this.width + column;
      total += ((this.current[index] - this.previous[index]) / RIPPLE_STEP) ** 2
        + (0.4 / this.spacing) ** 2 * ((this.current[index + 1] - this.current[index]) ** 2
          + (this.current[index + this.width] - this.current[index]) ** 2);
    }
    return total * this.spacing ** 2;
  }
}

describe("signed interaction-wave reference physics", () => {
  it("starts with a depression, raised rim and bounded downward velocity, not an upward kick", () => {
    for (const kind of ["click", "food", "rain"] as const) {
      const field = new ReferenceField(384);
      field.inject(kind);
      expect(field.sample(0, 0)).toBeLessThan(0);
      expect(field.sample(IMPACT_PROFILES[kind].radius * 1.4, 0)).toBeGreaterThan(0);
      expect(field.peak()).toBeLessThanOrEqual(IMPACT_PROFILES[kind].strength);
      expect(Math.abs(field.mass())).toBeLessThan(0.00001);
      const velocity = IMPACT_PROFILES[kind].strength * (1 - IMPACT_PROFILES[kind].previousRatio) / RIPPLE_STEP;
      expect(velocity).toBeLessThan(20);
    }
  });

  it("rebounds and propagates outward before losing energy without clamping the height", () => {
    const field = new ReferenceField(256);
    field.inject("click");
    const initialEnergy = field.energy();
    field.step(18);
    expect(field.sample(0, 0)).toBeGreaterThan(0);
    expect(Math.abs(field.sample(0.18, 0))).toBeGreaterThan(Math.abs(field.sample(0.55, 0)));
    expect(field.peak()).toBeLessThan(8);
    field.step(282);
    expect(field.energy()).toBeLessThan(initialEnergy * 0.04);
    expect(field.peak()).toBeLessThan(0.2);
    expect(Math.abs(field.mass())).toBeLessThan(0.0001);
  });

  it("agrees in world-space at desktop and narrow-screen resolutions", () => {
    const fields = [new ReferenceField(256), new ReferenceField(384)];
    for (const field of fields) { field.inject("click"); field.step(30); }
    for (const radius of [0, 0.1, 0.2, 0.3, 0.4]) {
      expect(Math.abs(fields[0].sample(radius, 0) - fields[1].sample(radius, 0))).toBeLessThan(0.3);
    }
    for (const field of fields) {
      expect(Math.abs(field.sample(0.2, 0) - field.sample(0.2 / Math.sqrt(2), 0.2 / Math.sqrt(2)))).toBeLessThan(0.3);
    }
  });

  it("superposes overlapping ripples without injecting artificial brightness or extra energy", () => {
    const left = new ReferenceField(128), right = new ReferenceField(128), both = new ReferenceField(128);
    left.inject("click", -0.18); right.inject("click", 0.18);
    both.inject("click", -0.18); both.inject("click", 0.18);
    for (const field of [left, right, both]) field.step(60);
    for (let index = 0; index < both.current.length; index++) {
      expect(Math.abs(both.current[index] - left.current[index] - right.current[index])).toBeLessThan(1e-10);
    }
  });

  it("stops inlet forcing during single-drop inspection", () => {
    const interactions = new CausticInteractions(() => true);
    interactions.setInletEnabled(false);
    for (let frame = 0; frame < 600; frame++) interactions.advance(RIPPLE_STEP);
    expect(interactions.counts.inlet).toBe(0);
    interactions.impact(0, 0);
    expect(interactions.take()?.previousRatio).toBe(IMPACT_PROFILES.click.previousRatio);
    expect(interactions.take()).toBeUndefined();
    interactions.setInletEnabled(true);
    for (let frame = 0; frame < 60; frame++) interactions.advance(RIPPLE_STEP);
    expect(interactions.counts.inlet).toBe(1);
  });

  it("keeps signed optical normals and the matching GPU stencil without slope-to-white rings", () => {
    const shaders = causticShaders(384, 288, 1024, 768);
    expect(shaders.ripple).toContain("previous += impulse * uDropPrevious[i]");
    expect(shaders.ripple).toContain("(diagonal - 2.0 * (vertical + horizontal))");
    expect(shaders.ripple).toContain(String(RIPPLE_DAMPING));
    expect(shaders.ripple).not.toContain("clamp(h");
    expect(shaders.surface).not.toContain("sheen");
    expect(shaders.waterFragment).not.toContain("rippleSheen");
    expect(shaders.waterFragment).toContain("refract(d, n, 1.0 / IOR)");
    expect(shaders.photonVertex).toContain("refract(Lin, n, 1.0 / IOR)");
  });
});

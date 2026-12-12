export const INTERACTION_DEFAULTS = { lightStrength: 1, lightSpeed: 1, rippleStrength: 1, rain: 0 } as const;
export const MAX_PELLETS = 48;
export const MAX_IMPACTS = 32;
export const RIPPLE_STEP = 1 / 60;
export const RIPPLE_DAMPING = Math.exp(-1.2 * RIPPLE_STEP);
export const IMPACT_PROFILES = {
  click: { radius: 0.075, strength: 8, previousRatio: 0.97 },
  food: { radius: 0.038, strength: 1.3, previousRatio: 0.85 },
  rain: { radius: 0.032, strength: 0.65, previousRatio: 0.8 },
  inlet: { radius: 0.045, strength: 0.16, previousRatio: 0.95 },
} as const;
export type ImpactKind = "click" | "food" | "rain" | "inlet";
export type PondImpact = { x: number; z: number; radius: number; strength: number; previousRatio: number; kind: ImpactKind };
export type PondPellet = { x: number; z: number; age: number; flight: number; landed: boolean; phase: number; size: number };

export function rippleCoefficients(width: number, height: number) {
  const speed = 0.4;
  return { horizontal: (speed * RIPPLE_STEP / (4 / width)) ** 2, vertical: (speed * RIPPLE_STEP / (3 / height)) ** 2 };
}

export function pelletPose(pellet: PondPellet) {
  const progress = Math.min(1, pellet.age / pellet.flight);
  return {
    height: pellet.landed ? 0.006 + Math.sin(pellet.age * 3 + pellet.phase) * 0.0015 : 0.006 + 0.22 * (1 - progress * progress),
    scale: pellet.size * Math.min(1, Math.max(0, (12 - pellet.age) / 3)),
  };
}

export class CausticInteractions {
  readonly pellets: PondPellet[] = [];
  readonly counts = { click: 0, food: 0, rain: 0, inlet: 0 };
  private readonly impacts: PondImpact[] = [];
  private enabled = true;
  private rain = 0;
  private rainAccumulator = 0;
  private inletAccumulator = 0;
  private inletEnabled = true;
  private seed = 1729;

  constructor(private readonly contains: (x: number, z: number) => boolean) {}

  private random() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  setEnabled(value: boolean) { this.enabled = value; if (!value) this.clear(); }
  setRain(value: number) { this.rain = Math.max(0, Math.min(1, value)); this.rainAccumulator = 0; }
  setInletEnabled(value: boolean) { this.inletEnabled = value; this.inletAccumulator = 0; }
  clear() { this.impacts.length = 0; this.pellets.length = 0; this.rainAccumulator = 0; this.inletAccumulator = 0; }
  take() { return this.impacts.shift(); }

  impact(x: number, z: number, kind: ImpactKind = "click") {
    if (!this.enabled || !this.contains(x, z)) return false;
    if (this.impacts.length >= MAX_IMPACTS) this.impacts.shift();
    this.impacts.push({ x, z, ...IMPACT_PROFILES[kind], kind });
    this.counts[kind]++;
    return true;
  }

  feed(x: number, z: number) {
    if (!this.enabled || !this.contains(x, z)) return 0;
    let added = 0;
    for (let index = 0; index < 6; index++) {
      const angle = this.random() * Math.PI * 2, radius = 0.025 + this.random() * 0.15;
      const targetX = x + Math.cos(angle) * radius, targetZ = z + Math.sin(angle) * radius;
      if (!this.contains(targetX, targetZ)) continue;
      if (this.pellets.length >= MAX_PELLETS) this.pellets.shift();
      this.pellets.push({ x: targetX, z: targetZ, age: 0, flight: 0.30 + index * 0.065,
        landed: false, phase: angle, size: 0.75 + this.random() * 0.5 });
      added++;
    }
    return added;
  }

  advance(elapsed: number) {
    if (!this.enabled || elapsed <= 0) return;
    const delta = Math.min(0.1, elapsed);
    this.rainAccumulator += delta * this.rain * 24;
    while (this.rainAccumulator >= 1) {
      this.rainAccumulator--;
      for (let attempt = 0; attempt < 24; attempt++) {
        if (this.impact((this.random() - 0.5) * 4, (this.random() - 0.5) * 3, "rain")) break;
      }
    }
    if (this.inletEnabled) this.inletAccumulator += delta;
    if (this.inletAccumulator >= 0.65) {
      this.inletAccumulator -= 0.65; this.impact(-0.99, -0.98, "inlet");
    }
    for (let index = this.pellets.length - 1; index >= 0; index--) {
      const pellet = this.pellets[index];
      pellet.age += delta;
      if (!pellet.landed && pellet.age >= pellet.flight) {
        pellet.landed = true; this.impact(pellet.x, pellet.z, "food");
      }
      if (pellet.landed) {
        const driftX = pellet.x + delta * 0.004 * Math.cos(pellet.phase);
        const driftZ = pellet.z + delta * 0.003 * Math.sin(pellet.phase);
        if (this.contains(driftX, driftZ)) { pellet.x = driftX; pellet.z = driftZ; }
      }
      if (pellet.age >= 12) this.pellets.splice(index, 1);
    }
  }
}

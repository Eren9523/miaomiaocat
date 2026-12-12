export const POND_WIDTH = 12;
export const POND_DEPTH = 9;

const RADIUS_X = 5.1;
const RADIUS_Z = 3.35;
const FIXED_DT = 1 / 120;
const MAX_STEPS = 12;
const WAVE_SPEED = 1.5;
const VELOCITY_DECAY = Math.exp(-1.6 * FIXED_DT);

// Deterministic, gently scalloped shoreline contained within the nominal ellipse.
function basinRadius(x: number, z: number): number {
  const nx = x / RADIUS_X;
  const nz = z / RADIUS_Z;
  const angle = Math.atan2(nz, nx);
  const shore = 0.965 + 0.025 * Math.sin(3 * angle) + 0.01 * Math.cos(5 * angle);
  return Math.hypot(nx, nz) / shore;
}

export function isPondWater(x: number, z: number): boolean {
  return Number.isFinite(x) && Number.isFinite(z) && basinRadius(x, z) < 1;
}

/**
 * Small, deterministic damped-wave height field, independent of any renderer.
 * Coordinates, heights and depths use world units; step() accepts seconds.
 * This is NOT full CFD: flowAt() is an independent, softened source/sink field,
 * not a mass-conserving velocity solution, and does not advect the waves.
 * No automatic forcing: the renderer calls disturb() for inlet, fish and taps.
 *
 * Grid nodes include the domain endpoints. Index = row * cols + col;
 * row 0 is z = -4.5, column 0 is x = -6. World UV = (x/12+.5, z/9+.5).
 * For exact CPU/GPU bilinear agreement, sample a non-flipped linear float
 * texture at (uv * (size - 1) + .5) / size, with no mipmaps, and apply the
 * same basin mask. The public heights buffer keeps its identity for uploads;
 * consumers should treat its elements as read-only and inject via disturb().
 */
export class PondSimulation {
  readonly cols = 96;
  readonly rows = 72;
  readonly heights = new Float32Array(this.cols * this.rows);
  readonly inlet = Object.freeze({ x: -3.3, z: -2.3 });
  readonly outlet = Object.freeze({ x: 3.65, z: 1.95 });

  private readonly velocities = new Float32Array(this.heights.length);
  private readonly wet = new Uint8Array(this.heights.length);
  private readonly dx = POND_WIDTH / (this.cols - 1);
  private readonly dz = POND_DEPTH / (this.rows - 1);
  private accumulator = 0;

  constructor() {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        this.wet[row * this.cols + col] = Number(isPondWater(
          col * this.dx - POND_WIDTH / 2,
          row * this.dz - POND_DEPTH / 2,
        ));
      }
    }
  }

  /** At most 0.1 s / 12 substeps per call; excess elapsed time is discarded. */
  step(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.accumulator += Math.min(dt, FIXED_DT * MAX_STEPS);
    const count = Math.min(MAX_STEPS, Math.floor((this.accumulator + 1e-12) / FIXED_DT));
    this.accumulator = Math.max(0, this.accumulator - count * FIXED_DT);
    for (let i = 0; i < count; i++) this.integrate();
  }

  /** Smooth displacement impulse, clipped to wet cells; signed strength allowed.
   * Sub-cell radii are widened to one cell so a small valid impulse is resolved.
   * Finite extreme input is bounded (strength ±.25, resulting height ±.5).
   */
  disturb(x: number, z: number, strength = 0.08, radius = 0.22): void {
    if (!isPondWater(x, z) || !Number.isFinite(strength)
      || !Number.isFinite(radius) || radius <= 0 || strength === 0) return;
    const extent = Math.min(Math.hypot(POND_WIDTH, POND_DEPTH), Math.max(this.dx, this.dz, radius));
    const amount = Math.max(-0.25, Math.min(0.25, strength));
    const c0 = Math.max(0, Math.floor((x - extent + POND_WIDTH / 2) / this.dx));
    const c1 = Math.min(this.cols - 1, Math.ceil((x + extent + POND_WIDTH / 2) / this.dx));
    const r0 = Math.max(0, Math.floor((z - extent + POND_DEPTH / 2) / this.dz));
    const r1 = Math.min(this.rows - 1, Math.ceil((z + extent + POND_DEPTH / 2) / this.dz));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const index = row * this.cols + col;
        if (!this.wet[index]) continue;
        const distance = Math.hypot(col * this.dx - POND_WIDTH / 2 - x, row * this.dz - POND_DEPTH / 2 - z);
        if (distance >= extent) continue;
        const bump = amount * 0.5 * (1 + Math.cos(Math.PI * distance / extent));
        this.heights[index] = Math.max(-0.5, Math.min(0.5, this.heights[index] + bump));
      }
    }
  }

  /** Masked bilinear height; dry and non-finite coordinates return zero. */
  sample(x: number, z: number): number {
    if (!isPondWater(x, z)) return 0;
    const gx = (x / POND_WIDTH + 0.5) * (this.cols - 1);
    const gz = (z / POND_DEPTH + 0.5) * (this.rows - 1);
    const col = Math.floor(gx);
    const row = Math.floor(gz);
    const tx = gx - col;
    const tz = gz - row;
    const i = row * this.cols + col;
    const a = this.heights[i] * (1 - tx) + this.heights[i + 1] * tx;
    const b = this.heights[i + this.cols] * (1 - tx) + this.heights[i + this.cols + 1] * tx;
    return a * (1 - tz) + b * tz;
  }

  /** Upward unit normal of y = h(x,z), from world-space central differences. */
  normalAt(x: number, z: number): { x: number; y: number; z: number } {
    if (!isPondWater(x, z)) return { x: 0, y: 1, z: 0 };
    const nx = -(this.sample(x + this.dx, z) - this.sample(x - this.dx, z)) / (2 * this.dx);
    const nz = -(this.sample(x, z + this.dz) - this.sample(x, z - this.dz)) / (2 * this.dz);
    const length = Math.hypot(nx, 1, nz);
    return { x: nx / length, y: 1 / length, z: nz / length };
  }

  /** Approximate world-units/second drift: away from inlet, toward outlet.
   * Shore taper reduces drift but does not enforce obstacle/no-flux constraints.
   */
  flowAt(x: number, z: number): { x: number; z: number } {
    if (!isPondWater(x, z)) return { x: 0, z: 0 };
    const ix = x - this.inlet.x;
    const iz = z - this.inlet.z;
    const ox = this.outlet.x - x;
    const oz = this.outlet.z - z;
    const source = 0.12 / (ix * ix + iz * iz + 0.25);
    const sink = 0.18 / (ox * ox + oz * oz + 0.2);
    const taper = Math.min(1, (1 - basinRadius(x, z)) * 8);
    return { x: (ix * source + ox * sink) * taper, z: (iz * source + oz * sink) * taper };
  }

  /** Rest depth: shallow shore (.1), deeper center (.75); zero outside. */
  depthAt(x: number, z: number): number {
    if (!isPondWater(x, z)) return 0;
    const radius = basinRadius(x, z);
    return 0.1 + 0.65 * (1 - radius * radius);
  }

  private integrate(): void {
    const sx = WAVE_SPEED * WAVE_SPEED / (this.dx * this.dx);
    const sz = WAVE_SPEED * WAVE_SPEED / (this.dz * this.dz);
    // Symplectic Euler: compute ALL velocities from the old height field first.
    // CFL: c*dt*sqrt(1/dx² + 1/dz²) < .15 (stability limit is 1).
    // Dry nodes are pinned to zero (Dirichlet shore), not wrapped or periodic.
    for (let row = 1; row < this.rows - 1; row++) {
      for (let col = 1; col < this.cols - 1; col++) {
        const i = row * this.cols + col;
        if (!this.wet[i]) continue;
        const h = this.heights[i];
        const acceleration = sx * (this.heights[i - 1] + this.heights[i + 1] - 2 * h)
          + sz * (this.heights[i - this.cols] + this.heights[i + this.cols] - 2 * h);
        this.velocities[i] = (this.velocities[i] + acceleration * FIXED_DT) * VELOCITY_DECAY;
      }
    }
    for (let i = 0; i < this.heights.length; i++) {
      if (this.wet[i]) this.heights[i] += this.velocities[i] * FIXED_DT;
      else {
        this.heights[i] = 0;
        this.velocities[i] = 0;
      }
    }
  }
}

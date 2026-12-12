import { DisplacementFilter, Sprite, Texture } from "pixi.js";

import type { Point } from "./fishBehavior";
import type { PondBoundary } from "./PondBoundary";

/**
 * Interactive ripple field: a small CPU height-field water simulation. Clicks
 * and feeding inject a disturbance that spreads, reflects off the grid edges
 * and interferes, then the height gradient is written to a displacement map so
 * the pond surface actually warps where you touch it.
 */

const COLS = 110;
const ROWS = 76;
const STEP = 1 / 60;

function clamp8(value: number) {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return value;
}

export class WaterRipples {
  readonly displacement: Sprite;
  readonly filter: DisplacementFilter;
  readonly refractionFilter: DisplacementFilter;

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly image: ImageData;
  private readonly texture: Texture;
  private prev = new Float32Array(COLS * ROWS);
  private curr = new Float32Array(COLS * ROWS);
  private width = 1;
  private height = 1;
  private accumulator = 0;
  private boundary: PondBoundary | null = null;
  private readonly wetCells = new Uint8Array(COLS * ROWS);

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = COLS;
    canvas.height = ROWS;
    this.ctx = canvas.getContext("2d");
    this.image = new ImageData(COLS, ROWS);
    for (let i = 0; i < COLS * ROWS; i += 1) {
      const o = i * 4;
      this.image.data[o] = 128;
      this.image.data[o + 1] = 128;
      this.image.data[o + 2] = 128;
      this.image.data[o + 3] = 255;
    }
    this.ctx?.putImageData(this.image, 0, 0);

    this.texture = Texture.from(canvas);
    this.displacement = new Sprite(this.texture);
    this.displacement.eventMode = "none";
    this.displacement.renderable = false;
    this.filter = new DisplacementFilter({ sprite: this.displacement, scale: { x: 30, y: 30 } });
    this.filter.padding = 28;
    this.refractionFilter = new DisplacementFilter({
      sprite: this.displacement,
      scale: { x: 18, y: 18 },
    });
    this.refractionFilter.padding = 20;
    this.wetCells.fill(1);
  }

  resize(width: number, height: number) {
    const changed = Math.abs(this.width - width) > 0.5 || Math.abs(this.height - height) > 0.5;
    this.width = width;
    this.height = height;
    this.displacement.width = width;
    this.displacement.height = height;
    this.displacement.position.set(0, 0);
    if (changed) {
      this.rebuildWetCells();
    }
  }

  setBoundary(boundary: PondBoundary | null) {
    this.boundary = boundary;
    this.rebuildWetCells();
  }

  /** Drop a disturbance at a pond-space point (e.g. a click or feed splash). */
  injectAt(worldX: number, worldY: number, strength: number) {
    this.injectRickerAt(worldX, worldY, strength, 3.75, 0.58);
  }

  /**
   * Seed several small wavelets behind a moving tail. Their interference forms
   * a directional wake instead of a circular click wave.
   */
  injectWakeAt(worldX: number, worldY: number, direction: Point, strength: number) {
    const axis = this.normalizeDirection(direction);
    const lateral = { x: -axis.y, y: axis.x };
    this.injectRickerAt(worldX, worldY, strength * 0.5, 2.5, 0.5);

    const trail = [
      { back: 8, spread: 3.5, gain: 0.34 },
      { back: 18, spread: 7.5, gain: 0.24 },
      { back: 30, spread: 12, gain: 0.15 },
    ];
    for (const sample of trail) {
      for (const side of [-1, 1]) {
        this.injectRickerAt(
          worldX - axis.x * sample.back + lateral.x * sample.spread * side,
          worldY - axis.y * sample.back + lateral.y * sample.spread * side,
          strength * sample.gain,
          2.1,
          0.48
        );
      }
    }
  }

  /**
   * A lotus contact is a short line source parallel to the leaf rim. The small
   * outward offset keeps the visible wave on open water rather than under art.
   */
  injectContactAt(worldX: number, worldY: number, outwardNormal: Point, strength: number) {
    const normal = this.normalizeDirection(outwardNormal);
    const tangent = { x: -normal.y, y: normal.x };
    for (const offset of [-7, 0, 7]) {
      const taper = offset === 0 ? 0.54 : 0.34;
      this.injectRickerAt(
        worldX + normal.x * 3 + tangent.x * offset,
        worldY + normal.y * 3 + tangent.y * offset,
        strength * taper,
        2.2,
        0.64
      );
    }
  }

  /** A light, flattened impulse for a wish leaf settling onto the water. */
  injectLeafEntryAt(worldX: number, worldY: number, direction: Point, strength: number) {
    const axis = this.normalizeDirection(direction);
    const tangent = { x: -axis.y, y: axis.x };
    for (const offset of [-5, 0, 5]) {
      const taper = offset === 0 ? 0.52 : 0.28;
      this.injectRickerAt(
        worldX + tangent.x * offset,
        worldY + tangent.y * offset,
        strength * taper,
        2.45,
        0.68
      );
    }
  }

  private injectRickerAt(
    worldX: number,
    worldY: number,
    strength: number,
    radius: number,
    previousFrameRatio: number
  ) {
    const gx = Math.round((worldX / this.width) * (COLS - 1));
    const gy = Math.round((worldY / this.height) * (ROWS - 1));
    const reach = Math.ceil(radius);

    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const x = gx + dx;
        const y = gy + dy;
        if (x < 1 || x >= COLS - 1 || y < 1 || y >= ROWS - 1 || !this.isInsideWaterCell(x, y)) {
          continue;
        }

        const distance = Math.hypot(dx, dy);
        if (distance > radius) {
          continue;
        }

        // A compact Ricker-wave impulse gives the impact a depressed centre and
        // raised rim. Seeding prev at a lower amplitude adds outward velocity,
        // so the first frame is already moving instead of looking like a stamp.
        const normalized = distance / radius;
        const squared = normalized * normalized;
        const profile = (1 - 2.35 * squared) * Math.exp(-2.15 * squared);
        const impulse = -strength * profile;
        const index = y * COLS + x;
        this.curr[index] += impulse;
        this.prev[index] += impulse * previousFrameRatio;
      }
    }
  }

  private normalizeDirection(direction: Point) {
    const magnitude = Math.hypot(direction.x, direction.y);
    if (magnitude < 0.001) {
      return { x: 1, y: 0 };
    }

    return { x: direction.x / magnitude, y: direction.y / magnitude };
  }

  update(deltaSeconds: number) {
    this.accumulator += deltaSeconds;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 3) {
      this.simulate();
      this.accumulator -= STEP;
      steps += 1;
    }
    this.render();
  }

  destroy() {
    this.displacement.destroy();
    this.texture.destroy(true);
  }

  private simulate() {
    const prev = this.prev;
    const curr = this.curr;
    const damping = 0.968;

    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        const i = y * COLS + x;
        if (!this.wetCells[i]) {
          prev[i] = 0;
          curr[i] = 0;
          continue;
        }

        const left = this.wetCells[i - 1] ? curr[i - 1] : curr[i];
        const right = this.wetCells[i + 1] ? curr[i + 1] : curr[i];
        const top = this.wetCells[i - COLS] ? curr[i - COLS] : curr[i];
        const bottom = this.wetCells[i + COLS] ? curr[i + COLS] : curr[i];
        const next = ((left + right + top + bottom) * 0.5 - prev[i]) * damping;
        prev[i] = next;
      }
    }

    this.prev = curr;
    this.curr = prev;
  }

  private isInsideWaterCell(x: number, y: number) {
    return x >= 0 && x < COLS && y >= 0 && y < ROWS && this.wetCells[y * COLS + x] === 1;
  }

  private rebuildWetCells() {
    if (!this.boundary) {
      this.wetCells.fill(1);
      return;
    }

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        this.wetCells[y * COLS + x] = this.boundary.contains({
          x: (x / (COLS - 1)) * this.width,
          y: (y / (ROWS - 1)) * this.height,
        })
          ? 1
          : 0;
      }
    }
  }

  private render() {
    if (!this.ctx) {
      return;
    }

    const data = this.image.data;
    const curr = this.curr;

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const i = y * COLS + x;
        const left = x > 0 ? curr[i - 1] : curr[i];
        const right = x < COLS - 1 ? curr[i + 1] : curr[i];
        const top = y > 0 ? curr[i - COLS] : curr[i];
        const bottom = y < ROWS - 1 ? curr[i + COLS] : curr[i];
        const o = i * 4;
        data[o] = clamp8(128 + (right - left) * 46);
        data[o + 1] = clamp8(128 + (bottom - top) * 46);
      }
    }

    this.ctx.putImageData(this.image, 0, 0);
    this.texture.source.update();
  }
}

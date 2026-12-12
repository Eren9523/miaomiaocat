import { DisplacementFilter, Sprite, Texture } from "pixi.js";

import type { PondBoundary } from "../accepted-h/PondBoundary";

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

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly image: ImageData;
  private readonly texture: Texture;
  private prev = new Float32Array(COLS * ROWS);
  private curr = new Float32Array(COLS * ROWS);
  private width = 1;
  private height = 1;
  private accumulator = 0;
  private boundary: (Pick<PondBoundary, "contains"> & { attenuationAt?: (point: { x: number; y: number }) => number }) | null = null;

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
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.displacement.width = width;
    this.displacement.height = height;
    this.displacement.position.set(0, 0);
  }

  setBoundary(boundary: (Pick<PondBoundary, "contains"> & { attenuationAt?: (point: { x: number; y: number }) => number }) | null) {
    this.boundary = boundary;
  }

  /** Drop a disturbance at a pond-space point (e.g. a click or feed splash). */
  injectAt(worldX: number, worldY: number, strength: number) {
    const gx = Math.round((worldX / this.width) * COLS);
    const gy = Math.round((worldY / this.height) * ROWS);

    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const x = gx + dx;
        const y = gy + dy;
        if (x < 1 || x >= COLS - 1 || y < 1 || y >= ROWS - 1) {
          continue;
        }
        const falloff = strength * (1 - Math.hypot(dx, dy) / 3);
        if (falloff > 0) {
          this.curr[y * COLS + x] += falloff;
        }
      }
    }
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

  sampleAt(point: { x: number; y: number }) {
    const gridX = Math.max(1, Math.min(COLS - 3, (point.x / this.width) * COLS));
    const gridY = Math.max(1, Math.min(ROWS - 3, (point.y / this.height) * ROWS));
    const column = Math.floor(gridX);
    const row = Math.floor(gridY);
    const fractionX = gridX - column;
    const fractionY = gridY - row;
    const sample = (offsetX: number, offsetY: number) => {
      const origin = (row + offsetY) * COLS + column + offsetX;
      const upper = this.curr[origin] * (1 - fractionX) + this.curr[origin + 1] * fractionX;
      const lower = this.curr[origin + COLS] * (1 - fractionX) + this.curr[origin + COLS + 1] * fractionX;
      return upper * (1 - fractionY) + lower * fractionY;
    };
    return { x: sample(1, 0) - sample(-1, 0), y: sample(0, 1) - sample(0, -1), height: sample(0, 0) };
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
        if (!this.isInsideWaterCell(x, y)) {
          prev[i] = 0;
          curr[i] = 0;
          continue;
        }

        const left = this.isInsideWaterCell(x - 1, y) ? curr[i - 1] : curr[i];
        const right = this.isInsideWaterCell(x + 1, y) ? curr[i + 1] : curr[i];
        const top = this.isInsideWaterCell(x, y - 1) ? curr[i - COLS] : curr[i];
        const bottom = this.isInsideWaterCell(x, y + 1) ? curr[i + COLS] : curr[i];
        const next = ((left + right + top + bottom) * 0.5 - prev[i]) * damping;
        const attenuation = this.boundary?.attenuationAt?.({ x: (x / (COLS - 1)) * this.width, y: (y / (ROWS - 1)) * this.height }) ?? 1;
        prev[i] = next * attenuation;
      }
    }

    this.prev = curr;
    this.curr = prev;
  }

  private isInsideWaterCell(x: number, y: number) {
    if (!this.boundary) {
      return true;
    }

    return this.boundary.contains({
      x: (x / (COLS - 1)) * this.width,
      y: (y / (ROWS - 1)) * this.height,
    });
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

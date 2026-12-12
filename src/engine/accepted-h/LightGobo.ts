import { Sprite, Texture } from "pixi.js";

import type { PondBounds } from "./fishBehavior";

/**
 * Light gobo: a soft alpha mask for the water-light layer so the caustics only
 * show in the CENTRE of the pond, broken into irregular slowly-drifting patches
 * — like sunlight falling through gaps rather than a flat white sheet over the
 * whole surface. The mask alpha = radial(centre=1 -> edge=0) x low-frequency
 * value noise (thresholded into blobs). Drawn to a small canvas, re-rendered a
 * few times a second as the noise drifts, and used as `.mask` on the caustics.
 */

const GW = 256;
const GH = 192;
const CELLS_X = 6;
const CELLS_Y = 5;
const DRIFT = 0.05; // noise phase units per second (slow)
const REFRESH = 1 / 18; // seconds between re-renders (gobo drifts slowly)

function hash(x: number, y: number, seed: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 53.13) * 43758.5453;
  return s - Math.floor(s);
}

function smoothEdge(a: number, b: number, t: number) {
  const x = Math.max(0, Math.min(1, (t - a) / Math.max(1e-4, b - a)));
  return x * x * (3 - 2 * x);
}

/** Tileable value-noise grid (last row/col wrap to the first). */
function makeGrid(cols: number, rows: number, seed: number) {
  const grid = new Float32Array((cols + 1) * (rows + 1));
  for (let y = 0; y <= rows; y += 1) {
    for (let x = 0; x <= cols; x += 1) {
      grid[y * (cols + 1) + x] = hash(x % cols, y % rows, seed);
    }
  }
  return grid;
}

function sampleGrid(grid: Float32Array, cols: number, rows: number, u: number, v: number) {
  const wu = ((u % 1) + 1) % 1;
  const wv = ((v % 1) + 1) % 1;
  const fx = wu * cols;
  const fy = wv * rows;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const w = cols + 1;
  const v00 = grid[iy * w + ix];
  const v10 = grid[iy * w + ix + 1];
  const v01 = grid[(iy + 1) * w + ix];
  const v11 = grid[(iy + 1) * w + ix + 1];
  return (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy;
}

export class LightGobo {
  readonly sprite: Sprite;

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly image: ImageData;
  private readonly texture: Texture;
  private readonly radial: Float32Array;
  private readonly gridA = makeGrid(CELLS_X, CELLS_Y, 17.3);
  private readonly gridB = makeGrid(CELLS_X * 2, CELLS_Y * 2, 53.9);
  private phase = 0;
  private accumulator = REFRESH;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = GW;
    canvas.height = GH;
    this.ctx = canvas.getContext("2d");
    this.image = new ImageData(GW, GH);
    this.radial = new Float32Array(GW * GH);

    for (let y = 0; y < GH; y += 1) {
      for (let x = 0; x < GW; x += 1) {
        const u = x / GW - 0.5;
        const v = y / GH - 0.5;
        const dist = Math.hypot(u / 0.5, v / 0.5);
        // Bright through the central ~30%, faded out by ~72% of the half-extent
        // so the stone rim and pond edges keep clean, un-whitened water.
        this.radial[y * GW + x] = 1 - smoothEdge(0.3, 0.72, dist);
        const o = (y * GW + x) * 4;
        this.image.data[o] = 255;
        this.image.data[o + 1] = 255;
        this.image.data[o + 2] = 255;
        this.image.data[o + 3] = 0;
      }
    }

    this.texture = Texture.from(canvas);
    this.sprite = new Sprite(this.texture);
    this.sprite.eventMode = "none";
    this.sprite.renderable = false;
    this.render();
  }

  resize(bounds: PondBounds) {
    this.sprite.width = bounds.rx * 2;
    this.sprite.height = bounds.ry * 2;
    this.sprite.position.set(bounds.cx - bounds.rx, bounds.cy - bounds.ry);
  }

  update(deltaSeconds: number) {
    this.phase += deltaSeconds * DRIFT;
    this.accumulator += deltaSeconds;
    if (this.accumulator < REFRESH) {
      return;
    }
    this.accumulator = 0;
    this.render();
  }

  destroy() {
    this.sprite.destroy();
    this.texture.destroy(true);
  }

  private render() {
    if (!this.ctx) {
      return;
    }

    const data = this.image.data;
    const dx = this.phase;
    const dy = this.phase * 0.7;

    for (let y = 0; y < GH; y += 1) {
      for (let x = 0; x < GW; x += 1) {
        const i = y * GW + x;
        const r = this.radial[i];
        if (r <= 0) {
          data[i * 4 + 3] = 0;
          continue;
        }
        const u = x / GW;
        const v = y / GH;
        const n =
          sampleGrid(this.gridA, CELLS_X, CELLS_Y, u + dx, v + dy) * 0.62 +
          sampleGrid(this.gridB, CELLS_X * 2, CELLS_Y * 2, u + dx * 1.7, v + dy * 1.3) * 0.38;
        // Threshold into soft blobs: bright patches separated by darker gaps.
        const blob = smoothEdge(0.4, 0.72, n);
        data[i * 4 + 3] = Math.round(r * blob * 255);
      }
    }

    this.ctx.putImageData(this.image, 0, 0);
    this.texture.source.update();
  }
}

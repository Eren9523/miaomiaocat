import { DisplacementFilter, Sprite, Texture, TilingSprite } from "pixi.js";

import type { PondBounds } from "./fishBehavior";
import type { FlowField } from "./FlowField";

/**
 * Procedural water surface: a scrolling value-noise displacement map gives the
 * pond a continuous flowing/refracting wobble, and an additive caustic overlay
 * adds shimmering light. Both scroll toward the flow-field outlet so the water
 * visibly drifts from inlet to outlet. No external textures required.
 */

function pseudoRandom(x: number, y: number, seed: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 53.13) * 43758.5453;
  return s - Math.floor(s);
}

function makeGrid(cells: number, seed: number) {
  const n = cells + 1;
  const grid = new Float32Array(n * n);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      grid[y * n + x] = pseudoRandom(x % cells, y % cells, seed);
    }
  }
  return grid;
}

function smoothstep(t: number) {
  return t * t * (3 - 2 * t);
}

function sampleGrid(grid: Float32Array, cells: number, u: number, v: number) {
  const fx = u * cells;
  const fy = v * cells;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = smoothstep(fx - ix);
  const ty = smoothstep(fy - iy);
  const n = cells + 1;
  const v00 = grid[iy * n + ix];
  const v10 = grid[iy * n + ix + 1];
  const v01 = grid[(iy + 1) * n + ix];
  const v11 = grid[(iy + 1) * n + ix + 1];

  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
}

function makeNoiseTexture(size = 256, cells = 5): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const image = ctx.createImageData(size, size);
  const gridR = makeGrid(cells, 11.3);
  const gridG = makeGrid(cells, 47.9);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const idx = (y * size + x) * 4;
      image.data[idx] = sampleGrid(gridR, cells, u, v) * 255;
      image.data[idx + 1] = sampleGrid(gridG, cells, u, v) * 255;
      image.data[idx + 2] = 128;
      image.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.style.addressMode = "repeat";
  texture.source.update();
  return texture;
}

function makeCausticTexture(size = 256, cells = 6): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const image = ctx.createImageData(size, size);
  const coarse = makeGrid(cells, 7.1);
  const fine = makeGrid(cells * 2, 19.3);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const n = sampleGrid(coarse, cells, u, v) * 0.6 + sampleGrid(fine, cells * 2, u, v) * 0.4;
      const ridge = 1 - Math.abs(n * 2 - 1);
      const bright = Math.pow(ridge, 3.9);
      const idx = (y * size + x) * 4;
      // White cracks on a transparent field (see WaterCausticLayer): empty areas
      // are alpha 0 so the filtered water layer never darkens the base art.
      image.data[idx] = 255;
      image.data[idx + 1] = 255;
      image.data[idx + 2] = 255;
      image.data[idx + 3] = bright * 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.style.addressMode = "repeat";
  texture.source.update();
  return texture;
}

export class WaterSurface {
  readonly caustics: TilingSprite;
  readonly displacement: Sprite;
  readonly filter: DisplacementFilter;
  readonly refractionFilter: DisplacementFilter;

  private flow = { x: 6, y: 10 };

  constructor() {
    const noiseTexture = makeNoiseTexture();
    this.displacement = new Sprite(noiseTexture);
    this.displacement.eventMode = "none";
    this.displacement.renderable = false;
    this.filter = new DisplacementFilter({
      sprite: this.displacement,
      scale: { x: 9, y: 12 },
    });
    this.refractionFilter = new DisplacementFilter({
      sprite: this.displacement,
      // Subtle refraction preserves the hand-painted bank and leaf silhouettes.
      scale: { x: 3.0, y: 4.0 },
    });
    this.refractionFilter.padding = 12;

    const causticTexture = makeCausticTexture();
    this.caustics = new TilingSprite({ texture: causticTexture, width: 1, height: 1 });
    this.caustics.blendMode = "add";
    // Kept faint: the displacement noise above is the main contribution from
    // this layer; the visible cracked light comes from SunCausticMesh.
    this.caustics.alpha = 0.03;
    this.caustics.tileScale.set(1.3);
    this.caustics.eventMode = "none";
  }

  resize(width: number, height: number, bounds: PondBounds, flowField: FlowField) {
    this.caustics.width = width;
    this.caustics.height = height;
    this.displacement.width = width * 1.4;
    this.displacement.height = height * 1.4;
    this.displacement.position.set(-width * 0.2, -height * 0.2);

    const dx = flowField.outlet.x - bounds.cx;
    const dy = flowField.outlet.y - bounds.cy;
    const len = Math.max(1, Math.hypot(dx, dy));
    this.flow = { x: (dx / len) * 15, y: (dy / len) * 21 };
  }

  update(deltaSeconds: number) {
    this.displacement.x += this.flow.x * deltaSeconds;
    this.displacement.y += this.flow.y * deltaSeconds;
    this.caustics.tilePosition.x += this.flow.x * deltaSeconds * 1.08;
    this.caustics.tilePosition.y += this.flow.y * deltaSeconds * 1.02;
  }

  destroy() {
    this.caustics.destroy();
    this.displacement.destroy();
  }
}

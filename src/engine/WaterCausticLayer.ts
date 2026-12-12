import { Container, Graphics, Texture, TilingSprite } from "pixi.js";

import type { PondBounds } from "./fishBehavior";
import type { FlowField } from "./FlowField";

function pseudoRandom(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 43.17) * 43758.5453;
  return value - Math.floor(value);
}

const CAUSTIC_GRID_SIZE = 8;

function makeFeaturePointJitter(seed: number) {
  const jitter = new Float64Array(CAUSTIC_GRID_SIZE * CAUSTIC_GRID_SIZE * 2);
  for (let y = 0; y < CAUSTIC_GRID_SIZE; y += 1) {
    for (let x = 0; x < CAUSTIC_GRID_SIZE; x += 1) {
      const offset = (y * CAUSTIC_GRID_SIZE + x) * 2;
      jitter[offset] = pseudoRandom(x, y, seed);
      jitter[offset + 1] = pseudoRandom(x, y, seed + 5);
    }
  }
  return jitter;
}

export function fillCausticTextureData(
  data: Uint8ClampedArray,
  size: number,
  seed: number
) {
  if (data.length !== size * size * 4) {
    throw new RangeError("Caustic texture data length must match size × size × 4.");
  }

  const featurePointJitter = makeFeaturePointJitter(seed);
  const gridN = CAUSTIC_GRID_SIZE;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const fx = (x / size) * gridN;
      const fy = (y / size) * gridN;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      let f1 = 9;
      let f2 = 9;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const cx = ix + dx;
          const cy = iy + dy;
          const wx = ((cx % gridN) + gridN) % gridN;
          const wy = ((cy % gridN) + gridN) % gridN;
          const jitterOffset = (wy * gridN + wx) * 2;
          const px = cx + featurePointJitter[jitterOffset];
          const py = cy + featurePointJitter[jitterOffset + 1];
          const d = Math.hypot(px - fx, py - fy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
      const ridge = Math.pow(Math.max(0, 1 - Math.min(1, (f2 - f1) / 0.38)), 2.2);
      const offset = (y * size + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = ridge * 255;
    }
  }
}

function makeCausticTexture(size: number, seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const image = ctx.createImageData(size, size);
  // Tileable Voronoi (cellular) caustics: bright veins along the boundaries
  // between organic cells. The 8×8 feature points depend only on grid position
  // and seed, so fillCausticTextureData calculates them once instead of repeating
  // the same trigonometry for every pixel. Texture dimensions and pixels remain
  // unchanged, including the transparent field between white cracks.
  fillCausticTextureData(image.data, size, seed);

  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.style.addressMode = "repeat";
  texture.source.update();
  return texture;
}

export class WaterCausticLayer {
  readonly container = new Container();

  private readonly soft: TilingSprite;
  private readonly fine: TilingSprite;
  private readonly portGlow = new Graphics();
  private flow = { x: 5, y: 8 };
  private readonly textures: Texture[];

  constructor() {
    this.textures = [makeCausticTexture(192, 12.4), makeCausticTexture(256, 39.8)];
    this.soft = new TilingSprite({ texture: this.textures[0], width: 1, height: 1 });
    this.fine = new TilingSprite({ texture: this.textures[1], width: 1, height: 1 });
    this.container.eventMode = "none";
    this.soft.eventMode = "none";
    this.fine.eventMode = "none";
    this.portGlow.eventMode = "none";
    this.soft.blendMode = "add";
    this.fine.blendMode = "add";
    this.soft.alpha = 0.065;
    this.fine.alpha = 0.085;
    this.soft.tileScale.set(1.45);
    this.fine.tileScale.set(0.85);
    this.container.addChild(this.soft, this.fine, this.portGlow);
  }

  resize(width: number, height: number, bounds: PondBounds, flowField: FlowField) {
    this.soft.width = width;
    this.soft.height = height;
    this.fine.width = width;
    this.fine.height = height;

    const dx = flowField.outlet.x - flowField.inlet.x;
    const dy = flowField.outlet.y - flowField.inlet.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    // Drift speed of the crackle net toward the outlet (lower-right). Slow but
    // clearly perceptible so the light reads as moving water, not a decal.
    this.flow = { x: (dx / length) * 20, y: (dy / length) * 24 };

    this.portGlow.clear();
    this.drawPortGlow(flowField.inlet.x, flowField.inlet.y, Math.min(bounds.rx, bounds.ry) * 0.16, 0.026);
    this.drawPortGlow(flowField.outlet.x, flowField.outlet.y, Math.min(bounds.rx, bounds.ry) * 0.19, 0.022);
  }

  update(deltaSeconds: number, elapsed: number) {
    this.soft.tilePosition.x += this.flow.x * deltaSeconds * 0.72;
    this.soft.tilePosition.y += this.flow.y * deltaSeconds * 0.68;
    this.fine.tilePosition.x += this.flow.x * deltaSeconds * 1.15;
    this.fine.tilePosition.y += this.flow.y * deltaSeconds * 1.02;
    this.soft.alpha = 0.06 + Math.sin(elapsed * 0.58) * 0.012;
    this.fine.alpha = 0.08 + Math.cos(elapsed * 0.72) * 0.014;
    this.portGlow.alpha = 0.82 + Math.sin(elapsed * 0.9) * 0.08;
  }

  destroy() {
    this.container.destroy({ children: true });
    for (const texture of this.textures) {
      texture.destroy(true);
    }
  }

  private drawPortGlow(x: number, y: number, radius: number, alpha: number) {
    this.portGlow
      .ellipse(x, y, radius * 1.45, radius * 0.78)
      .fill({ color: 0xffffff, alpha })
      .ellipse(x, y, radius * 0.76, radius * 0.36)
      .fill({ color: 0xc8eee6, alpha: alpha * 0.7 });
  }
}

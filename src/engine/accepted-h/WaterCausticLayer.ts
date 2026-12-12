import { Container, Graphics, Texture, TilingSprite } from "pixi.js";

import type { PondBounds } from "./fishBehavior";
import type { FlowField } from "./FlowField";

function pseudoRandom(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 43.17) * 43758.5453;
  return value - Math.floor(value);
}

function makeCausticTexture(size: number, seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const gridN = 8;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // Tileable Voronoi (cellular) caustics: bright veins along the boundaries
      // between organic cells, like sunlight refracting on a pool floor. This
      // avoids the cross/slash crosshatch a sin*cos ridge produces. The crack is
      // where a pixel is near-equidistant to its two closest feature points
      // (f2 - f1 small). Feature jitter uses wrapped cell indices so the texture
      // tiles seamlessly. (Cell size / vein thinness tuned in-browser.)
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
          const px = cx + pseudoRandom(wx, wy, seed);
          const py = cy + pseudoRandom(wx, wy, seed + 5);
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
      // White cracks on a TRANSPARENT field: the empty areas must be alpha 0 so
      // they never darken the pond when this layer is flattened by the water
      // displacement filter (an opaque black background would composite as a
      // grey wash and dirty the clean base art).
      image.data[offset] = 255;
      image.data[offset + 1] = 255;
      image.data[offset + 2] = 255;
      image.data[offset + 3] = ridge * 255;
    }
  }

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
    this.soft.alpha = 0.14;
    this.fine.alpha = 0.18;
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
    this.soft.alpha = 0.13 + Math.sin(elapsed * 0.58) * 0.03;
    this.fine.alpha = 0.17 + Math.cos(elapsed * 0.72) * 0.035;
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

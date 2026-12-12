import { MeshSimple, Texture } from "pixi.js";

const COLS = 30;
const ROWS = 22;
const MOBILE_TEXTURE_SIZE = 256;
const DESKTOP_TEXTURE_SIZE = 512;

type Rect = { x: number; y: number; w: number; h: number };

export function getSunCausticTextureSize(isMobile: boolean) {
  return isMobile ? MOBILE_TEXTURE_SIZE : DESKTOP_TEXTURE_SIZE;
}

function pseudoRandom(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 43.17) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * Procedural "cracked sunlight" caustic texture: thin bright ridges on black so
 * that, drawn additively, it only paints light along the crack lines and never
 * fogs the water with a broad haze. Generated in code so the pond never depends
 * on a baked static caustics image.
 */
function makeCrackTexture(size = 512, seed = 7.3): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const gridN = 7;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // Tileable Voronoi (cellular) caustics — organic cracked cells, no
      // crosshatch. Bright veins where a pixel is near-equidistant to its two
      // closest jittered feature points. Slightly larger cells than the detail
      // layer so the warped mesh adds a coarser shimmer over the fine net.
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
      const ridge = Math.pow(Math.max(0, 1 - Math.min(1, (f2 - f1) / 0.4)), 2);
      const offset = (y * size + x) * 4;
      // White cracks on a transparent field so the additive mesh only paints
      // light along the crack lines and never fogs the pond with a flat decal.
      image.data[offset] = 255;
      image.data[offset + 1] = 255;
      image.data[offset + 2] = 255;
      image.data[offset + 3] = Math.min(255, ridge * 255);
    }
  }

  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.style.addressMode = "repeat";
  texture.source.update();
  return texture;
}

function buildGrid(width: number, height: number) {
  const vertices = new Float32Array(COLS * ROWS * 2);
  const base = new Float32Array(COLS * ROWS * 2);
  const uvs = new Float32Array(COLS * ROWS * 2);
  const baseUvs = new Float32Array(COLS * ROWS * 2);
  const indices: number[] = [];

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const u = x / (COLS - 1);
      const v = y / (ROWS - 1);
      const offset = (y * COLS + x) * 2;
      base[offset] = u * width;
      base[offset + 1] = v * height;
      vertices[offset] = base[offset];
      vertices[offset + 1] = base[offset + 1];
      // Repeat the crack texture a couple of times across the pond so the cells
      // read at a natural scale rather than one giant stretched pattern.
      uvs[offset] = u * 1.8;
      uvs[offset + 1] = v * 1.8;
      baseUvs[offset] = uvs[offset];
      baseUvs[offset + 1] = uvs[offset + 1];
    }
  }

  for (let y = 0; y < ROWS - 1; y += 1) {
    for (let x = 0; x < COLS - 1; x += 1) {
      const tl = y * COLS + x;
      const tr = tl + 1;
      const bl = (y + 1) * COLS + x;
      const br = bl + 1;
      indices.push(tl, bl, tr, tr, bl, br);
    }
  }

  return { vertices, base, uvs, baseUvs, indices: new Uint32Array(indices) };
}

/**
 * Dynamic sunlight caustics: a procedural crack texture is mesh-warped (so the
 * light wobbles and refracts) and its UVs slowly drift (so the whole pattern
 * rolls across the pond like sun on moving water). Additive blend means it only
 * adds highlights and never tints or darkens the pond bottom.
 */
export class SunCausticMesh {
  readonly view: MeshSimple;

  private readonly texture: Texture;
  private readonly positions: Float32Array;
  private readonly basePositions: Float32Array;
  private readonly uvBuffer: Float32Array;
  private readonly baseUvs: Float32Array;
  private readonly seed = Math.random() * 100;

  // Caustics are generated procedurally so the pond never depends on a baked
  // static image (which read as a flat decal and fogged the water).
  constructor(textureSize = DESKTOP_TEXTURE_SIZE, private readonly strength = 1) {
    this.texture = makeCrackTexture(textureSize, 7.3 + Math.random() * 5);
    const grid = buildGrid(this.texture.width || 512, this.texture.height || 512);
    this.view = new MeshSimple({
      texture: this.texture,
      vertices: grid.vertices,
      uvs: grid.uvs,
      indices: grid.indices,
    });
    this.positions = this.view.geometry.getBuffer("aPosition").data as Float32Array;
    this.uvBuffer = this.view.geometry.getBuffer("aUV").data as Float32Array;
    this.basePositions = grid.base;
    this.baseUvs = grid.baseUvs;
    this.view.eventMode = "none";
    // Warping "sunlight shimmer" that morphs the crackle so it looks like living
    // water (the WaterCausticLayer handles the lower-right drift). Additive over
    // the base crackle — kept moderate so the bright center doesn't blow out.
    this.view.alpha = 0.11 * this.strength;
    this.view.blendMode = "add";
  }

  resize(rect: Rect) {
    const textureWidth = this.texture.width || rect.w;
    const textureHeight = this.texture.height || rect.h;
    this.view.scale.set(rect.w / textureWidth, rect.h / textureHeight);
    this.view.position.set(rect.x, rect.y);
  }

  update(elapsed: number) {
    const phase = elapsed * 0.46 + this.seed;
    // Slow UV drift makes the whole crack field roll across the surface.
    const driftU = elapsed * 0.012;
    const driftV = elapsed * 0.0085;

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const u = x / (COLS - 1);
        const v = y / (ROWS - 1);
        const offset = (y * COLS + x) * 2;
        const edgeFade =
          Math.min(1, Math.min(u, 1 - u) * 8) *
          Math.min(1, Math.min(v, 1 - v) * 8);
        const longWave = Math.sin(u * 12.5 + phase + Math.sin(v * 4.3 + phase * 0.42) * 0.55);
        const softDrift = Math.cos(v * 9.6 + phase * 0.76 + Math.sin(u * 3.8) * 0.35);
        // Broad, restrained motion keeps the moving light coherent.
        const dx = (longWave * 5.2 + softDrift * 1.4) * edgeFade;
        const dy = (softDrift * 4.1 + longWave * 1.2) * edgeFade;

        this.positions[offset] = this.basePositions[offset] + dx;
        this.positions[offset + 1] = this.basePositions[offset + 1] + dy;
        this.uvBuffer[offset] = this.baseUvs[offset] + driftU;
        this.uvBuffer[offset + 1] = this.baseUvs[offset + 1] + driftV;
      }
    }

    this.view.alpha = (0.10 + Math.sin(phase * 0.82) * 0.015) * this.strength;
    this.view.geometry.getBuffer("aPosition").update();
    this.view.geometry.getBuffer("aUV").update();
  }

  destroy() {
    this.view.destroy();
    this.texture.destroy(true);
  }
}

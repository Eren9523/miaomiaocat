import { MeshSimple, type Texture } from "pixi.js";

export type PondLayerMeshKind = "lotusLeaves" | "lotusFlowers" | "rimGrass";

type Rect = { x: number; y: number; w: number; h: number };

type PondLayerMeshOptions = {
  alpha?: number;
  tint?: number;
  offsetX?: number;
  offsetY?: number;
  amplitude?: number;
};

type PondLayerImpulse = {
  x: number;
  y: number;
  radius: number;
  strength: number;
  age: number;
  duration: number;
  phase: number;
};

const COLS = 28;
const ROWS = 22;

function buildGrid(texture: Texture) {
  const vertices = new Float32Array(COLS * ROWS * 2);
  const base = new Float32Array(COLS * ROWS * 2);
  const uvs = new Float32Array(COLS * ROWS * 2);
  const indices: number[] = [];
  const width = texture.width || 1;
  const height = texture.height || 1;

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const u = x / (COLS - 1);
      const v = y / (ROWS - 1);
      const offset = (y * COLS + x) * 2;
      base[offset] = u * width;
      base[offset + 1] = v * height;
      vertices[offset] = base[offset];
      vertices[offset + 1] = base[offset + 1];
      uvs[offset] = u;
      uvs[offset + 1] = v;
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

  return { vertices, base, uvs, indices: new Uint32Array(indices) };
}

export class PondLayerMesh {
  readonly view: MeshSimple;

  private readonly positions: Float32Array;
  private readonly basePositions: Float32Array;
  private readonly phase = Math.random() * Math.PI * 2;
  private readonly amplitude: number;
  private readonly offsetX: number;
  private readonly offsetY: number;
  private readonly impulses: PondLayerImpulse[] = [];

  constructor(texture: Texture, readonly kind: PondLayerMeshKind, options: PondLayerMeshOptions = {}) {
    const grid = buildGrid(texture);
    this.view = new MeshSimple({
      texture,
      vertices: grid.vertices,
      uvs: grid.uvs,
      indices: grid.indices,
    });
    this.positions = this.view.geometry.getBuffer("aPosition").data as Float32Array;
    this.basePositions = grid.base;
    this.view.eventMode = "none";
    this.view.alpha = options.alpha ?? 1;
    if (options.tint !== undefined) {
      this.view.tint = options.tint;
    }
    this.offsetX = options.offsetX ?? 0;
    this.offsetY = options.offsetY ?? 0;
    this.amplitude = options.amplitude ?? 1;
  }

  resize(rect: Rect) {
    const textureWidth = this.view.texture.width || rect.w;
    const textureHeight = this.view.texture.height || rect.h;
    this.view.scale.set(rect.w / textureWidth, rect.h / textureHeight);
    this.view.position.set(rect.x + this.offsetX, rect.y + this.offsetY);
  }

  bumpAt(worldPoint: { x: number; y: number }, strength: number, radiusWorld = 82, duration = 1.05) {
    if (this.kind !== "lotusLeaves") {
      return;
    }

    const scaleX = this.view.scale.x || 1;
    const scaleY = this.view.scale.y || 1;
    const scale = Math.max(0.001, (Math.abs(scaleX) + Math.abs(scaleY)) * 0.5);
    this.impulses.push({
      x: (worldPoint.x - this.view.position.x) / scaleX,
      y: (worldPoint.y - this.view.position.y) / scaleY,
      radius: radiusWorld / scale,
      strength,
      age: 0,
      duration,
      phase: Math.random() * Math.PI * 2,
    });

    if (this.impulses.length > 8) {
      this.impulses.shift();
    }
  }

  update(elapsed: number, deltaSeconds = 0) {
    const t = elapsed + this.phase;
    const amp = this.getAmplitude();
    const rate = this.kind === "rimGrass" ? 1.35 : this.kind === "lotusFlowers" ? 0.74 : 0.58;

    if (deltaSeconds > 0) {
      for (const impulse of this.impulses) {
        impulse.age += deltaSeconds;
      }
      for (let index = this.impulses.length - 1; index >= 0; index -= 1) {
        if (this.impulses[index].age >= this.impulses[index].duration) {
          this.impulses.splice(index, 1);
        }
      }
    }

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const u = x / (COLS - 1);
        const v = y / (ROWS - 1);
        const offset = (y * COLS + x) * 2;
        const localPhase = t * rate + u * 5.7 + v * 4.1;
        const anchored = this.kind === "rimGrass"
          ? Math.min(1, Math.max(0.18, Math.abs(Math.sin((u + v) * Math.PI))))
          : 0.55 + 0.45 * Math.sin((u * 0.8 + v) * Math.PI);
        const xSway = Math.sin(localPhase) * amp * anchored;
        const ySway = Math.cos(localPhase * 0.82 + u * 2.3) * amp * 0.42 * anchored;
        const impulse = this.getImpulseOffset(this.basePositions[offset], this.basePositions[offset + 1]);

        this.positions[offset] = this.basePositions[offset] + xSway + impulse.x;
        this.positions[offset + 1] = this.basePositions[offset + 1] + ySway + impulse.y;
      }
    }

    this.view.geometry.getBuffer("aPosition").update();
  }

  destroy() {
    this.view.destroy();
  }

  private getAmplitude() {
    if (this.kind === "rimGrass") {
      return 0.42 * this.amplitude;
    }
    if (this.kind === "lotusFlowers") {
      return 0.62 * this.amplitude;
    }
    return 0.88 * this.amplitude;
  }

  private getImpulseOffset(x: number, y: number) {
    if (this.kind !== "lotusLeaves" || this.impulses.length === 0) {
      return { x: 0, y: 0 };
    }

    let dx = 0;
    let dy = 0;
    for (const impulse of this.impulses) {
      const progress = Math.min(1, impulse.age / Math.max(0.001, impulse.duration));
      const vx = x - impulse.x;
      const vy = y - impulse.y;
      const d = Math.hypot(vx, vy);
      if (d >= impulse.radius) {
        continue;
      }

      const falloff = Math.pow(1 - d / impulse.radius, 2.2);
      const wave = Math.sin(progress * Math.PI * 2.2 - (d / impulse.radius) * 2.7 + impulse.phase * 0.15);
      const envelope = Math.sin(progress * Math.PI);
      const nx = d > 0.001 ? vx / d : 0;
      const ny = d > 0.001 ? vy / d : 1;
      const power = impulse.strength * falloff * envelope;
      dx += nx * wave * power * 13;
      dy += (ny * wave * 7 - envelope * falloff * impulse.strength * 3.5);
    }

    return { x: dx, y: dy };
  }
}

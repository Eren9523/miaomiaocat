import { MeshSimple, type Texture } from "pixi.js";

import { PlantMotionField } from "./PlantMotionField";

export type PondLayerMeshKind = "lotusLeaves" | "lotusFlowers" | "rimGrass";

type Rect = { x: number; y: number; w: number; h: number };

type PondLayerMeshOptions = {
  alpha?: number;
  tint?: number;
  offsetX?: number;
  offsetY?: number;
  amplitude?: number;
  source?: string;
};

type PondLayerImpulse = {
  x: number;
  y: number;
  radius: number;
  strength: number;
  age: number;
  duration: number;
  phase: number;
  directionX: number;
  directionY: number;
  spin: number;
};

type MotionIsland = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  phase: number;
  seed: number;
  mass: number;
};

type VertexMotionProfile = {
  islandIndex: number;
  weight: number;
  edge: number;
  localX: number;
  localY: number;
  root: number;
  seed: number;
};

type GrassBasis = {
  outward: { x: number; y: number };
  minProjection: number;
  maxProjection: number;
};

const ARTBOARD_WIDTH = 1448;
const ARTBOARD_HEIGHT = 1086;
const ARTBOARD_CENTER_X = ARTBOARD_WIDTH / 2;
const ARTBOARD_CENTER_Y = ARTBOARD_HEIGHT / 2;
const TAU = Math.PI * 2;
const FALLBACK_MOTION_FIELD = new PlantMotionField();

const LOTUS_LEAF_BOUNDS: Rect = { x: 340, y: 144, w: 1001, h: 773 };
const LOTUS_FLOWER_BOUNDS: Rect = { x: 956, y: 160, w: 269, h: 249 };

const GRASS_BOUNDS: Record<string, Rect> = {
  "rim-grass-clump-01": { x: 492, y: 40, w: 193, h: 101 },
  "rim-grass-clump-02": { x: 1140, y: 60, w: 157, h: 169 },
  "rim-grass-clump-03": { x: 952, y: 64, w: 129, h: 89 },
  "rim-grass-clump-04": { x: 716, y: 96, w: 129, h: 121 },
  "rim-grass-clump-05": { x: 260, y: 132, w: 65, h: 65 },
  "rim-grass-clump-06": { x: 1236, y: 152, w: 125, h: 169 },
  "rim-grass-clump-07": { x: 104, y: 156, w: 177, h: 177 },
  "rim-grass-clump-08": { x: 1304, y: 284, w: 85, h: 225 },
  "rim-grass-clump-09": { x: 64, y: 536, w: 121, h: 133 },
  "rim-grass-clump-10": { x: 1208, y: 584, w: 193, h: 237 },
  "rim-grass-clump-11": { x: 180, y: 736, w: 89, h: 93 },
  "rim-grass-clump-12": { x: 368, y: 880, w: 101, h: 101 },
  "rim-grass-clump-13": { x: 672, y: 928, w: 165, h: 101 },
};

const LOTUS_LEAF_REGIONS = [
  { x: 420, y: 600, rx: 54, ry: 48, mass: 1.0 },
  { x: 555, y: 805, rx: 54, ry: 48, mass: 0.95 },
  { x: 725, y: 790, rx: 52, ry: 46, mass: 0.92 },
  { x: 820, y: 660, rx: 58, ry: 52, mass: 0.9 },
  { x: 875, y: 735, rx: 62, ry: 54, mass: 0.96 },
  { x: 905, y: 655, rx: 54, ry: 50, mass: 0.88 },
  { x: 935, y: 230, rx: 46, ry: 42, mass: 0.82 },
  { x: 958, y: 540, rx: 58, ry: 52, mass: 0.88 },
  { x: 1012, y: 455, rx: 52, ry: 48, mass: 0.82 },
  { x: 1045, y: 205, rx: 58, ry: 54, mass: 0.92 },
  { x: 1055, y: 330, rx: 78, ry: 70, mass: 1.08 },
  { x: 1118, y: 606, rx: 78, ry: 68, mass: 1.04 },
  { x: 1195, y: 215, rx: 56, ry: 52, mass: 0.9 },
  { x: 1196, y: 474, rx: 70, ry: 62, mass: 1.0 },
  { x: 1254, y: 350, rx: 48, ry: 44, mass: 0.82 },
  { x: 1252, y: 630, rx: 54, ry: 48, mass: 0.86 },
];

const LOTUS_FLOWER_REGIONS = [
  { x: 950, y: 178, rx: 38, ry: 36, mass: 0.45 },
  { x: 1088, y: 336, rx: 92, ry: 78, mass: 0.56 },
];

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function hash01(x: number, y: number, seed: number) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function scaleRect(rect: Rect, texture: Texture): Rect {
  const sx = (texture.width || ARTBOARD_WIDTH) / ARTBOARD_WIDTH;
  const sy = (texture.height || ARTBOARD_HEIGHT) / ARTBOARD_HEIGHT;
  return {
    x: rect.x * sx,
    y: rect.y * sy,
    w: rect.w * sx,
    h: rect.h * sy,
  };
}

function expandRect(rect: Rect, texture: Texture, padding: number): Rect {
  const width = texture.width || ARTBOARD_WIDTH;
  const height = texture.height || ARTBOARD_HEIGHT;
  const x = Math.max(0, rect.x - padding);
  const y = Math.max(0, rect.y - padding);
  const right = Math.min(width, rect.x + rect.w + padding);
  const bottom = Math.min(height, rect.y + rect.h + padding);
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
}

function sourceKey(source: string) {
  return source.replace(/\\/g, "/").split("/").pop()?.replace(/\.png$/i, "") ?? source;
}

function resolveContentBounds(kind: PondLayerMeshKind, texture: Texture, source: string): Rect {
  if (kind === "lotusLeaves") {
    return expandRect(scaleRect(LOTUS_LEAF_BOUNDS, texture), texture, 34);
  }
  if (kind === "lotusFlowers") {
    return expandRect(scaleRect(LOTUS_FLOWER_BOUNDS, texture), texture, 28);
  }

  const grassBounds = GRASS_BOUNDS[sourceKey(source)];
  if (grassBounds) {
    return expandRect(scaleRect(grassBounds, texture), texture, 34);
  }

  return { x: 0, y: 0, w: texture.width || 1, h: texture.height || 1 };
}

function resolveGridSize(kind: PondLayerMeshKind, bounds: Rect) {
  if (kind === "lotusLeaves") {
    return { cols: 36, rows: 28 };
  }
  if (kind === "lotusFlowers") {
    return { cols: 18, rows: 16 };
  }

  return {
    cols: Math.max(7, Math.min(13, Math.ceil(bounds.w / 21))),
    rows: Math.max(7, Math.min(13, Math.ceil(bounds.h / 21))),
  };
}

function buildGrid(texture: Texture, bounds: Rect, cols: number, rows: number) {
  const vertices = new Float32Array(cols * rows * 2);
  const base = new Float32Array(cols * rows * 2);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];
  const width = texture.width || 1;
  const height = texture.height || 1;

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const u = x / (cols - 1);
      const v = y / (rows - 1);
      const localX = bounds.x + u * bounds.w;
      const localY = bounds.y + v * bounds.h;
      const offset = (y * cols + x) * 2;
      base[offset] = localX;
      base[offset + 1] = localY;
      vertices[offset] = localX;
      vertices[offset + 1] = localY;
      uvs[offset] = localX / width;
      uvs[offset + 1] = localY / height;
    }
  }

  for (let y = 0; y < rows - 1; y += 1) {
    for (let x = 0; x < cols - 1; x += 1) {
      const tl = y * cols + x;
      const tr = tl + 1;
      const bl = (y + 1) * cols + x;
      const br = bl + 1;
      indices.push(tl, bl, tr, tr, bl, br);
    }
  }

  return { vertices, base, uvs, indices: new Uint32Array(indices) };
}

function scaleIsland(
  island: { x: number; y: number; rx: number; ry: number; mass: number },
  texture: Texture,
  phase: number,
  index: number,
): MotionIsland {
  const sx = (texture.width || ARTBOARD_WIDTH) / ARTBOARD_WIDTH;
  const sy = (texture.height || ARTBOARD_HEIGHT) / ARTBOARD_HEIGHT;
  const seed = hash01(island.x, island.y, phase + index);
  return {
    cx: island.x * sx,
    cy: island.y * sy,
    rx: island.rx * sx,
    ry: island.ry * sy,
    phase: phase + seed * TAU + index * 1.73,
    seed,
    mass: island.mass,
  };
}

function normalize(x: number, y: number) {
  const length = Math.max(0.001, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export class PondLayerMesh {
  readonly view: MeshSimple;

  private readonly positions: Float32Array;
  private readonly basePositions: Float32Array;
  private readonly profiles: VertexMotionProfile[];
  private readonly islands: MotionIsland[];
  private readonly phase: number;
  private readonly seed: number;
  private readonly amplitude: number;
  private readonly offsetX: number;
  private readonly offsetY: number;
  private readonly impulses: PondLayerImpulse[] = [];
  /** Spring-damped bend state per motion island/clump (natural gust overshoot). */
  private readonly islandState: { bx: number; by: number; vx: number; vy: number }[];

  constructor(
    texture: Texture,
    readonly kind: PondLayerMeshKind,
    options: PondLayerMeshOptions = {},
  ) {
    const source = options.source ?? kind;
    const contentBounds = resolveContentBounds(kind, texture, source);
    const gridSize = resolveGridSize(kind, contentBounds);
    const grid = buildGrid(texture, contentBounds, gridSize.cols, gridSize.rows);

    this.view = new MeshSimple({
      texture,
      vertices: grid.vertices,
      uvs: grid.uvs,
      indices: grid.indices,
    });
    this.positions = this.view.geometry.getBuffer("aPosition").data as Float32Array;
    this.basePositions = grid.base;
    this.seed = hashString(`${kind}:${source}`);
    this.phase = this.seed * TAU;
    this.islands = this.createMotionIslands(texture, source);
    this.islandState = this.islands.map(() => ({ bx: 0, by: 0, vx: 0, vy: 0 }));
    this.profiles = this.createVertexProfiles(contentBounds);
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

  bumpAt(
    worldPoint: { x: number; y: number },
    strength: number,
    radiusWorld = 82,
    duration = 1.05,
    sourcePoint?: { x: number; y: number },
  ) {
    if (!this.isLotusKind()) {
      return;
    }

    const scaleX = this.view.scale.x || 1;
    const scaleY = this.view.scale.y || 1;
    const scale = Math.max(0.001, (Math.abs(scaleX) + Math.abs(scaleY)) * 0.5);
    const localX = (worldPoint.x - this.view.position.x) / scaleX;
    const localY = (worldPoint.y - this.view.position.y) / scaleY;
    const sourceX = sourcePoint ? (sourcePoint.x - this.view.position.x) / scaleX : localX - 1;
    const sourceY = sourcePoint ? (sourcePoint.y - this.view.position.y) / scaleY : localY;
    const vx = localX - sourceX;
    const vy = localY - sourceY;
    const length = Math.hypot(vx, vy) || 1;
    const directionX = vx / length;
    const directionY = vy / length;
    const impulseSeed = hash01(localX, localY, this.seed + this.impulses.length);

    this.impulses.push({
      x: localX,
      y: localY,
      radius: radiusWorld / scale,
      strength,
      age: 0,
      duration,
      phase: impulseSeed * TAU,
      directionX,
      directionY,
      spin: (impulseSeed > 0.5 ? 1 : -1) * (0.55 + impulseSeed * 0.45),
    });

    if (this.impulses.length > 8) {
      this.impulses.shift();
    }
  }

  update(elapsed: number, deltaSeconds = 0, motionField?: PlantMotionField) {
    if (deltaSeconds > 0) {
      this.ageImpulses(deltaSeconds);
      this.stepSprings(deltaSeconds, elapsed, motionField);
    }

    for (let index = 0; index < this.profiles.length; index += 1) {
      const offset = index * 2;
      const x = this.basePositions[offset];
      const y = this.basePositions[offset + 1];
      const profile = this.profiles[index];
      const ambient = this.getAmbientOffset(x, y, profile, elapsed, motionField);
      const impulse = this.getImpulseOffset(x, y, profile.weight);

      this.positions[offset] = x + ambient.x + impulse.x;
      this.positions[offset + 1] = y + ambient.y + impulse.y;
    }

    this.view.geometry.getBuffer("aPosition").update();
  }

  destroy() {
    this.view.destroy();
  }

  private ageImpulses(deltaSeconds: number) {
    for (const impulse of this.impulses) {
      impulse.age += deltaSeconds;
    }
    for (let index = this.impulses.length - 1; index >= 0; index -= 1) {
      if (this.impulses[index].age >= this.impulses[index].duration) {
        this.impulses.splice(index, 1);
      }
    }
  }

  /**
   * Integrate a spring-damped bend per island/clump, driven by the directional
   * wind. Steady wind settles at a target lean; a gust overshoots then springs
   * back — the "physical" feel. Heavier lotus leaves (mass) are slower/laggier.
   */
  private stepSprings(deltaSeconds: number, elapsed: number, motionField?: PlantMotionField) {
    const field = motionField ?? FALLBACK_MOTION_FIELD;
    const isFlower = this.kind === "lotusFlowers";
    const isGrass = this.kind === "rimGrass";
    const dt = Math.min(0.05, deltaSeconds);

    for (let index = 0; index < this.islands.length; index += 1) {
      const island = this.islands[index];
      const state = this.islandState[index];
      const sample = field.sample(island.cx, island.cy, elapsed, island.seed);

      // Slower + less springy for heavier plates; grass is quick & whippy.
      const omega = (isGrass ? 4.6 : isFlower ? 2.7 : 2.1) / Math.sqrt(Math.max(0.4, island.mass));
      const zeta = isGrass ? 0.26 : isFlower ? 0.62 : 0.5;
      const stiffness = omega * omega;
      const damping = 2 * zeta * omega;
      const gain = isFlower ? 0.6 : 1;
      const targetX = sample.windX * gain;
      const targetY = sample.windY * gain;

      state.vx += ((targetX - state.bx) * stiffness - state.vx * damping) * dt;
      state.vy += ((targetY - state.by) * stiffness - state.vy * damping) * dt;
      state.bx += state.vx * dt;
      state.by += state.vy * dt;
    }
  }

  private createMotionIslands(texture: Texture, source: string) {
    if (this.kind === "lotusLeaves") {
      return LOTUS_LEAF_REGIONS.map((island, index) =>
        scaleIsland(island, texture, this.phase, index),
      );
    }
    if (this.kind === "lotusFlowers") {
      return LOTUS_FLOWER_REGIONS.map((island, index) =>
        scaleIsland(island, texture, this.phase + 0.37, index),
      );
    }

    const bounds = resolveContentBounds(this.kind, texture, source);
    return [
      {
        cx: bounds.x + bounds.w * 0.5,
        cy: bounds.y + bounds.h * 0.5,
        rx: bounds.w * 0.5,
        ry: bounds.h * 0.5,
        phase: this.phase,
        seed: this.seed,
        mass: 1,
      },
    ];
  }

  private createVertexProfiles(bounds: Rect) {
    const profiles: VertexMotionProfile[] = [];
    const grassProfile = this.kind === "rimGrass" ? this.createGrassBasis(bounds) : null;

    for (let index = 0; index < this.basePositions.length; index += 2) {
      const x = this.basePositions[index];
      const y = this.basePositions[index + 1];
      profiles.push(
        this.kind === "rimGrass"
          ? this.createGrassProfile(x, y, bounds, grassProfile)
          : this.createLotusProfile(x, y),
      );
    }

    return profiles;
  }

  private createGrassBasis(bounds: Rect) {
    const centerX = bounds.x + bounds.w * 0.5;
    const centerY = bounds.y + bounds.h * 0.5;
    const outward = normalize(centerX - ARTBOARD_CENTER_X, centerY - ARTBOARD_CENTER_Y);
    const corners = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.w, y: bounds.y },
      { x: bounds.x, y: bounds.y + bounds.h },
      { x: bounds.x + bounds.w, y: bounds.y + bounds.h },
    ];
    const projections = corners.map((point) => point.x * outward.x + point.y * outward.y);

    return {
      outward,
      minProjection: Math.min(...projections),
      maxProjection: Math.max(...projections),
    };
  }

  private createGrassProfile(
    x: number,
    y: number,
    bounds: Rect,
    basis: GrassBasis | null,
  ): VertexMotionProfile {
    if (!basis) {
      return {
        islandIndex: 0,
        weight: 0,
        edge: 0,
        localX: 0,
        localY: 0,
        root: 0,
        seed: this.seed,
      };
    }

    const insetX = Math.min(x - bounds.x, bounds.x + bounds.w - x) / Math.max(1, bounds.w * 0.18);
    const insetY = Math.min(y - bounds.y, bounds.y + bounds.h - y) / Math.max(1, bounds.h * 0.18);
    const edgeFade = smoothstep(Math.min(insetX, insetY));
    const projection = x * basis.outward.x + y * basis.outward.y;
    const span = Math.max(1, basis.maxProjection - basis.minProjection);
    const tip = clamp01((basis.maxProjection - projection) / span);
    const root = smoothstep(tip);
    const sideNoise = hash01(Math.floor(x / 22), Math.floor(y / 22), this.seed);

    return {
      islandIndex: 0,
      weight: edgeFade,
      edge: sideNoise,
      localX: 0,
      localY: 0,
      root,
      seed: this.seed + sideNoise,
    };
  }

  private createLotusProfile(x: number, y: number): VertexMotionProfile {
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let index = 0; index < this.islands.length; index += 1) {
      const island = this.islands[index];
      const dx = (x - island.cx) / Math.max(1, island.rx);
      const dy = (y - island.cy) / Math.max(1, island.ry);
      const distanceValue = Math.hypot(dx, dy);
      if (distanceValue < bestDistance) {
        bestDistance = distanceValue;
        bestIndex = index;
      }
    }

    if (bestIndex < 0 || bestDistance > 1.35) {
      return {
        islandIndex: bestIndex,
        weight: 0,
        edge: 0,
        localX: 0,
        localY: 0,
        root: 0,
        seed: this.seed,
      };
    }

    const island = this.islands[bestIndex];
    const localX = (x - island.cx) / Math.max(1, island.rx);
    const localY = (y - island.cy) / Math.max(1, island.ry);
    const weight = 1 - smoothstep((bestDistance - 0.78) / 0.52);

    return {
      islandIndex: bestIndex,
      weight,
      edge: smoothstep((bestDistance - 0.35) / 0.78),
      localX,
      localY,
      root: 1,
      seed: island.seed,
    };
  }

  private getAmbientOffset(
    x: number,
    y: number,
    profile: VertexMotionProfile,
    elapsed: number,
    motionField?: PlantMotionField,
  ) {
    if (profile.weight <= 0) {
      return { x: 0, y: 0 };
    }

    if (this.kind === "rimGrass") {
      return this.getGrassWindOffset(x, y, profile, elapsed, motionField);
    }

    return this.getLotusOffset(x, y, profile, elapsed, motionField);
  }

  private getGrassWindOffset(
    x: number,
    y: number,
    profile: VertexMotionProfile,
    elapsed: number,
    motionField?: PlantMotionField,
  ) {
    // Whole clump leans with the shared spring bend; anchored at the root so the
    // tip travels most (cantilever). A fine flutter shimmers the tips, stronger
    // during gusts. Everything shares the one global wind direction.
    const state = this.islandState[0] ?? { bx: 0, by: 0, vx: 0, vy: 0 };
    const sample =
      motionField?.sample(x, y, elapsed, profile.seed) ??
      this.fallbackSample(x, y, elapsed, profile.seed);
    const bend = Math.pow(profile.root, 1.42) * profile.weight;
    const flutter = sample.flutter * (0.14 + profile.edge * 0.16) * (0.6 + sample.gust * 1.3);
    const amp = 9 * this.amplitude;

    return {
      x: (state.bx * amp + flutter * 2.4) * bend,
      y: (state.by * amp * 0.7 + flutter * 1.7) * bend,
    };
  }

  private getLotusOffset(
    x: number,
    y: number,
    profile: VertexMotionProfile,
    elapsed: number,
    motionField?: PlantMotionField,
  ) {
    const island = this.islands[profile.islandIndex];
    if (!island) {
      return { x: 0, y: 0 };
    }

    const state = this.islandState[profile.islandIndex] ?? { bx: 0, by: 0, vx: 0, vy: 0 };
    const sample =
      motionField?.sample(island.cx, island.cy, elapsed, island.seed) ??
      this.fallbackSample(island.cx, island.cy, elapsed, island.seed);
    const isFlower = this.kind === "lotusFlowers";
    const plateAmp = (isFlower ? 2.2 : 5.2) * this.amplitude;

    // Coherent lean/drift = spring bend (whole leaf tilts with the wind) + a slow
    // near-uniform water drift + a tiny buoyant bob. No swirl around the centre.
    const driftX = state.bx * plateAmp + sample.waterX * (isFlower ? 0.4 : 1.1) * plateAmp * 0.3;
    const driftY =
      state.by * plateAmp * 0.85 +
      sample.waterY * (isFlower ? 0.3 : 0.9) * plateAmp * 0.3 +
      Math.sin(elapsed * 0.5 + island.phase) * (isFlower ? 0.2 : 0.5);

    // The leaf rim ruffles as the breeze passes — a travelling wave around the
    // edge, stronger during gusts.
    const edgeRipple =
      Math.sin(
        elapsed * (isFlower ? 0.6 : 0.95) + island.phase * 1.3 + (profile.localX + profile.localY) * 1.7,
      ) *
      profile.edge *
      (isFlower ? 0.12 : 0.5) *
      this.amplitude *
      (0.7 + sample.gust * 0.8);

    return {
      x: (driftX + profile.localX * edgeRipple * 0.2) * profile.weight,
      y: (driftY + profile.localY * edgeRipple * 0.2 - Math.abs(edgeRipple) * 0.4) * profile.weight,
    };
  }

  private fallbackSample(
    x: number,
    y: number,
    elapsed: number,
    seed: number,
  ) {
    return FALLBACK_MOTION_FIELD.sample(x, y, elapsed, seed);
  }

  private getImpulseOffset(x: number, y: number, regionWeight: number) {
    if (!this.isLotusKind() || this.impulses.length === 0 || regionWeight <= 0) {
      return { x: 0, y: 0 };
    }

    const plateTravel = this.kind === "lotusFlowers" ? 3.2 : 7.2;
    const plateSpin = this.kind === "lotusFlowers" ? 0.012 : 0.032;
    const bob = this.kind === "lotusFlowers" ? 0.55 : 1.15;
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

      const innerRadius = impulse.radius * 0.62;
      const falloff =
        d <= innerRadius
          ? 1
          : 1 - smoothstep((d - innerRadius) / Math.max(1, impulse.radius - innerRadius));
      const spring =
        (Math.sin(impulse.age * 17.5 + 0.42) * Math.exp(-impulse.age * 2.8) +
          Math.sin(impulse.age * 30 + impulse.phase) * Math.exp(-impulse.age * 5.2) * 0.18) *
        (1 - smoothstep(progress));
      const power = impulse.strength * spring * falloff * regionWeight;
      const rotation = impulse.spin * power * plateSpin;

      dx += impulse.directionX * power * plateTravel - vy * rotation;
      dy += impulse.directionY * power * plateTravel + vx * rotation - Math.abs(power) * bob;
    }

    return { x: dx, y: dy };
  }

  private isLotusKind() {
    return this.kind === "lotusLeaves" || this.kind === "lotusFlowers";
  }
}

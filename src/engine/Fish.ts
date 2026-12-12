import { BlurFilter, Container, Graphics, MeshSimple, Sprite, type Texture } from "pixi.js";

import type { FoodPellet } from "./FoodPellet";
import type { FinTextures, LayeredKoiConfig } from "./layeredFish";
import type { Point, PondBounds } from "./fishBehavior";
import {
  clampToEllipse,
  distance,
  ellipseEdgeForce,
  isInsideEllipse,
  length,
  lerp,
  normalize,
  nudgeTowardInside,
  randomPointInEllipse,
  randomRange,
  wrapAngle,
} from "./fishBehavior";
import { FISH_REST_DUTY_RANGE, getFishContainmentPadding } from "./fishGeometry";
import { updateStuckEscapeState, type StuckEscapeState } from "./fishStuckEscape";
import type { FlowField } from "./FlowField";
import type { PondBoundary } from "./PondBoundary";

export type FishState = "wander" | "seekFood" | "eating";

const SEGMENTS = 34;
const ROWS = 13;
const TWO_PI = Math.PI * 2;
const WAVE_COUNT = 1.12;
const MAX_WAVE_AMP = 0.26;
const MAX_TURN_BEND = 0.26;

type AvoidanceResult = {
  force: Point;
  lateral: number;
  forward: number;
  strongestPush: number;
  side: number;
};

type FishBehaviorOptions = {
  shadeSeeker?: boolean;
  spawnPoint?: Point;
  spawnIndex?: number;
  spawnCount?: number;
  onTailWake?: (point: Point, direction: Point, strength: number) => void;
  fins?: { textures: FinTextures; config: LayeredKoiConfig };
};

type PectoralFinSprite = {
  sp: Sprite;
  open: number;
  openAngle: number;
  foldAngle: number;
  sideSign: number;
  /** Attach column along the body (0 = tail, 1 = head) — the fin root is glued
   *  to the deforming spine here so it follows the body's bend. */
  uPec: number;
  /** Signed distance from the spine to the actual body edge at the attach point,
   *  as a fraction of body height (negative = top side). The fin root sits here,
   *  along the deforming normal — NOT at the wider mesh-silhouette edge. */
  edgeFrac: number;
};

type BodyGrid = {
  vertices: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
};

type CollisionPoint = Point & {
  radius: number;
};

function buildBodyGrid(segments: number, rows: number, w: number, h: number): BodyGrid {
  const vertices = new Float32Array(segments * rows * 2);
  const uvs = new Float32Array(segments * rows * 2);

  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < segments; i += 1) {
      const idx = (j * segments + i) * 2;
      vertices[idx] = (i / (segments - 1) - 0.5) * w;
      vertices[idx + 1] = (j / (rows - 1) - 0.5) * h;
      uvs[idx] = i / (segments - 1);
      uvs[idx + 1] = j / (rows - 1);
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < rows - 1; j += 1) {
    for (let i = 0; i < segments - 1; i += 1) {
      const tl = j * segments + i;
      const tr = tl + 1;
      const bl = (j + 1) * segments + i;
      const br = bl + 1;
      indices.push(tl, bl, tr, tr, bl, br);
    }
  }

  return { vertices, uvs, indices: new Uint32Array(indices) };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function damp(current: number, target: number, stiffness: number, deltaSeconds: number) {
  return lerp(current, target, 1 - Math.exp(-stiffness * deltaSeconds));
}

function approach(current: number, target: number, amount: number) {
  if (current < target) {
    return Math.min(target, current + amount);
  }

  return Math.max(target, current - amount);
}

function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y;
}

function normalizeShadowAngle(angle: number) {
  const normalized = angle % Math.PI;
  return normalized < 0 ? normalized + Math.PI : normalized;
}

function wrapHalfTurn(angle: number) {
  let wrapped = (angle + Math.PI / 2) % Math.PI;
  if (wrapped < 0) wrapped += Math.PI;
  return wrapped - Math.PI / 2;
}

function bodyHalfWidthAt(u: number, halfHeight: number) {
  const belly = 0.58 + 0.42 * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.45);
  const tailGate = 0.32 + 0.68 * clamp(u / 0.14, 0, 1);
  const headGate = 0.5 + 0.5 * clamp((1 - u) / 0.09, 0, 1);
  return halfHeight * belly * Math.min(tailGate, headGate);
}

export class Fish {
  readonly view = new Container();
  readonly shadow = new Graphics();
  readonly position: Point;
  readonly velocity: Point;

  speed: number;
  target: Point;
  state: FishState = "wander";

  private readonly mesh: MeshSimple;
  private readonly positions: Float32Array;
  private readonly bodyWidth: number;
  private readonly bodyHeight: number;
  private readonly segmentLength: number;
  private readonly spineX = new Float32Array(SEGMENTS);
  private readonly spineY = new Float32Array(SEGMENTS);
  private readonly radius: number;
  private readonly bodyCollisionRadius: number;
  private readonly headCollisionRadius: number;
  private readonly tailCollisionRadius: number;
  private readonly headCollisionOffset: number;
  private readonly tailCollisionOffset: number;
  private readonly containmentPadding: number;
  private readonly shadeSeeker: boolean;
  private readonly preferredAngle: number;
  private readonly preferredRadius: number;
  private readonly socialDistance: number;
  private readonly onTailWake?: (point: Point, direction: Point, strength: number) => void;
  private readonly shadowBlur = new BlurFilter({ strength: 4.5, quality: 3 });
  private readonly shadowBodyX: number;
  private readonly shadowBodyY: number;

  private startle = 0;
  private turnBend = 0;
  private eatTimer = 0;
  private eatDuration = 1;
  private targetFood: FoodPellet | null = null;
  private wanderTimer = 0;
  private readonly wobbleSeed = Math.random() * 1000;
  private readonly drag: number;
  private readonly mass: number;
  private tailPhase = Math.random() * TWO_PI;
  private nextTailWakePhase = this.tailPhase + TWO_PI;
  private pectoralPhase = Math.random() * TWO_PI;
  private finTop?: PectoralFinSprite;
  private finBot?: PectoralFinSprite;
  private pulse = 0;
  private headingAngle = 0;
  private shadowRotation = 0;
  private angularVelocity = 0;
  private lateralVelocity = 0;
  private restTimer = Math.random() < FISH_REST_DUTY_RANGE.min ? randomRange(0.8, 4.2) : 0;
  private activeTimer = randomRange(1.4, 4.6);
  private turnBias = Math.random() < 0.5 ? -1 : 1;
  private flickTimer = 0;
  private flickDuration = 0.001;
  private flickCooldown = 0;
  private flickSide = this.turnBias;
  private uTurnTimer = 0;
  private uTurnSide = this.turnBias;
  private burst = 0;
  private escapeKickTimer = 0;
  private escapeKickDuration = 0.001;
  private escapeKickSide = this.turnBias;
  private escapeVector: Point = { x: 1, y: 0 };
  private stuckEscape: StuckEscapeState = { stuckSeconds: 0, cooldownSeconds: 0 };
  /** Extra tail-bend amplitude during a stuck-escape burst (猛甩尾). */
  private escapePowerBend = 0;
  private collisionCooldown = 0;
  private collisionRetargetCooldown = 0;

  constructor(
    texture: Texture,
    bounds: PondBounds,
    boundary: PondBoundary | null,
    scale: number,
    speed: number,
    options: FishBehaviorOptions = {}
  ) {
    const w = texture.width;
    const h = texture.height;
    this.bodyWidth = w;
    this.bodyHeight = h;
    this.segmentLength = w / (SEGMENTS - 1);
    this.radius = w * scale * 0.42;
    this.bodyCollisionRadius = w * scale * 0.24;
    this.headCollisionRadius = w * scale * 0.15;
    this.tailCollisionRadius = w * scale * 0.11;
    this.headCollisionOffset = w * scale * 0.28;
    this.tailCollisionOffset = -w * scale * 0.36;
    this.containmentPadding = getFishContainmentPadding(this.radius);
    this.shadeSeeker = options.shadeSeeker ?? false;
    this.onTailWake = options.onTailWake;
    const slotCount = Math.max(1, options.spawnCount ?? 1);
    const slot = options.spawnIndex ?? Math.floor(Math.random() * slotCount);
    this.preferredAngle = (slot / slotCount) * TWO_PI + randomRange(-0.36, 0.36);
    this.preferredRadius = randomRange(0.28, 0.72);
    this.socialDistance = randomRange(86, 128);

    const grid = buildBodyGrid(SEGMENTS, ROWS, w, h);
    this.mesh = new MeshSimple({
      texture,
      vertices: grid.vertices,
      uvs: grid.uvs,
      indices: grid.indices,
    });
    this.mesh.alpha = 1;
    // A restrained green-water attenuation applies to body and separate fins
    // together. Keep the fish opaque; transparency would expose bottom detail
    // through their painted bodies rather than suggest submergence.
    this.view.tint = 0xd6ebe2;
    this.positions = this.mesh.geometry.getBuffer("aPosition").data as Float32Array;
    this.shadowBodyX = w * scale * 0.34;
    this.shadowBodyY = h * scale * 0.22;

    this.view.addChild(this.mesh);
    if (options.fins) {
      const { textures, config } = options.fins;
      const make = (
        tex: Texture,
        anchor: [number, number],
        finScale: number,
        attach: [number, number],
        openAngle: number,
        foldAngle: number,
        sideSign: number
      ): PectoralFinSprite => {
        const sp = new Sprite(tex);
        sp.eventMode = "none";
        sp.anchor.set(anchor[0], anchor[1]);
        sp.scale.set(finScale);
        sp.alpha = 0.92;
        sp.rotation = foldAngle;
        // Render the fins UNDER the body (index 0) so the root tucks beneath the
        // fish and only the blade past the body edge shows — no pasted-on seam.
        this.view.addChildAt(sp, 0);
        // Position/rotation are re-glued to the deforming spine every frame.
        return { sp, open: 0, openAngle, foldAngle, sideSign, uPec: attach[0], edgeFrac: attach[1] - 0.5 };
      };
      this.finTop = make(textures.pecL, config.rootAnchorL, config.finScaleL, config.attachTopFrac, config.openTop, config.foldTop, -1);
      this.finBot = make(textures.pecR, config.rootAnchorR, config.finScaleR, config.attachBotFrac, config.openBot, config.foldBot, 1);
    }
    this.view.scale.set(scale);

    this.shadow.eventMode = "none";
    this.shadow.filters = [this.shadowBlur];

    const motionBounds = this.getMotionBounds(bounds);
    this.position = options.spawnPoint ? { ...options.spawnPoint } : this.randomMotionPoint(bounds, boundary);
    this.velocity = normalize({ x: randomRange(-1, 1), y: randomRange(-1, 1) });
    this.velocity.x *= speed * randomRange(0.35, 0.7);
    this.velocity.y *= speed * randomRange(0.35, 0.7);
    this.speed = speed;
    this.target = boundary ? this.randomMotionPoint(bounds, boundary) : randomPointInEllipse(motionBounds);
    this.drag = randomRange(0.965, 0.982);
    this.mass = randomRange(0.9, 1.35);

    this.view.position.set(this.position.x, this.position.y);
    this.headingAngle = Math.atan2(this.velocity.y, this.velocity.x);
    this.shadowRotation = this.headingAngle;
    this.view.rotation = this.headingAngle;
    this.updateShadow(1 / 60);
  }

  private getMotionBounds(bounds: PondBounds): PondBounds {
    return {
      cx: bounds.cx,
      cy: bounds.cy,
      rx: Math.max(24, bounds.rx - this.containmentPadding),
      ry: Math.max(24, bounds.ry - this.containmentPadding),
    };
  }

  private createDorsalFin(): Graphics {
    const fin = new Graphics();
    const finLength = this.bodyWidth * 0.28;
    const finHeight = this.bodyHeight * 0.12;

    // Dorsal (back) fin – a gentle serrated triangle along the upper back.
    // Drawn as a series of connected points for a natural ragged edge.
    fin.moveTo(-finLength * 0.42, -finHeight * 0.08);
    fin.quadraticCurveTo(-finLength * 0.1, -finHeight * 1.1, finLength * 0.15, -finHeight * 0.95);
    fin.quadraticCurveTo(finLength * 0.35, -finHeight * 0.55, finLength * 0.38, -finHeight * 0.06);
    fin.lineTo(-finLength * 0.42, -finHeight * 0.06);
    fin.closePath();

    fin.fill({ color: 0xe8c078, alpha: 0.22 });
    fin.stroke({ color: 0xc49a4e, alpha: 0.10, width: 0.5 });

    // Position along the upper back (~40% from head)
    fin.position.set(this.bodyWidth * 0.05, -this.bodyHeight * 0.38);
    fin.alpha = 0.65;

    return fin;
  }

  update(
    deltaSeconds: number,
    elapsed: number,
    bounds: PondBounds,
    boundary: PondBoundary | null,
    foods: FoodPellet[],
    flowField: FlowField,
    neighbors: Fish[],
    shadeAnchors: Point[] = []
  ) {
    this.collisionCooldown = Math.max(0, this.collisionCooldown - deltaSeconds);
    this.collisionRetargetCooldown = Math.max(0, this.collisionRetargetCooldown - deltaSeconds);

    if (this.state !== "eating") {
      this.pickFoodIfClose(foods);
    }

    if (this.state === "eating") {
      this.updateEating(deltaSeconds, elapsed, bounds, boundary, flowField, shadeAnchors);
      return;
    }

    const motionBounds = this.getMotionBounds(bounds);
    let isResting = false;

    if (this.state === "seekFood" && this.targetFood && !this.targetFood.eaten) {
      this.restTimer = 0;
      this.target = this.targetFood.position;
      if (distance(this.position, this.targetFood.position) < 28) {
        this.targetFood.markEaten();
        this.state = "eating";
        this.eatTimer = randomRange(0.55, 1.1);
        this.eatDuration = this.eatTimer;
        this.triggerTailFlick(this.turnBias, 0.22);
        return;
      }
    } else {
      this.state = "wander";
      this.targetFood = null;
      isResting = this.updateActivityCycle(deltaSeconds);

      if (isResting) {
        this.wanderTimer = Math.max(this.wanderTimer, 0.75);
      } else {
        this.wanderTimer -= deltaSeconds;
      }

      if (!isResting && (this.wanderTimer <= 0 || distance(this.position, this.target) < 42)) {
        this.target = this.randomMotionPoint(bounds, boundary, shadeAnchors);
        this.wanderTimer = randomRange(1.8, 4.2);
      }
    }

    if (!this.isInsideMotion(this.position, motionBounds, boundary)) {
      this.target = this.nudgeMotionInside(this.position, bounds, motionBounds, boundary, 0.4);
      this.state = "wander";
      this.targetFood = null;
      isResting = false;
    }

    const desired = this.getDesiredVelocity(elapsed, bounds, flowField, isResting);
    const edge = this.getEdgeForce(this.position, motionBounds, boundary);
    const avoidance = this.computeAvoidance(neighbors);
    const headingBeforeTurn = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const edgeLength = length(edge);
    const edgePressure =
      edgeLength > 0
        ? clamp(edgeLength / 1.25, 0, 1.4) *
          (0.35 + Math.max(0, -dot(headingBeforeTurn, normalize(edge))) * 0.65)
        : 0;
    const crowdPressure = clamp(avoidance.strongestPush / 0.95, 0, 1.4);
    const escapeState = updateStuckEscapeState(this.stuckEscape, {
      deltaSeconds,
      pressure: Math.max(edgePressure, crowdPressure),
    });
    this.stuckEscape = escapeState.state;

    if (escapeState.shouldEscape) {
      this.triggerStuckEscape(bounds, motionBounds, boundary, neighbors, avoidance, edge);
    }

    desired.x += edge.x * this.speed * 1.8 + avoidance.force.x * this.speed * 1.35;
    desired.y += edge.y * this.speed * 1.8 + avoidance.force.y * this.speed * 1.35;
    const escapeStrength = this.getEscapeStrength();
    desired.x += this.escapeVector.x * this.speed * escapeStrength * 1.1;
    desired.y += this.escapeVector.y * this.speed * escapeStrength * 1.1;

    const flow = flowField.getVelocity(this.position, bounds, elapsed + this.wobbleSeed * 0.01);
    desired.x += flow.x * 0.18;
    desired.y += flow.y * 0.14;

    this.updateHeading(deltaSeconds, desired, avoidance);

    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    const maxSpeed =
      (this.state === "seekFood" ? this.speed * 1.72 : this.speed * (isResting ? 0.48 : 1.16)) *
      (1 + escapeStrength * 0.42);
    const minCruiseSpeed = isResting ? this.speed * 0.025 : this.speed * 0.28;
    const desiredSpeed = clamp(length(desired), minCruiseSpeed, maxSpeed);
    const currentForward = Math.max(isResting ? 0 : this.speed * 0.18, dot(this.velocity, heading));
    const flickStrength = this.getFlickStrength();
    this.burst = Math.max(0, this.burst - deltaSeconds * 1.45);
    const turnLoad = Math.min(1, Math.abs(this.angularVelocity) / 2.8);
    const targetForward =
      desiredSpeed *
        (1 - Math.min(0.34, turnLoad * 0.2 + flickStrength * 0.14)) *
        (isResting ? 0.55 : 1) +
      avoidance.forward * this.speed +
      this.burst * this.speed * 0.28 +
      escapeStrength * this.speed * 0.72;
    const forward = damp(
      currentForward,
      clamp(targetForward, isResting ? this.speed * 0.02 : this.speed * 0.22, maxSpeed),
      (this.state === "seekFood" ? 4.8 : isResting ? 1.35 : 3.2) / this.mass,
      deltaSeconds
    );
    const lateralTarget = clamp(
      avoidance.lateral * this.speed * 0.26 +
        dot(flow, lateralAxis) * 0.06 +
        this.flickSide * this.speed * flickStrength * 0.3 +
        this.escapeKickSide * this.speed * escapeStrength * 0.24,
      -this.speed * 0.38,
      this.speed * 0.38
    );
    this.lateralVelocity = damp(
      this.lateralVelocity,
      lateralTarget,
      (5.5 + flickStrength * 12) / this.mass,
      deltaSeconds
    );
    this.lateralVelocity *= this.drag;
    this.velocity.x = heading.x * forward + lateralAxis.x * this.lateralVelocity * 0.36 + flow.x * 0.05;
    this.velocity.y = heading.y * forward + lateralAxis.y * this.lateralVelocity * 0.36 + flow.y * 0.05;

    this.position.x += this.velocity.x * deltaSeconds;
    this.position.y += this.velocity.y * deltaSeconds;

    const clamped = this.clampToMotion(this.position, motionBounds, boundary);
    if (distance(this.position, clamped) > 0.4) {
      const inwardAngle = Math.atan2(clamped.y - this.position.y, clamped.x - this.position.x);
      this.triggerTailFlick(Math.sign(wrapAngle(inwardAngle - this.headingAngle)) || this.turnBias, 0.34);
      this.target = this.nudgeMotionInside(clamped, bounds, motionBounds, boundary, 0.3);
    }
    this.position.x = clamped.x;
    this.position.y = clamped.y;

    this.separate(neighbors, bounds, boundary, shadeAnchors);

    if (this.startle > 0) {
      this.startle = Math.max(0, this.startle - deltaSeconds);
    }
    if (this.flickTimer > 0) {
      this.flickTimer = Math.max(0, this.flickTimer - deltaSeconds);
    }
    if (this.flickCooldown > 0) {
      this.flickCooldown = Math.max(0, this.flickCooldown - deltaSeconds);
    }
    if (this.uTurnTimer > 0) {
      this.uTurnTimer = Math.max(0, this.uTurnTimer - deltaSeconds);
    }
    if (this.escapeKickTimer > 0) {
      this.escapeKickTimer = Math.max(0, this.escapeKickTimer - deltaSeconds);
      // Power bend peaks mid-escape then fades
      const escapeProgress = this.getEscapeStrength();
      if (escapeProgress > 0.01) {
        this.escapePowerBend *= 0.92; // gradual return
      } else {
        this.escapePowerBend *= 0.7; // quick settle after escape ends
        if (Math.abs(this.escapePowerBend) < 0.02) this.escapePowerBend = 0;
      }
    } else {
      // Fully reset when not in escape
      this.escapePowerBend = 0;
    }

    const swimSpeed = length(this.velocity);
    this.pulse = damp(this.pulse, Math.min(1, swimSpeed / (this.speed * 1.35)), 4.6, deltaSeconds);
    this.tailPhase +=
      deltaSeconds *
      ((isResting ? 1.8 : 5.2) +
        swimSpeed * 0.08 +
        this.startle * 8 +
        flickStrength * 16 +
        turnLoad * 3.5 +
        escapeStrength * 28);
    this.emitTailWakeIfNeeded(swimSpeed, isResting, flickStrength, escapeStrength);

    const turnSignal = clamp(
      this.angularVelocity / 4.1 + this.flickSide * flickStrength * 0.1 + this.escapeKickSide * escapeStrength * 0.18,
      -0.58,
      0.58
    );
    this.turnBend = damp(this.turnBend, turnSignal, 7 + flickStrength * 8, deltaSeconds);

    this.view.rotation = this.headingAngle;
    this.view.position.set(this.position.x, this.position.y);
    this.updateFins(deltaSeconds, swimSpeed, isResting);
    this.applyBodyWave(
      (0.12 + this.pulse * 0.17 + this.startle * 0.06 + flickStrength * 0.12 + escapeStrength * 0.2) *
        (isResting ? 0.58 : 1),
      this.turnBend + this.escapeKickSide * escapeStrength * 0.2 + this.escapePowerBend
    );
    this.updateShadow(deltaSeconds);
  }

  /**
   * Separate pectoral-fin sprites (layered koi only): each fin pivots at its root
   * and blends between open (fanned out to the side) and folded (swept back along
   * the body). Amplitude + frequency of that blend is the whole fin model:
   * hover/rest -> active sculling oscillation; cruise -> folded, faint flutter;
   * sprint -> folded; turn -> inner fin fans open as a brake.
   */
  private updateFins(deltaSeconds: number, swimSpeed: number, isResting: boolean) {
    if (!this.finTop && !this.finBot) {
      return;
    }
    const flickStrength = this.getFlickStrength();
    const escapeStrength = this.getEscapeStrength();
    const speedNorm = clamp(swimSpeed / Math.max(1, this.speed * 1.18), 0, 1.5);
    const stationKeeping = clamp((0.6 - speedNorm) / 0.55, 0, 1);
    const hover = clamp(stationKeeping + (isResting ? 0.45 : 0), 0, 1);
    const sprint = clamp(
      (speedNorm - 0.9) / 0.35 + this.burst * 0.5 + flickStrength * 0.45 + escapeStrength * 0.9,
      0,
      1
    );
    const turnSignal = clamp(this.angularVelocity / 2, -1, 1);
    const turnLoad = Math.abs(turnSignal);
    this.pectoralPhase += deltaSeconds * (2.8 + hover * 4.2 + turnLoad * 2.2);
    const phase = this.pectoralPhase + this.wobbleSeed * 0.017;
    const scull = hover * (0.5 + 0.5 * Math.sin(phase));
    const headIndex = SEGMENTS - 1;

    for (const fin of [this.finTop, this.finBot]) {
      if (!fin) continue;
      // Inner-fin "brake" asymmetry kept very subtle (looked unnatural when strong).
      const brake = Math.max(0, fin.sideSign * turnSignal) * (0.12 + turnLoad * 0.1);
      const flutter = (1 - hover) * 0.06 * (0.5 + 0.5 * Math.sin(phase * 1.6 + fin.sideSign * 1.3));
      const target = clamp((scull + brake + flutter) * (1 - sprint), 0, 1);
      fin.open = damp(fin.open, target, 11 + flickStrength * 6 + escapeStrength * 9, deltaSeconds);

      // Glue the fin root to the DEFORMED spine at its attach column, so the fin
      // follows the body's traveling wave and turn-bend instead of detaching.
      const i = clamp(Math.round(fin.uPec * headIndex), 1, headIndex - 1);
      const dx = this.spineX[i + 1] - this.spineX[i - 1];
      const dy = this.spineY[i + 1] - this.spineY[i - 1];
      const tl = Math.max(0.001, Math.hypot(dx, dy));
      const nx = -dy / tl;
      const ny = dx / tl;
      const tangent = Math.atan2(dy, dx);
      // Root sits at the ACTUAL body edge (edgeFrac * bodyHeight from the spine),
      // along the deforming normal — tucked slightly inside (0.92) so it stays on
      // the body and follows the bend, instead of the far mesh-silhouette edge.
      const edge = fin.edgeFrac * this.bodyHeight * 0.92;
      fin.sp.position.set(this.spineX[i] + nx * edge, this.spineY[i] + ny * edge);
      const scullRock = Math.sin(phase) * 0.24 * fin.open * fin.sideSign;
      fin.sp.rotation = tangent + lerp(fin.foldAngle, fin.openAngle, fin.open) + scullRock;
    }
  }

  private updateActivityCycle(deltaSeconds: number) {
    if (this.escapeKickTimer > 0 || this.startle > 0.42 || this.flickTimer > 0.18) {
      this.restTimer = 0;
      this.activeTimer = Math.max(this.activeTimer, 1.1);
      return false;
    }

    if (this.restTimer > 0) {
      this.restTimer = Math.max(0, this.restTimer - deltaSeconds);
      return true;
    }

    this.activeTimer -= deltaSeconds;
    if (this.activeTimer <= 0) {
      const cycleSeconds = randomRange(5.2, 8.8);
      const restShare = randomRange(FISH_REST_DUTY_RANGE.min, FISH_REST_DUTY_RANGE.max);
      this.restTimer = cycleSeconds * restShare;
      this.activeTimer = cycleSeconds * (1 - restShare);
      return true;
    }

    return false;
  }

  private randomMotionPoint(bounds: PondBounds, boundary: PondBoundary | null, shadeAnchors: Point[] = []) {
    if (this.shadeSeeker && shadeAnchors.length > 0 && Math.random() < 0.72) {
      const anchor = shadeAnchors[Math.floor(Math.random() * shadeAnchors.length)];
      const angle = Math.random() * TWO_PI;
      const radiusX = bounds.rx * randomRange(0.045, 0.13);
      const radiusY = bounds.ry * randomRange(0.045, 0.13);
      const point = {
        x: anchor.x + Math.cos(angle) * radiusX,
        y: anchor.y + Math.sin(angle) * radiusY,
      };
      return boundary ? boundary.clamp(point, this.containmentPadding) : clampToEllipse(point, this.getMotionBounds(bounds));
    }

    if (Math.random() < 0.62) {
      const center = {
        x: bounds.cx + Math.cos(this.preferredAngle) * bounds.rx * this.preferredRadius * 0.62,
        y: bounds.cy + Math.sin(this.preferredAngle) * bounds.ry * this.preferredRadius * 0.62,
      };
      const point = {
        x: center.x + randomRange(-bounds.rx * 0.18, bounds.rx * 0.18),
        y: center.y + randomRange(-bounds.ry * 0.16, bounds.ry * 0.16),
      };
      return boundary ? boundary.clamp(point, this.containmentPadding) : clampToEllipse(point, this.getMotionBounds(bounds));
    }

    return boundary ? boundary.randomPoint(this.containmentPadding) : randomPointInEllipse(this.getMotionBounds(bounds));
  }

  private isInsideMotion(point: Point, motionBounds: PondBounds, boundary: PondBoundary | null) {
    return boundary
      ? boundary.contains(point, this.containmentPadding)
      : isInsideEllipse(point, motionBounds, 0);
  }

  private clampToMotion(point: Point, motionBounds: PondBounds, boundary: PondBoundary | null) {
    return boundary ? boundary.clamp(point, this.containmentPadding) : clampToEllipse(point, motionBounds, 0);
  }

  private nudgeMotionInside(
    point: Point,
    bounds: PondBounds,
    motionBounds: PondBounds,
    boundary: PondBoundary | null,
    amount: number
  ) {
    if (!boundary) {
      return nudgeTowardInside(point, motionBounds, amount);
    }

    const clamped = boundary.clamp(point, this.containmentPadding);
    const center = { x: bounds.cx, y: bounds.cy };
    return {
      x: lerp(clamped.x, center.x, amount * 0.45),
      y: lerp(clamped.y, center.y, amount * 0.45),
    };
  }

  private getEdgeForce(point: Point, motionBounds: PondBounds, boundary: PondBoundary | null) {
    return boundary
      ? boundary.edgeForce(point, this.containmentPadding, Math.max(42, this.radius * 2.05))
      : ellipseEdgeForce(point, motionBounds);
  }

  private getSoftCollisionPoints(): CollisionPoint[] {
    const axis = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    return [
      {
        x: this.position.x + axis.x * this.headCollisionOffset,
        y: this.position.y + axis.y * this.headCollisionOffset,
        radius: this.headCollisionRadius,
      },
      {
        x: this.position.x,
        y: this.position.y,
        radius: this.bodyCollisionRadius,
      },
      {
        x: this.position.x + axis.x * this.tailCollisionOffset,
        y: this.position.y + axis.y * this.tailCollisionOffset,
        radius: this.tailCollisionRadius,
      },
    ];
  }

  private getSoftBodyContact(other: Fish) {
    const points = this.getSoftCollisionPoints();
    const otherPoints = other.getSoftCollisionPoints();
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestTouch = this.bodyCollisionRadius + other.bodyCollisionRadius;
    let bestNormal = normalize({
      x: this.position.x - other.position.x,
      y: this.position.y - other.position.y,
    });

    for (const point of points) {
      for (const otherPoint of otherPoints) {
        const d = distance(point, otherPoint);
        const touch = point.radius + otherPoint.radius;
        const gap = d - touch;
        const currentGap = bestDistance - bestTouch;
        if (gap < currentGap) {
          bestDistance = d;
          bestTouch = touch;
          bestNormal = d > 0.001
            ? normalize({ x: point.x - otherPoint.x, y: point.y - otherPoint.y })
            : bestNormal;
        }
      }
    }

    return {
      distance: bestDistance,
      normal: bestNormal,
      touch: bestTouch,
    };
  }

  /** Hard positional push so koi never visibly overlap (steering alone is too soft). */
  private separate(neighbors: Fish[], bounds: PondBounds, boundary: PondBoundary | null, shadeAnchors: Point[]) {
    for (const other of neighbors) {
      if (other === this) continue;
      const contact = this.getSoftBodyContact(other);
      const minDist = contact.touch * 0.96;
      if (contact.distance < minDist) {
        const overlap = minDist - contact.distance;
        const correction = overlap * 0.45;
        this.position.x += contact.normal.x * correction;
        this.position.y += contact.normal.y * correction;
        const closingSpeed = dot(this.velocity, contact.normal);
        if (closingSpeed < 0) {
          this.velocity.x -= contact.normal.x * closingSpeed * 0.62;
          this.velocity.y -= contact.normal.y * closingSpeed * 0.62;
        }
        this.velocity.x += contact.normal.x * Math.min(this.speed * 0.16, overlap * 0.42);
        this.velocity.y += contact.normal.y * Math.min(this.speed * 0.16, overlap * 0.42);
        this.collisionCooldown = Math.max(this.collisionCooldown, 0.24);

        if (this.collisionRetargetCooldown <= 0 && overlap > contact.touch * 0.24) {
          this.target = this.randomMotionPoint(bounds, boundary, shadeAnchors);
          this.wanderTimer = randomRange(0.85, 1.7);
          this.collisionRetargetCooldown = randomRange(0.7, 1.2);
        }
      }
    }
  }

  private computeAvoidance(neighbors: Fish[]): AvoidanceResult {
    let x = 0;
    let y = 0;
    let lateral = 0;
    let forward = 0;
    let strongestPush = 0;
    let side = this.turnBias;
    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };

    for (const other of neighbors) {
      if (other === this) continue;
      const contact = this.getSoftBodyContact(other);
      const touch = contact.touch;
      const awareness = Math.min(this.socialDistance, touch * 1.52 + 16);
      if (contact.distance >= awareness) {
        continue;
      }

      const d = Math.max(0.001, contact.distance);
      const away = contact.normal;
      const near = 1 - d / awareness;
      const overlap = Math.max(0, 1 - d / touch);
      const relativeVelocity = {
        x: this.velocity.x - other.velocity.x,
        y: this.velocity.y - other.velocity.y,
      };
      const closing = clamp(-dot(relativeVelocity, away) / Math.max(1, this.speed * 1.6), 0, 1);
      const push = near * near * 0.42 + overlap * 1.18 + closing * near * 0.28;
      const sideCandidate = Math.sign(dot(away, lateralAxis)) || this.turnBias;

      x += away.x * push;
      y += away.y * push;
      lateral += sideCandidate * push;

      const aheadness = Math.max(0, -dot(away, heading));
      forward -= aheadness * push * 0.18;

      if (push > strongestPush) {
        strongestPush = push;
        side = sideCandidate;
      }

      if (
        this.collisionCooldown <= 0 &&
        this.stuckEscape.stuckSeconds < 0.85 &&
        this.escapeKickTimer <= 0 &&
        (d < touch * 0.5 || (closing > 0.62 && d < touch * 0.82))
      ) {
        this.triggerTailFlick(sideCandidate, 0.28 + overlap * 0.12);
      }
    }

    return { force: { x, y }, lateral, forward, strongestPush, side };
  }

  private triggerStuckEscape(
    bounds: PondBounds,
    motionBounds: PondBounds,
    boundary: PondBoundary | null,
    neighbors: Fish[],
    avoidance: AvoidanceResult,
    edge: Point
  ) {
    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    // Random side for the big power bend – this is the "猛甩尾" direction.
    const randomSide = Math.random() < 0.5 ? -1 : 1;
    const pressure = {
      x: avoidance.force.x + edge.x + lateralAxis.x * randomSide * 0.42,
      y: avoidance.force.y + edge.y + lateralAxis.y * randomSide * 0.42,
    };
    const fallback = this.nudgeMotionInside(this.position, bounds, motionBounds, boundary, 0.65);
    const fallbackVector = normalize({
      x: fallback.x - this.position.x,
      y: fallback.y - this.position.y,
    });
    const escapeVector = length(pressure) > 0.08 ? normalize(pressure) : fallbackVector;
    const escapeSide = Math.sign(dot(escapeVector, lateralAxis)) || randomSide;
    const target = this.clampToMotion(
      {
        x: this.position.x + escapeVector.x * bounds.rx * 0.52,
        y: this.position.y + escapeVector.y * bounds.ry * 0.52,
      },
      motionBounds,
      boundary
    );

    this.escapeVector = escapeVector;
    this.escapeKickSide = escapeSide;
    this.escapeKickDuration = randomRange(0.85, 1.15);
    this.escapeKickTimer = this.escapeKickDuration;
    this.target = target;
    this.wanderTimer = randomRange(1.2, 2.1);
    this.startle = Math.max(this.startle, 0.88);
    // Bigger burst for the dramatic escape thrust
    this.burst = Math.max(this.burst, 1.72 + Math.random() * 0.4);
    // Power-bend: large tail curvature in a random direction (猛甩尾)
    this.escapePowerBend = randomSide * (0.5 + Math.random() * 0.22);
    this.triggerTailFlick(escapeSide, 0.74);
    // Stronger velocity kick
    this.velocity.x += escapeVector.x * this.speed * 1.25;
    this.velocity.y += escapeVector.y * this.speed * 1.25;

    // Wake propagation – stronger and farther reaching
    for (const other of neighbors) {
      if (other === this) continue;
      const wakeDistance = distance(this.position, other.position);
      const wakeRange = (this.radius + other.radius) * 4.8;
      if (wakeDistance < wakeRange) {
        other.receiveEscapeWake(this.position, escapeVector, 1 - wakeDistance / wakeRange, true);
      }
    }
  }

  private receiveEscapeWake(origin: Point, escapeVector: Point, strength: number, isPowerEscape = false) {
    const away = normalize({
      x: this.position.x - origin.x + escapeVector.x * 18,
      y: this.position.y - origin.y + escapeVector.y * 18,
    });
    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    const side = Math.sign(dot(away, lateralAxis)) || this.turnBias;
    const load = clamp(strength, 0, 1);
    // Power escape triggers much stronger reaction from neighbors
    const intensity = isPowerEscape ? 1.55 : 1;

    this.target = {
      x: this.position.x + away.x * this.radius * (1.8 + load * intensity),
      y: this.position.y + away.y * this.radius * (1.8 + load * intensity),
    };
    this.startle = Math.max(this.startle, (0.22 + load * 0.34) * intensity);
    this.burst = Math.max(this.burst, load * (0.52 + (isPowerEscape ? 0.35 : 0)));
    this.triggerTailFlick(side, (0.18 + load * 0.15) * intensity);
  }

  seekFoodAt(point: Point, foods: FoodPellet[]) {
    const nearest = foods
      .filter((food) => !food.eaten)
      .sort((a, b) => distance(point, a.position) - distance(point, b.position))[0];

    if (nearest && distance(this.position, point) < 360) {
      this.targetFood = nearest;
      this.target = nearest.position;
      this.state = "seekFood";
    }
  }

  destroy() {
    this.view.destroy({ children: true });
    this.shadow.filters = null;
    this.shadowBlur.destroy();
    this.shadow.destroy();
  }

  private applyBodyWave(ampFactor: number, bend: number) {
    const safeBend = clamp(bend, -MAX_TURN_BEND, MAX_TURN_BEND);
    const bendLoad = Math.abs(safeBend) / MAX_TURN_BEND;
    const amp = clamp(ampFactor, 0, MAX_WAVE_AMP) * (1 - bendLoad * 0.22);
    const headIndex = SEGMENTS - 1;
    const halfHeight = this.bodyHeight * 0.5;
    const maxAngleStep = 0.095 + amp * 0.18;
    let previousAngle = 0;

    this.spineX[headIndex] = this.bodyWidth * 0.5;
    this.spineY[headIndex] = 0;

    for (let i = headIndex - 1; i >= 0; i -= 1) {
      const uNext = (i + 1) / (SEGMENTS - 1);
      const tailness = 1 - uNext;
      const headGate = clamp((tailness - 0.04) / 0.34, 0, 1);
      const tailGate = Math.pow(headGate, 1.18) * Math.pow(tailness, 0.72);
      // `- tailPhase` so the crest travels head -> tail (forward swimming);
      // `+` made it travel toward the head and looked like swimming in reverse.
      const wave = Math.sin(tailness * WAVE_COUNT * TWO_PI - this.tailPhase) * amp * tailGate;
      const curve = safeBend * 0.92 * Math.pow(tailness, 1.14);
      const rawAngle = clamp(wave + curve, -0.48, 0.48);
      const angle = clamp(rawAngle, previousAngle - maxAngleStep, previousAngle + maxAngleStep);
      previousAngle = angle;
      this.spineX[i] = this.spineX[i + 1] - Math.cos(angle) * this.segmentLength;
      this.spineY[i] = this.spineY[i + 1] - Math.sin(angle) * this.segmentLength;
    }

    for (let i = 0; i < SEGMENTS; i += 1) {
      const u = i / (SEGMENTS - 1);
      const prev = Math.max(0, i - 1);
      const next = Math.min(SEGMENTS - 1, i + 1);
      const dx = this.spineX[next] - this.spineX[prev];
      const dy = this.spineY[next] - this.spineY[prev];
      const tangentLength = Math.max(0.001, Math.hypot(dx, dy));
      const normalX = -dy / tangentLength;
      const normalY = dx / tangentLength;
      const halfWidth = bodyHalfWidthAt(u, halfHeight);
      const dorsalBand = Math.exp(-Math.pow((u - 0.52) / 0.19, 2));
      const dorsalWave =
        Math.sin(this.tailPhase * 0.68 + this.wobbleSeed * 2.1) * (0.012 + this.pulse * 0.016) +
        this.turnBend * 0.014;

      // The pectoral fins are painted into the koi texture; the body mesh no
      // longer deforms to fake them (that only stretched the art). Only the
      // gentle dorsal sway remains here.
      for (let row = 0; row < ROWS; row += 1) {
        const v = row / (ROWS - 1);
        const side = (v - 0.5) * 2;
        const dorsalInfluence =
          side < -0.2 ? dorsalBand * Math.pow(clamp((-side - 0.2) / 0.8, 0, 1), 1.4) : 0;
        const dorsalLift = dorsalInfluence * halfHeight * dorsalWave;
        const sideOffset = side * halfWidth - dorsalLift;
        const idx = (row * SEGMENTS + i) * 2;
        this.positions[idx] = this.spineX[i] + normalX * sideOffset;
        this.positions[idx + 1] = this.spineY[i] + normalY * sideOffset;
      }
    }

    this.mesh.geometry.getBuffer("aPosition").update();
  }

  private updateShadow(deltaSeconds: number) {
    const flickStrength = this.getFlickStrength();
    const tailSway =
      Math.sin(this.tailPhase + this.wobbleSeed * 0.01) * (0.18 + this.pulse * 0.22 + flickStrength * 0.28) +
      this.turnBend * 0.7;
    const bodyPulse = 1 + this.pulse * 0.05 + flickStrength * 0.04;
    const targetRotation = normalizeShadowAngle(this.headingAngle + this.turnBend * 0.12 + tailSway * 0.032);

    this.shadowRotation = normalizeShadowAngle(
      this.shadowRotation + wrapHalfTurn(targetRotation - this.shadowRotation) * (1 - Math.exp(-(5.8 + flickStrength * 4) * deltaSeconds))
    );
    this.shadow.clear();
    this.shadow
      .ellipse(0, 0, this.shadowBodyX * bodyPulse, this.shadowBodyY * (0.78 + this.pulse * 0.08))
      .fill({ color: 0x17343a, alpha: 0.105 })
      .ellipse(
        this.shadowBodyX * 0.72,
        -tailSway * this.shadowBodyY * 0.12,
        this.shadowBodyX * 0.24,
        this.shadowBodyY * 0.58
      )
      .fill({ color: 0x17343a, alpha: 0.06 })
      .ellipse(
        -this.shadowBodyX * 0.82,
        tailSway * this.shadowBodyY * 1.4,
        this.shadowBodyX * (0.28 + flickStrength * 0.08),
        this.shadowBodyY * 0.34
      )
      .fill({ color: 0x17343a, alpha: 0.07 })
      .ellipse(
        -this.shadowBodyX * 0.35,
        tailSway * this.shadowBodyY * 0.55,
        this.shadowBodyX * 0.34,
        this.shadowBodyY * 0.42
      )
      .fill({ color: 0x17343a, alpha: 0.05 });

    this.shadow.position.set(
      this.position.x + 4 + Math.cos(this.tailPhase + this.wobbleSeed) * 0.9,
      this.position.y + 8 + Math.sin(this.tailPhase * 0.8 + this.wobbleSeed) * 0.7
    );
    this.shadow.rotation = this.shadowRotation;
    this.shadow.scale.set(1.02 + this.pulse * 0.03, 0.86 + Math.sin(this.tailPhase + this.wobbleSeed) * 0.025);
  }

  private pickFoodIfClose(foods: FoodPellet[]) {
    if (this.state === "seekFood" && this.targetFood && !this.targetFood.eaten) {
      return;
    }

    let nearest: FoodPellet | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const food of foods) {
      if (food.eaten) continue;
      const currentDistance = distance(this.position, food.position);
      if (currentDistance < nearestDistance) {
        nearest = food;
        nearestDistance = currentDistance;
      }
    }

    if (nearest && nearestDistance < 220) {
      this.targetFood = nearest;
      this.target = nearest.position;
      this.state = "seekFood";
    }
  }

  private getDesiredVelocity(elapsed: number, bounds: PondBounds, flowField: FlowField, isResting = false): Point {
    const toTarget = {
      x: this.target.x - this.position.x,
      y: this.target.y - this.position.y,
    };
    const targetDistance = Math.max(1, distance(this.position, this.target));
    const arrival = Math.min(1, targetDistance / 120);
    const baseSpeed = this.state === "seekFood"
      ? this.speed * 1.52
      : isResting
        ? this.speed * (0.045 + arrival * 0.065)
        : this.speed * (0.66 + arrival * 0.34);
    const direction = normalize(toTarget);
    const flow = flowField.getVelocity(this.position, bounds, elapsed + this.wobbleSeed * 0.02);
    const eddy = {
      x: Math.cos(elapsed * 1.7 + this.wobbleSeed) * this.speed * (isResting ? 0.035 : 0.12),
      y: Math.sin(elapsed * 1.35 + this.wobbleSeed) * this.speed * (isResting ? 0.03 : 0.1),
    };

    return {
      x: direction.x * baseSpeed + flow.x * (isResting ? 0.05 : 0.11) + eddy.x,
      y: direction.y * baseSpeed + flow.y * (isResting ? 0.045 : 0.09) + eddy.y,
    };
  }

  private updateEating(
    deltaSeconds: number,
    elapsed: number,
    bounds: PondBounds,
    boundary: PondBoundary | null,
    flowField: FlowField,
    shadeAnchors: Point[]
  ) {
    const motionBounds = this.getMotionBounds(bounds);
    this.eatTimer -= deltaSeconds;
    const eatingProgress = clamp(this.eatTimer / Math.max(0.001, this.eatDuration), 0, 1);
    const flow = flowField.getVelocity(this.position, bounds, elapsed);
    const orbitTurn = Math.sin(elapsed * 2.1 + this.wobbleSeed) * 0.16 + this.turnBias * 0.12;
    this.angularVelocity = damp(this.angularVelocity, orbitTurn, 1.8, deltaSeconds);
    this.headingAngle = wrapAngle(this.headingAngle + this.angularVelocity * deltaSeconds);
    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    const glide = this.speed * (0.08 + eatingProgress * 0.18);
    const nibbleDrift = Math.sin(elapsed * 3.4 + this.wobbleSeed) * this.speed * 0.018;
    const driftTarget = {
      x: heading.x * glide + lateralAxis.x * nibbleDrift + flow.x * 0.18,
      y: heading.y * glide + lateralAxis.y * nibbleDrift + flow.y * 0.15,
    };
    this.velocity.x = damp(this.velocity.x, driftTarget.x, 1.05, deltaSeconds) * 0.992;
    this.velocity.y = damp(this.velocity.y, driftTarget.y, 1.05, deltaSeconds) * 0.992;
    this.position.x += this.velocity.x * deltaSeconds;
    this.position.y += this.velocity.y * deltaSeconds;
    const clamped = this.clampToMotion(this.position, motionBounds, boundary);
    this.position.x = lerp(this.position.x, clamped.x, 0.18);
    this.position.y = lerp(this.position.y, clamped.y, 0.18);

    const idleTurn = Math.sin(elapsed * 1.9 + this.wobbleSeed) * 0.09;
    this.turnBend = damp(this.turnBend, idleTurn, 2.6, deltaSeconds);
    this.pulse = damp(this.pulse, 0.3, 2.8, deltaSeconds);
    this.tailPhase += deltaSeconds * (5.2 + length(this.velocity) * 0.04);
    this.view.rotation = this.headingAngle;
    this.view.position.set(this.position.x, this.position.y);
    this.updateFins(deltaSeconds, length(this.velocity), true);
    this.applyBodyWave(0.08 + this.pulse * 0.05, this.turnBend * 0.45);
    this.updateShadow(deltaSeconds);

    if (this.eatTimer <= 0) {
      this.state = "wander";
      this.targetFood = null;
      this.target = this.randomMotionPoint(bounds, boundary, shadeAnchors);
    }
  }

  private updateHeading(deltaSeconds: number, desired: Point, avoidance: AvoidanceResult) {
    const desiredAngle = Math.atan2(desired.y, desired.x);
    let turnError = wrapAngle(desiredAngle - this.headingAngle);
    const wantsReverse = Math.abs(turnError) > 2.15;

    if (wantsReverse && this.uTurnTimer <= 0) {
      this.uTurnSide = Math.sign(turnError) || this.turnBias;
      this.turnBias = this.uTurnSide;
      this.uTurnTimer = randomRange(0.62, 1.08);
      this.triggerTailFlick(this.uTurnSide, 0.48);
    }

    const swimSpeed = Math.max(this.speed * 0.2, length(this.velocity));
    const speedNorm = clamp(swimSpeed / Math.max(1, this.speed * 1.25), 0, 1.25);
    const flickStrength = this.getFlickStrength();
    const maxTurnRate =
      1.05 + speedNorm * 1.2 + this.startle * 1.1 + flickStrength * 1.65 + (this.state === "seekFood" ? 0.28 : 0);
    const maxTurnAcceleration = (3.4 + speedNorm * 2.4 + flickStrength * 6.2 + this.startle * 2.2) / this.mass;
    let targetTurnRate = clamp(turnError * 1.8, -maxTurnRate, maxTurnRate);

    if (this.uTurnTimer > 0) {
      targetTurnRate = this.uTurnSide * maxTurnRate * 1.1;
      turnError = wrapAngle(desiredAngle - this.headingAngle);
      if (Math.abs(turnError) < 0.55) {
        this.uTurnTimer = 0;
      }
    }

    if (avoidance.strongestPush > 0.35) {
      targetTurnRate += avoidance.side * maxTurnRate * clamp(avoidance.strongestPush, 0, 0.75);
    }

    if (flickStrength > 0) {
      targetTurnRate += this.flickSide * maxTurnRate * 0.55 * flickStrength;
    }

    this.angularVelocity = approach(
      this.angularVelocity,
      clamp(targetTurnRate, -maxTurnRate * 1.35, maxTurnRate * 1.35),
      maxTurnAcceleration * deltaSeconds
    );
    this.angularVelocity *= 0.992;
    this.headingAngle = wrapAngle(this.headingAngle + this.angularVelocity * deltaSeconds);
  }

  private triggerTailFlick(side: number, duration: number) {
    if (this.flickCooldown > 0 && duration <= this.flickTimer + 0.04) {
      return;
    }

    const flickSide = side === 0 ? this.turnBias : Math.sign(side);
    this.flickSide = flickSide;
    this.turnBias = flickSide;
    this.flickDuration = Math.max(this.flickDuration, duration);
    this.flickTimer = Math.max(this.flickTimer, duration);
    this.flickCooldown = 0.14;
    this.startle = Math.max(this.startle, duration * 0.78);
    this.burst = Math.max(this.burst, duration * 1.25);

    if (duration >= 0.42) {
      this.nextTailWakePhase = Math.min(this.nextTailWakePhase, this.tailPhase + Math.PI * 0.4);
    }
  }

  private emitTailWakeIfNeeded(
    swimSpeed: number,
    isResting: boolean,
    flickStrength: number,
    escapeStrength: number
  ) {
    if (this.tailPhase < this.nextTailWakePhase) {
      return;
    }

    while (this.nextTailWakePhase <= this.tailPhase) {
      this.nextTailWakePhase += TWO_PI;
    }

    const speedNorm = clamp(swimSpeed / Math.max(1, this.speed * 1.2), 0, 1.4);
    if (!this.onTailWake || speedNorm < 0.16) {
      return;
    }

    const axis = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateral = { x: -axis.y, y: axis.x };
    const tailSway = Math.sin(this.tailPhase) * this.tailCollisionRadius * 0.58;
    const tailWake = {
      x: this.position.x + axis.x * this.tailCollisionOffset + lateral.x * tailSway,
      y: this.position.y + axis.y * this.tailCollisionOffset + lateral.y * tailSway,
    };
    const activityGain = isResting ? 0.62 : 1;
    const strength = clamp(
      (0.12 + speedNorm * 0.48 + flickStrength * 0.22 + escapeStrength * 0.32) *
        activityGain,
      0.18,
      1
    );
    this.onTailWake(tailWake, axis, strength);
  }

  private getFlickStrength() {
    if (this.flickTimer <= 0) {
      return 0;
    }

    const progress = clamp(this.flickTimer / Math.max(0.001, this.flickDuration), 0, 1);
    return Math.sin(progress * Math.PI);
  }

  private getEscapeStrength() {
    if (this.escapeKickTimer <= 0) {
      return 0;
    }

    const progress = clamp(this.escapeKickTimer / Math.max(0.001, this.escapeKickDuration), 0, 1);
    return Math.sin(progress * Math.PI);
  }
}

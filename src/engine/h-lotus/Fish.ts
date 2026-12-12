import { BlurFilter, Container, Graphics, MeshSimple, type Texture } from "pixi.js";

import type { FoodPellet } from "./FoodPellet";
import type { Point, PondBounds } from "../accepted-h/fishBehavior";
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
} from "../accepted-h/fishBehavior";
import { getFishContainmentPadding } from "../accepted-h/fishGeometry";
import { updateStuckEscapeState, type StuckEscapeState } from "../accepted-h/fishStuckEscape";
import type { FlowField } from "../accepted-h/FlowField";
import type { PondBoundary } from "../accepted-h/PondBoundary";
import { sweptGrainContact } from "./foodPhysics";
import { drawFoodTowardMouth, feedingSpeed, integrateSwimVelocity, swimDrive } from "./fishMotion";

export type FishState = "wander" | "seekFood" | "eating";

const SEGMENTS = 34;
const ROWS = 13;
const TWO_PI = Math.PI * 2;
const WAVE_COUNT = 1.12;
const MAX_WAVE_AMP = 0.26;
const MAX_TURN_BEND = 0.26;

type PectoralFin = {
  view: Graphics;
  side: -1 | 1;
  baseRotation: number;
};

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
  onTailWake?: (point: Point, strength: number) => void;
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
  private readonly pectoralFins: PectoralFin[];
  private readonly dorsalFin: Graphics;
  private readonly positions: Float32Array;
  private readonly bodyWidth: number;
  private readonly bodyHeight: number;
  private readonly segmentLength: number;
  private readonly spineX = new Float32Array(SEGMENTS);
  private readonly spineY = new Float32Array(SEGMENTS);
  private radius = 0;
  private bodyCollisionRadius = 0;
  private headCollisionRadius = 0;
  private tailCollisionRadius = 0;
  private headCollisionOffset = 0;
  private tailCollisionOffset = 0;
  private containmentPadding = 0;
  private readonly shadeSeeker: boolean;
  private readonly preferredAngle: number;
  private readonly preferredRadius: number;
  private readonly socialDistance: number;
  private readonly onTailWake?: (point: Point, strength: number) => void;
  private readonly shadowBlur = new BlurFilter({ strength: 4.5, quality: 3 });
  private shadowBodyX = 0;
  private shadowBodyY = 0;

  private startle = 0;
  private turnBend = 0;
  private eatTimer = 0;
  private eatDuration = 1;
  private peck = 0;
  private propulsion = 0.5;
  private resting = false;
  private restAnchor: Point | null = null;
  private biteResolved = false;
  private readonly mouthView = new Graphics();
  private targetFood: FoodPellet | null = null;
  private pursuitSeconds = 0;
  private foodClock = 0;
  private readonly ignoredFood = new WeakMap<FoodPellet, number>();
  private wakeTimer = 0;
  private wanderTimer = 0;
  private readonly wobbleSeed = Math.random() * 1000;
  private readonly drag: number;
  private readonly mass: number;
  private tailPhase = Math.random() * TWO_PI;
  private pectoralPhase = Math.random() * TWO_PI;
  private pectoralOpenLeft = 0.34;
  private pectoralOpenRight = 0.34;
  private pectoralSweepLeft = 0;
  private pectoralSweepRight = 0;
  private pectoralFeatherLeft = 0;
  private pectoralFeatherRight = 0;
  private pectoralTuck = 0;
  private pulse = 0;
  private headingAngle = 0;
  private shadowRotation = 0;
  private angularVelocity = 0;
  private lateralVelocity = 0;
  private restTimer = Math.random() < 0.22 ? randomRange(0.6, 1.5) : 0;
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
    this.setLength(w * scale);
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
    this.positions = this.mesh.geometry.getBuffer("aPosition").data as Float32Array;


    this.pectoralFins = [
      { view: new Graphics(), side: -1, baseRotation: -0.42 },
      { view: new Graphics(), side: 1, baseRotation: 0.42 },
    ];
    this.dorsalFin = new Graphics();
    this.view.addChild(this.mesh);
    this.mouthView.ellipse(0, 0, w * 0.017, h * 0.045).fill({ color: 0x674b39, alpha: 0.8 });
    this.mouthView.visible = false;
    this.view.addChild(this.mouthView);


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

  private setLength(length: number) {
    const scale = length / this.bodyWidth;
    this.view.scale.set(scale);
    this.radius = length * 0.42;
    this.bodyCollisionRadius = length * 0.24;
    this.headCollisionRadius = length * 0.15;
    this.tailCollisionRadius = length * 0.11;
    this.headCollisionOffset = length * 0.28;
    this.tailCollisionOffset = -length * 0.36;
    this.containmentPadding = getFishContainmentPadding(this.radius);
    this.shadowBodyX = length * 0.34;
    this.shadowBodyY = this.bodyHeight * scale * 0.22;
  }

  reflow(previous: PondBounds, current: PondBounds, length: number) {
    this.setLength(length);
    const project = (point: Point) => ({
      x: current.cx + (point.x - previous.cx) * current.rx / Math.max(1, previous.rx),
      y: current.cy + (point.y - previous.cy) * current.ry / Math.max(1, previous.ry),
    });
    Object.assign(this.position, project(this.position));
    // The engine projects shared food targets separately.
    if (!this.targetFood) this.target = project(this.target);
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
    const previousMouth = this.getMouthPosition();
    this.foodClock += deltaSeconds;
    if (this.targetFood && this.state === "seekFood") {
      this.pursuitSeconds += deltaSeconds;
      if (!this.canReachFood(this.targetFood, bounds, boundary) || this.pursuitSeconds > 7) {
        this.ignoredFood.set(this.targetFood, this.foodClock + 5);
        this.targetFood.release(this);
        this.targetFood = null;
        this.state = "wander";
        this.wanderTimer = 0;
      } else this.targetFood.claim(this);
    }
    this.collisionCooldown = Math.max(0, this.collisionCooldown - deltaSeconds);
    this.collisionRetargetCooldown = Math.max(0, this.collisionRetargetCooldown - deltaSeconds);

    if (this.state !== "eating") {
      this.pickFoodIfClose(foods, bounds, boundary);
    }

    if (this.state === "eating") {
      this.updateEating(deltaSeconds, elapsed, bounds, boundary, flowField, shadeAnchors, neighbors);
      return;
    }
    this.peck = 0;
    this.mouthView.visible = false;

    const motionBounds = this.getMotionBounds(bounds);
    let isResting = false;

    if (this.state === "seekFood" && this.targetFood?.available) {
      this.restTimer = 0;
      this.target = this.targetFood.position;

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

    if (isResting && !this.resting) this.restAnchor = { x: this.position.x + this.velocity.x / 1.8, y: this.position.y + this.velocity.y / 1.8 };
    this.resting = isResting;
    if (!isResting) this.restAnchor = null;
    this.propulsion = damp(this.propulsion, swimDrive(elapsed, this.wobbleSeed, isResting, this.state === "seekFood"), 5, deltaSeconds);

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
    desired.x += flow.x * (this.state === "seekFood" || isResting ? 0.015 : 0.18);
    desired.y += flow.y * (this.state === "seekFood" || isResting ? 0.015 : 0.14);

    if (isResting && edgePressure < 0.15 && crowdPressure < 0.15) {
      this.angularVelocity = damp(this.angularVelocity, 0, 5, deltaSeconds);
      this.headingAngle = wrapAngle(this.headingAngle + this.angularVelocity * deltaSeconds);
    } else this.updateHeading(deltaSeconds, desired, avoidance);

    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    const maxSpeed =
      (this.state === "seekFood" ? this.speed * 1.72 : this.speed * (isResting ? 0.48 : 1.16)) *
      (1 + escapeStrength * 0.42);
    const feeding = this.state === "seekFood";
    const minCruiseSpeed = isResting || feeding ? 0 : this.speed * 0.12;
    const desiredSpeed = clamp(length(desired), minCruiseSpeed, maxSpeed);
    const flickStrength = this.getFlickStrength();
    this.burst = Math.max(0, this.burst - deltaSeconds * 1.45);
    const turnLoad = Math.min(1, Math.abs(this.angularVelocity) / 2.8);
    const targetForward =
      desiredSpeed *
        (1 - Math.min(0.34, turnLoad * 0.2 + flickStrength * 0.14)) *
        (isResting ? 0.55 : feeding ? 1 : 0.72 + this.propulsion * 0.34) +
      avoidance.forward * this.speed +
      this.burst * this.speed * 0.28 +
      escapeStrength * this.speed * 0.72;
    const forward = clamp(targetForward, minCruiseSpeed, maxSpeed);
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
    this.lateralVelocity *= Math.pow(this.drag, deltaSeconds * 60);
    const velocityTarget = {
      x: heading.x * forward + lateralAxis.x * this.lateralVelocity * 0.36 + flow.x * 0.05,
      y: heading.y * forward + lateralAxis.y * this.lateralVelocity * 0.36 + flow.y * 0.05,
    };
    if (isResting && this.restAnchor && edgePressure < 0.15 && crowdPressure < 0.15) {
      velocityTarget.x = clamp((this.restAnchor.x - this.position.x) * 0.22, -this.speed * 0.04, this.speed * 0.04) + flow.x * 0.015;
      velocityTarget.y = clamp((this.restAnchor.y - this.position.y) * 0.22, -this.speed * 0.04, this.speed * 0.04) + flow.y * 0.015;
    }
    const mouthDistance = this.targetFood ? distance(this.getMouthPosition(), this.targetFood.position) : Infinity;
    const arriving = feeding && mouthDistance < this.bodyWidth * this.view.scale.x * 0.9;
    const response = (arriving ? 6 : feeding ? 3.4 : isResting ? 1.8 : 2.6) / this.mass;
    const acceleration = this.speed * (arriving ? 4.5 : 2.8 + escapeStrength * 2) / this.mass;
    Object.assign(this.velocity, integrateSwimVelocity(this.velocity, velocityTarget, response, acceleration, deltaSeconds));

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
        this.escapePowerBend *= Math.pow(0.92, deltaSeconds * 60);
      } else {
        this.escapePowerBend *= Math.pow(0.7, deltaSeconds * 60);
        if (Math.abs(this.escapePowerBend) < 0.02) this.escapePowerBend = 0;
      }
    } else {
      // Fully reset when not in escape
      this.escapePowerBend = 0;
    }

    const swimSpeed = length(this.velocity);
    this.pulse = damp(this.pulse, Math.min(1, swimSpeed / (this.speed * 1.35)), 4.6, deltaSeconds);
    const previousTailPhase = this.tailPhase;
    this.tailPhase +=
      deltaSeconds *
      ((isResting ? 1.6 : 3.5 + this.propulsion * 4.2) +
        swimSpeed * 0.07 +
        this.startle * 8 +
        flickStrength * 16 +
        turnLoad * 3.5 +
        escapeStrength * 28);

    const turnSignal = clamp(
      this.angularVelocity / 4.1 + this.flickSide * flickStrength * 0.1 + this.escapeKickSide * escapeStrength * 0.18,
      -0.58,
      0.58
    );
    this.turnBend = damp(this.turnBend, turnSignal, 7 + flickStrength * 8, deltaSeconds);

    this.view.rotation = this.headingAngle;
    this.view.position.set(this.position.x, this.position.y);
    this.updatePectoralFins(deltaSeconds, swimSpeed, isResting);
    this.applyBodyWave(
      (0.08 + this.propulsion * 0.13 + this.pulse * 0.08 + this.startle * 0.06 + flickStrength * 0.12 + escapeStrength * 0.2) *
        (isResting ? 0.55 : 1),
      this.turnBend + this.escapeKickSide * escapeStrength * 0.2 + this.escapePowerBend
    );
    this.updateShadow(deltaSeconds);
    this.wakeTimer += deltaSeconds;
    const tailStroke = Math.floor(this.tailPhase / Math.PI) !== Math.floor(previousTailPhase / Math.PI);
    if (tailStroke && swimSpeed > this.speed * 0.22 && this.wakeTimer >= 0.22) {
      this.wakeTimer = 0;
      const tailOffset = this.tailCollisionOffset;
      const sway = Math.sin(this.tailPhase) * this.bodyCollisionRadius * 0.35;
      this.onTailWake?.({
        x: this.position.x + Math.cos(this.headingAngle) * tailOffset - Math.sin(this.headingAngle) * sway,
        y: this.position.y + Math.sin(this.headingAngle) * tailOffset + Math.cos(this.headingAngle) * sway,
      }, clamp(swimSpeed / this.speed, 0.2, 1.5) * (0.38 + this.propulsion * 0.12));
    }
    const foodOffset = this.targetFood ? { x: this.targetFood.position.x - this.getMouthPosition().x, y: this.targetFood.position.y - this.getMouthPosition().y } : null;
    const feedingReach = this.getMouthRadius() + (this.targetFood?.collisionRadius ?? 0) + this.bodyWidth * this.view.scale.x * 0.14;
    const readyToSip = foodOffset && length(foodOffset) < feedingReach && dot(foodOffset, heading) >= -this.getMouthRadius();
    if (this.state === "seekFood" && this.targetFood?.available && (readyToSip || sweptGrainContact(this.targetFood.previousPosition, this.targetFood.position, previousMouth, this.getMouthPosition(), this.getMouthRadius() + this.targetFood.collisionRadius))) {
      this.state = "eating";
      this.eatTimer = randomRange(0.65, 0.8);
      this.eatDuration = this.eatTimer;
      this.biteResolved = false;
      this.uTurnTimer = 0;
      this.flickTimer = 0;
      this.burst = 0;
    }
  }

  getMouthPosition() {
    const offset = this.bodyWidth * this.view.scale.x * 0.45 + this.peck * this.bodyWidth * this.view.scale.x * 0.035;
    return { x: this.position.x + Math.cos(this.view.rotation) * offset, y: this.position.y + Math.sin(this.view.rotation) * offset };
  }

  getMouthRadius() {
    return Math.max(1.8, this.bodyHeight * this.view.scale.y * 0.09);
  }

  get peckAmount() { return this.peck; }

  get motionState() {
    return this.state === "eating" ? "feeding" : this.state === "seekFood" ? "approaching" : this.resting ? "hovering" : this.propulsion < 0.3 ? "gliding" : "cruising";
  }

  isDrawingFood(food: FoodPellet) {
    return this.state === "eating" && this.targetFood === food && !this.biteResolved && this.eatDuration - this.eatTimer < 0.5;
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
      const restShare = randomRange(0.18, 0.28);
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

  seekFoodAt(point: Point, foods: FoodPellet[], bounds: PondBounds, boundary: PondBoundary | null) {
    if (this.state === "eating" || (this.state === "seekFood" && this.targetFood && this.canReachFood(this.targetFood, bounds, boundary))) return;
    const nearest = foods
      .filter((food) => this.canReachFood(food, bounds, boundary))
      .sort((a, b) => distance(this.position, a.position) - distance(this.position, b.position))[0];

    if (nearest && distance(this.position, point) < 360) {
      this.targetFood?.release(this);
      nearest.claim(this);
      this.pursuitSeconds = 0;
      this.targetFood = nearest;
      this.target = nearest.position;
      this.state = "seekFood";
    }
  }

  destroy() {
    this.view.destroy({ children: true });
    for (const fin of this.pectoralFins) {
      fin.view.destroy();
    }
    this.dorsalFin.destroy();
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
      const headGate = clamp((tailness - 0.07) / 0.36, 0, 1);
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
      const tangentX = dx / tangentLength;
      const tangentY = dy / tangentLength;
      const normalX = -dy / tangentLength;
      const normalY = dx / tangentLength;
      const halfWidth = bodyHalfWidthAt(u, halfHeight);
      const pectoralBand = Math.exp(-Math.pow((u - 0.68) / 0.115, 2));
      const dorsalBand = Math.exp(-Math.pow((u - 0.52) / 0.19, 2));
      const dorsalWave =
        Math.sin(this.tailPhase * 0.68 + this.wobbleSeed * 2.1) * (0.012 + this.pulse * 0.016) +
        this.turnBend * 0.014;

      for (let row = 0; row < ROWS; row += 1) {
        const v = row / (ROWS - 1);
        const side = (v - 0.5) * 2;
        const sideSign = side < 0 ? -1 : 1;
        const edgeBand = Math.pow(clamp((Math.abs(side) - 0.22) / 0.78, 0, 1), 1.35);
        const pectoralInfluence = pectoralBand * edgeBand * (1 - this.pectoralTuck * 0.48);
        const dorsalInfluence =
          side < -0.2 ? dorsalBand * Math.pow(clamp((-side - 0.2) / 0.8, 0, 1), 1.4) : 0;
        const pectoralOpen = sideSign < 0 ? this.pectoralOpenLeft : this.pectoralOpenRight;
        const pectoralSweep = sideSign < 0 ? this.pectoralSweepLeft : this.pectoralSweepRight;
        const pectoralFeather = sideSign < 0 ? this.pectoralFeatherLeft : this.pectoralFeatherRight;
        const fanOut =
          pectoralInfluence * halfHeight * (0.026 + pectoralOpen * 0.38 + Math.abs(pectoralSweep) * 0.18);
        const foreAft = pectoralInfluence * this.bodyWidth * (pectoralSweep * 0.052 + pectoralFeather * 0.032);
        const dorsalLift = dorsalInfluence * halfHeight * dorsalWave;
        const sideOffset = side * halfWidth + sideSign * fanOut - dorsalLift;
        const idx = (row * SEGMENTS + i) * 2;
        const headPeck = this.peck * Math.pow(u, 8);
        this.positions[idx] = this.spineX[i] + normalX * sideOffset + tangentX * foreAft + headPeck * this.bodyWidth * 0.035;
        this.positions[idx + 1] = this.spineY[i] + normalY * sideOffset * (1 + headPeck * 0.09) + tangentY * foreAft;
      }
    }

    this.mesh.geometry.getBuffer("aPosition").update();
  }

  private updatePectoralFins(deltaSeconds: number, swimSpeed: number, isResting = false) {
    const flickStrength = this.getFlickStrength();
    const escapeStrength = this.getEscapeStrength();
    const speedNorm = clamp(swimSpeed / Math.max(1, this.speed * 1.18), 0, 1.45);
    const stationKeeping = clamp(1 - speedNorm / 0.7, 0, 1);
    const accelerationTuck = clamp(
      (speedNorm - 0.82) / 0.32 + this.burst * 0.5 + flickStrength * 0.38 + escapeStrength * 0.74,
      0,
      1
    );
    const turnSignal = clamp(this.angularVelocity / 2.35, -1, 1);
    const turnLoad = Math.abs(turnSignal);
    const hoverScull = clamp(stationKeeping + (isResting ? 0.52 : 0), 0, 1.38);
    const scullDrive = clamp(hoverScull * (1 - accelerationTuck * 0.62) + turnLoad * 0.12, 0, 1.35);
    this.pectoralPhase +=
      deltaSeconds *
      (2.2 + hoverScull * 5.4 + (isResting ? 1.2 : 0) + turnLoad * 1.8 - accelerationTuck * 1.05);
    const phase = this.pectoralPhase + this.wobbleSeed * 0.017;

    // --- Dorsal (back) fin ---
    // Natural behavior:
    // - Cruising: gentle rhythmic undulation following body wave
    // - Turning: leans into turn slightly (asymmetric flex)
    // - Burst/escape: presses slightly lower, but stays mostly upright.
    const dorsalUndulation = Math.sin(this.tailPhase * 0.65 + this.wobbleSeed * 2.3) * (0.045 + stationKeeping * 0.025);
    const dorsalTuck = accelerationTuck * 0.22 + escapeStrength * 0.28;
    const dorsalTurnLean = turnSignal * 0.07;
    this.dorsalFin.scale.set(
      damp(this.dorsalFin.scale.x, 1 - dorsalTuck * 0.18, 8, deltaSeconds),
      damp(this.dorsalFin.scale.y, 1.04 + dorsalUndulation - dorsalTuck * 0.1 + Math.abs(dorsalTurnLean) * 0.08, 8, deltaSeconds)
    );
    this.dorsalFin.rotation = damp(this.dorsalFin.rotation, dorsalTurnLean + dorsalUndulation * 0.4, 6, deltaSeconds);
    this.dorsalFin.alpha = damp(this.dorsalFin.alpha, 0.62 + stationKeeping * 0.12 - dorsalTuck * 0.12, 7, deltaSeconds);

    this.pectoralTuck = damp(this.pectoralTuck, accelerationTuck, 9 + escapeStrength * 8, deltaSeconds);

    // --- Pectoral (side) fins ---
    for (const fin of this.pectoralFins) {
      const brakeSpread = Math.max(0, fin.side * turnSignal);
      const beat = Math.sin(phase + (fin.side > 0 ? Math.PI * 0.72 : 0));
      const recovery = Math.sin(phase * 2.1 + fin.side * 1.35);
      const powerStroke = Math.max(0, beat);
      const feather =
        recovery * (0.028 + stationKeeping * 0.12 + (isResting ? 0.065 : 0)) * (1 - this.pectoralTuck * 0.82);
      const open = clamp(
        0.1 +
          stationKeeping * 0.58 +
          (isResting ? 0.24 : 0) +
          powerStroke * (0.12 + scullDrive * 0.48) +
          brakeSpread * 0.72 +
          turnLoad * 0.04 -
          this.pectoralTuck * 0.72 -
          escapeStrength * 0.14,
        0.055,
        1.55
      );
      const sweep =
        (beat * (0.18 + scullDrive * 1.05) + brakeSpread * (0.32 + turnLoad * 0.14)) *
        (1 - this.pectoralTuck * 0.76);
      const targetRotation =
        fin.baseRotation +
        fin.side * (open * 0.52 + sweep * 0.36 + feather) -
        turnSignal * 0.08 +
        this.escapeKickSide * escapeStrength * 0.035;
      const targetScaleX = 0.52 + open * 0.28 - this.pectoralTuck * 0.16;
      const targetScaleY = 0.24 + open * 1.18 + Math.abs(sweep) * 0.34 + brakeSpread * 0.2;
      const targetX = this.bodyWidth * (0.155 - Math.max(0, sweep) * 0.03 + Math.min(0, sweep) * 0.014);

      fin.view.rotation = damp(fin.view.rotation, targetRotation, 9 + flickStrength * 6 + escapeStrength * 8, deltaSeconds);
      fin.view.alpha = damp(fin.view.alpha, 0.34 + open * 0.46 + stationKeeping * 0.14 - this.pectoralTuck * 0.18, 8, deltaSeconds);
      fin.view.position.x = damp(fin.view.position.x, targetX, 8, deltaSeconds);
      fin.view.scale.set(
        damp(fin.view.scale.x, targetScaleX, 7.5, deltaSeconds),
        damp(fin.view.scale.y, targetScaleY, 7.5, deltaSeconds)
      );
      fin.view.skew.set(0, fin.side * (feather * 0.85 + brakeSpread * 0.1));

      if (fin.side < 0) {
        this.pectoralOpenLeft = damp(this.pectoralOpenLeft, open, 10, deltaSeconds);
        this.pectoralSweepLeft = damp(this.pectoralSweepLeft, sweep, 12, deltaSeconds);
        this.pectoralFeatherLeft = damp(this.pectoralFeatherLeft, feather, 12, deltaSeconds);
      } else {
        this.pectoralOpenRight = damp(this.pectoralOpenRight, open, 10, deltaSeconds);
        this.pectoralSweepRight = damp(this.pectoralSweepRight, sweep, 12, deltaSeconds);
        this.pectoralFeatherRight = damp(this.pectoralFeatherRight, feather, 12, deltaSeconds);
      }
    }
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
      .fill({ color: 0x17343a, alpha: 0.19 })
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

  private canReachFood(food: FoodPellet, bounds: PondBounds, boundary: PondBoundary | null) {
    if (!food.availableFor(this) || (this.ignoredFood.get(food) ?? 0) > this.foodClock) return false;
    const approach = boundary ? boundary.clamp(food.position, this.containmentPadding) : clampToEllipse(food.position, bounds, this.containmentPadding);
    const reach = this.bodyWidth * this.view.scale.x * 0.45 + this.getMouthRadius() + food.collisionRadius;
    return distance(approach, food.position) < reach * 0.85;
  }

  private pickFoodIfClose(foods: FoodPellet[], bounds: PondBounds, boundary: PondBoundary | null) {
    if (this.state === "seekFood" && this.targetFood?.available) {
      return;
    }

    let nearest: FoodPellet | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const food of foods) {
      if (!this.canReachFood(food, bounds, boundary)) continue;
      const currentDistance = distance(this.position, food.position);
      if (currentDistance < nearestDistance) {
        nearest = food;
        nearestDistance = currentDistance;
      }
    }

    if (nearest && nearestDistance < 220) {
      this.targetFood?.release(this);
      nearest.claim(this);
      this.pursuitSeconds = 0;
      this.targetFood = nearest;
      this.target = nearest.position;
      this.state = "seekFood";
    }
  }

  private getDesiredVelocity(elapsed: number, bounds: PondBounds, flowField: FlowField, isResting = false): Point {
    if (this.state === "seekFood" && this.targetFood) {
      const lead = Math.min(0.35, distance(this.position, this.targetFood.position) / Math.max(1, this.speed) * 0.15);
      const offset = { x: this.targetFood.position.x + this.targetFood.surfaceVelocity.x * lead - this.position.x, y: this.targetFood.position.y + this.targetFood.surfaceVelocity.y * lead - this.position.y };
      const direction = normalize(offset);
      const gap = length(offset) - this.bodyWidth * this.view.scale.x * 0.45 - this.targetFood.collisionRadius;
      const error = wrapAngle(Math.atan2(offset.y, offset.x) - this.headingAngle);
      const speed = feedingSpeed(gap, error, this.bodyWidth * this.view.scale.x, this.speed);
      return { x: direction.x * speed, y: direction.y * speed };
    }
    if (isResting && this.restAnchor) {
      const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
      const correction = { x: this.restAnchor.x - this.position.x, y: this.restAnchor.y - this.position.y };
      return { x: heading.x * this.speed * 0.015 + correction.x * 0.18, y: heading.y * this.speed * 0.015 + correction.y * 0.18 };
    }
    const toTarget = {
      x: this.target.x - this.position.x,
      y: this.target.y - this.position.y,
    };
    const targetDistance = Math.max(1, distance(this.position, this.target));
    const arrival = Math.min(1, targetDistance / 120);
    const baseSpeed = isResting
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
    shadeAnchors: Point[],
    neighbors: Fish[]
  ) {
    const motionBounds = this.getMotionBounds(bounds);
    const previousMouth = this.getMouthPosition();
    this.eatTimer -= deltaSeconds;
    const biteAge = this.eatDuration - this.eatTimer;
    this.peck = Math.sin(Math.PI * clamp(biteAge / 0.42, 0, 1));
    this.mouthView.visible = this.peck > 0.05;
    this.mouthView.position.set(this.bodyWidth * (0.45 + this.peck * 0.035), 0);
    this.mouthView.scale.set(0.65 + this.peck * 0.35, 0.25 + this.peck * 0.75);
    const eatingProgress = clamp(this.eatTimer / Math.max(0.001, this.eatDuration), 0, 1);
    const flow = flowField.getVelocity(this.position, bounds, elapsed);
    const foodDirection = this.targetFood && !this.biteResolved ? Math.atan2(this.targetFood.position.y - this.position.y, this.targetFood.position.x - this.position.x) : this.headingAngle;
    const alignTurn = clamp(wrapAngle(foodDirection - this.headingAngle) * 5, -1.2, 1.2);
    this.angularVelocity = damp(this.angularVelocity, alignTurn, 10, deltaSeconds);
    this.headingAngle = wrapAngle(this.headingAngle + this.angularVelocity * deltaSeconds);
    const heading = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
    const lateralAxis = { x: -heading.y, y: heading.x };
    const glide = this.speed * (0.015 + (1 - eatingProgress) * 0.05);
    const nibbleDrift = Math.sin(elapsed * 3.4 + this.wobbleSeed) * this.speed * 0.018;
    const driftTarget = {
      x: heading.x * glide + lateralAxis.x * nibbleDrift + flow.x * 0.04,
      y: heading.y * glide + lateralAxis.y * nibbleDrift + flow.y * 0.04,
    };
    this.velocity.x = damp(this.velocity.x, driftTarget.x, 8, deltaSeconds) * Math.pow(0.992, deltaSeconds * 60);
    this.velocity.y = damp(this.velocity.y, driftTarget.y, 8, deltaSeconds) * Math.pow(0.992, deltaSeconds * 60);
    this.position.x += this.velocity.x * deltaSeconds;
    this.position.y += this.velocity.y * deltaSeconds;
    if (!this.biteResolved && this.targetFood?.available && biteAge < 0.5) {
      this.targetFood.claim(this);
      const mouth = this.getMouthPosition();
      const offset = { x: this.targetFood.position.x - mouth.x, y: this.targetFood.position.y - mouth.y };
      const reach = this.bodyWidth * this.view.scale.x * 0.22 + this.getMouthRadius() + this.targetFood.collisionRadius;
      drawFoodTowardMouth(this.targetFood, mouth, heading, reach, this.peck, deltaSeconds);
      const advance = clamp(dot(offset, heading) - this.getMouthRadius() - this.targetFood.collisionRadius, 0, this.speed * 0.25) * deltaSeconds;
      this.position.x += heading.x * advance;
      this.position.y += heading.y * advance;
    }
    const clamped = this.clampToMotion(this.position, motionBounds, boundary);
    this.position.x = lerp(this.position.x, clamped.x, 0.18);
    this.position.y = lerp(this.position.y, clamped.y, 0.18);
    this.separate(neighbors, bounds, boundary, shadeAnchors);

    const idleTurn = Math.sin(elapsed * 1.9 + this.wobbleSeed) * 0.09;
    this.turnBend = damp(this.turnBend, idleTurn, 2.6, deltaSeconds);
    this.pulse = damp(this.pulse, 0.3, 2.8, deltaSeconds);
    this.tailPhase += deltaSeconds * (1.8 + length(this.velocity) * 0.04);
    this.view.rotation = this.headingAngle;
    this.view.position.set(this.position.x, this.position.y);
    this.updatePectoralFins(deltaSeconds, length(this.velocity), true);
    this.applyBodyWave(0.025 + this.pulse * 0.025, this.turnBend * 0.45);
    this.updateShadow(deltaSeconds);

    if (!this.biteResolved && biteAge >= 0.12 && biteAge < 0.5 && this.targetFood?.tryConsume(previousMouth, this.getMouthPosition(), this.getMouthRadius())) {
      this.biteResolved = true;
      this.onTailWake?.(this.getMouthPosition(), 0.55);
    }

    if (this.eatTimer <= 0) {
      this.targetFood?.release(this);
      this.peck = 0;
      this.mouthView.visible = false;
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
    this.angularVelocity *= Math.pow(0.992, deltaSeconds * 60);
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

    if (duration >= 0.42 && this.wakeTimer >= 0.32) {
      this.wakeTimer = 0;
      const axis = { x: Math.cos(this.headingAngle), y: Math.sin(this.headingAngle) };
      const tailWake = {
        x: this.position.x + axis.x * this.tailCollisionOffset,
        y: this.position.y + axis.y * this.tailCollisionOffset,
      };
      this.onTailWake?.(tailWake, clamp((duration - 0.34) / 0.45, 0.18, 1));
    }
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

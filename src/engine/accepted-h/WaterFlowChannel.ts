import { Container, Graphics, Sprite, type Texture } from "pixi.js";

import type { Point } from "./fishBehavior";
import { FoamParticle } from "./FoamParticle";
import { FlowStreak, type FlowSample } from "./FlowStreak";

type WaterFlowChannelOptions = {
  path?: Point[];
  width: number;
  direction: "in" | "out";
  intensity: number;
  streakCount?: number;
  foamCount?: number;
  rippleCount?: number;
};

type PortSprite = {
  sprite: Sprite;
  offset: number;
  baseAlpha: number;
  kind: "fall" | "ripple";
};

type ChannelRipple = {
  view: Graphics;
  active: boolean;
  age: number;
  duration: number;
  maxRadius: number;
  baseAlpha: number;
};

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function clonePoint(point: Point): Point {
  return { x: point.x, y: point.y };
}

function normalize(vector: Point): Point {
  const length = Math.max(0.0001, Math.hypot(vector.x, vector.y));
  return { x: vector.x / length, y: vector.y / length };
}

export class WaterFlowChannel {
  path: Point[];
  width: number;
  direction: "in" | "out";
  intensity: number;
  readonly container = new Container();
  readonly streaks: FlowStreak[] = [];
  readonly foamParticles: FoamParticle[] = [];

  private readonly portLayer = new Container();
  private readonly rippleLayer = new Container();
  private readonly streakLayer = new Container();
  private readonly foamLayer = new Container();
  private readonly ripples: ChannelRipple[] = [];
  private readonly portSprites: PortSprite[] = [];
  private segmentLengths: number[] = [];
  private totalLength = 1;
  private rippleTimer = 0;
  private nextRippleAt = 0.8;
  private lastPulseBoost = 0;

  constructor(options: WaterFlowChannelOptions) {
    this.path = options.path?.map(clonePoint) ?? [];
    this.width = options.width;
    this.direction = options.direction;
    this.intensity = options.intensity;
    this.container.eventMode = "none";
    this.portLayer.eventMode = "none";
    this.rippleLayer.eventMode = "none";
    this.streakLayer.eventMode = "none";
    this.foamLayer.eventMode = "none";
    this.container.addChild(this.portLayer, this.rippleLayer, this.streakLayer, this.foamLayer);

    for (let index = 0; index < (options.streakCount ?? 18); index += 1) {
      const streak = new FlowStreak(this.direction);
      streak.reset(Math.random());
      this.streaks.push(streak);
      this.streakLayer.addChild(streak.view);
    }

    for (let index = 0; index < (options.foamCount ?? 8); index += 1) {
      const foam = new FoamParticle(this.direction);
      foam.reset(Math.random());
      this.foamParticles.push(foam);
      this.foamLayer.addChild(foam.view);
    }

    for (let index = 0; index < (options.rippleCount ?? 5); index += 1) {
      const ripple = this.createRipple();
      this.ripples.push(ripple);
      this.rippleLayer.addChild(ripple.view);
    }

    this.recomputeSegments();
  }

  setPath(path: Point[], width = this.width, intensity = this.intensity) {
    this.path = path.map(clonePoint);
    this.width = width;
    this.intensity = intensity;
    this.recomputeSegments();
    this.layoutPortSprites(0);
  }

  setTextures(options: { fallTexture?: Texture; rippleTextures?: Texture[] }) {
    for (const item of this.portSprites) {
      item.sprite.destroy();
    }
    this.portSprites.length = 0;
    this.portLayer.removeChildren();

    if (options.fallTexture) {
      this.addPortSprite(options.fallTexture, "fall", 0.64, -0.04);
      this.addPortSprite(options.fallTexture, "fall", 0.28, 0.08);
    }

    for (const [index, texture] of (options.rippleTextures ?? []).slice(0, 2).entries()) {
      this.addPortSprite(texture, "ripple", this.direction === "in" ? 0.26 - index * 0.06 : 0.34 - index * 0.08, index * 0.1);
    }

    this.layoutPortSprites(0);
  }

  pulse() {
    this.lastPulseBoost = 0.42;
    this.activateRipple(this.direction === "in" ? 1.18 : 0.9);
  }

  update(deltaSeconds: number, elapsed: number) {
    if (this.path.length < 2) {
      return;
    }

    this.lastPulseBoost = Math.max(0, this.lastPulseBoost - deltaSeconds * 0.72);
    const activeIntensity = this.intensity + this.lastPulseBoost;

    for (const streak of this.streaks) {
      streak.advance(deltaSeconds, activeIntensity);
      const lane = streak.lane + Math.sin(elapsed * 0.48 + streak.progress * 8) * 0.08;
      streak.updateVisual(this.sample(streak.progress, lane, elapsed), elapsed, activeIntensity);
    }

    for (const foam of this.foamParticles) {
      foam.advance(deltaSeconds, activeIntensity);
      const lane = foam.lane + Math.cos(elapsed * 0.42 + foam.progress * 5) * 0.07;
      foam.updateVisual(this.sample(foam.progress, lane, elapsed), elapsed, this.width);
    }

    this.rippleTimer += deltaSeconds;
    if (this.rippleTimer >= this.nextRippleAt) {
      this.rippleTimer = 0;
      this.nextRippleAt = randomRange(this.direction === "in" ? 0.72 : 1.05, this.direction === "in" ? 1.35 : 1.75);
      this.activateRipple(1);
    }

    for (const ripple of this.ripples) {
      this.updateRipple(ripple, deltaSeconds);
    }

    this.layoutPortSprites(elapsed);
  }

  destroy() {
    this.container.destroy({ children: true });
  }

  private sample(progress: number, lane: number, elapsed: number): FlowSample {
    if (this.path.length < 2) {
      return { x: 0, y: 0, angle: 0, strength: 0 };
    }

    const distance = Math.max(0, Math.min(1, progress)) * this.totalLength;
    let accumulated = 0;
    let segmentIndex = 0;

    for (let index = 0; index < this.segmentLengths.length; index += 1) {
      const segmentLength = this.segmentLengths[index];
      if (distance <= accumulated + segmentLength) {
        segmentIndex = index;
        break;
      }
      accumulated += segmentLength;
    }

    const start = this.path[segmentIndex];
    const end = this.path[Math.min(segmentIndex + 1, this.path.length - 1)];
    const segmentLength = Math.max(1, this.segmentLengths[segmentIndex] ?? 1);
    const localT = Math.max(0, Math.min(1, (distance - accumulated) / segmentLength));
    const eased = localT * localT * (3 - 2 * localT);
    const tangent = normalize({ x: end.x - start.x, y: end.y - start.y });
    const normal = { x: -tangent.y, y: tangent.x };
    const wobble = Math.sin(elapsed * 1.35 + progress * 9.5 + lane * 2.1) * this.width * 0.055;
    const laneOffset = lane * this.width * 0.44 + wobble;

    return {
      x: start.x + (end.x - start.x) * eased + normal.x * laneOffset,
      y: start.y + (end.y - start.y) * eased + normal.y * laneOffset,
      angle: Math.atan2(tangent.y, tangent.x),
      strength: this.intensity,
    };
  }

  private getPortSample() {
    if (this.path.length < 2) {
      return { point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 }, angle: 0 };
    }

    const portIndex = this.path.length > 2 ? 1 : this.direction === "in" ? 0 : this.path.length - 1;
    const point = this.path[Math.min(portIndex, this.path.length - 1)];
    const before = this.path[Math.max(0, portIndex - 1)];
    const after = this.path[Math.min(this.path.length - 1, portIndex + 1)];
    const tangent = normalize({ x: after.x - before.x, y: after.y - before.y });

    return {
      point,
      tangent,
      angle: Math.atan2(tangent.y, tangent.x),
    };
  }

  private recomputeSegments() {
    this.segmentLengths = [];
    this.totalLength = 0;

    for (let index = 0; index < this.path.length - 1; index += 1) {
      const start = this.path[index];
      const end = this.path[index + 1];
      const length = Math.max(1, Math.hypot(end.x - start.x, end.y - start.y));
      this.segmentLengths.push(length);
      this.totalLength += length;
    }

    this.totalLength = Math.max(1, this.totalLength);
  }

  private addPortSprite(texture: Texture, kind: "fall" | "ripple", baseAlpha: number, offset: number) {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.eventMode = "none";
    sprite.alpha = baseAlpha;
    this.portSprites.push({ sprite, kind, offset, baseAlpha });
    this.portLayer.addChild(sprite);
  }

  private layoutPortSprites(elapsed: number) {
    const { point, tangent, angle } = this.getPortSample();
    const normal = { x: -tangent.y, y: tangent.x };
    const flowWidth = Math.max(1, this.width);

    for (const item of this.portSprites) {
      const pulse = Math.sin(elapsed * (item.kind === "fall" ? 2.6 : 1.45) + item.offset * 8);
      const drift = Math.cos(elapsed * 1.2 + item.offset * 11);
      const along = item.kind === "fall" ? flowWidth * 0.08 : flowWidth * (this.direction === "in" ? 0.16 : -0.1);
      const side = item.offset * flowWidth * 1.45 + drift * (item.kind === "fall" ? 0.5 : 0.85);
      const targetWidth = flowWidth * (item.kind === "fall" ? 3.1 : this.direction === "in" ? 4.2 : 4.9);
      const scale = targetWidth / Math.max(1, item.sprite.texture.width);

      item.sprite.position.set(point.x + tangent.x * along + normal.x * side, point.y + tangent.y * along + normal.y * side);
      item.sprite.rotation = angle - Math.PI / 2 + (item.kind === "ripple" ? pulse * 0.025 : 0);
      item.sprite.scale.set(scale * (1 + pulse * (item.kind === "fall" ? 0.035 : 0.055)));
      item.sprite.alpha = item.baseAlpha * (0.82 + pulse * 0.14 + this.lastPulseBoost * 0.18);
    }
  }

  private createRipple(): ChannelRipple {
    const view = new Graphics()
      .circle(0, 0, 1)
      .stroke({ color: 0xffffff, alpha: 0.5, width: 0.035 })
      .circle(0, 0, 0.56)
      .stroke({ color: 0xfff2cf, alpha: 0.32, width: 0.022 });
    view.eventMode = "none";
    view.visible = false;

    return {
      view,
      active: false,
      age: 0,
      duration: 1,
      maxRadius: 24,
      baseAlpha: 0.24,
    };
  }

  private activateRipple(boost: number) {
    const ripple = this.ripples.find((item) => !item.active) ?? this.ripples[0];
    const { point, tangent } = this.getPortSample();
    const normal = { x: -tangent.y, y: tangent.x };

    ripple.active = true;
    ripple.age = 0;
    ripple.duration = randomRange(this.direction === "in" ? 0.95 : 1.15, this.direction === "in" ? 1.35 : 1.75);
    ripple.maxRadius = this.width * randomRange(this.direction === "in" ? 1.45 : 1.2, this.direction === "in" ? 2.2 : 1.8) * boost;
    ripple.baseAlpha = (this.direction === "in" ? 0.34 : 0.24) * Math.max(0.65, Math.min(1.3, boost));
    ripple.view.position.set(
      point.x + tangent.x * this.width * 0.1 + normal.x * randomRange(-this.width * 0.2, this.width * 0.2),
      point.y + tangent.y * this.width * 0.1 + normal.y * randomRange(-this.width * 0.2, this.width * 0.2)
    );
    ripple.view.visible = true;
    ripple.view.alpha = ripple.baseAlpha;
    ripple.view.scale.set(2);
  }

  private updateRipple(ripple: ChannelRipple, deltaSeconds: number) {
    if (!ripple.active) {
      return;
    }

    ripple.age += deltaSeconds;
    const progress = Math.min(1, ripple.age / ripple.duration);
    const eased = 1 - Math.pow(1 - progress, 2.2);

    ripple.view.scale.set(Math.max(2, eased * ripple.maxRadius));
    ripple.view.alpha = ripple.baseAlpha * (1 - progress);

    if (progress >= 1) {
      ripple.active = false;
      ripple.view.visible = false;
    }
  }
}

import {
  Container,
  DisplacementFilter,
  Graphics,
  Rectangle,
  Sprite,
  Texture,
  TilingSprite,
} from "pixi.js";

import type { Point } from "./fishBehavior";

export type InletFlowPatchTextures = {
  flowTexture: Texture;
  maskTexture: Texture;
  streakTexture: Texture;
  displacementTexture: Texture;
};

type InletFlowPatchOptions = {
  isMobile: boolean;
  hideStaticInletWater: boolean;
};

type FlowSample = Point & {
  angle: number;
};

type InletRipple = {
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

function smoothstep(value: number) {
  return value * value * (3 - 2 * value);
}

class InletFlowStreak {
  readonly sprite: Sprite;

  progress = 0;
  lane = 0;
  speed = 0.22;

  private length = 28;
  private thickness = 1;
  private baseAlpha = 0.28;
  private phase = 0;

  constructor(texture: Texture, private readonly isMobile: boolean) {
    this.sprite = new Sprite(texture);
    this.sprite.anchor.set(0.5);
    this.sprite.eventMode = "none";
    this.sprite.alpha = 0;
    this.reset(Math.random() * 0.9);
  }

  reset(progress = 0) {
    this.progress = progress;
    this.lane = randomRange(-0.72, 0.72);
    this.speed = randomRange(this.isMobile ? 0.16 : 0.18, this.isMobile ? 0.3 : 0.38);
    this.length = randomRange(this.isMobile ? 18 : 22, this.isMobile ? 44 : 58);
    this.thickness = randomRange(0.72, this.isMobile ? 1.15 : 1.35);
    this.baseAlpha = randomRange(0.18, this.isMobile ? 0.38 : 0.48);
    this.phase = randomRange(0, Math.PI * 2);
  }

  advance(deltaSeconds: number, intensity: number) {
    this.progress += this.speed * Math.max(0.3, intensity) * deltaSeconds;
    if (this.progress >= 1) {
      this.reset(0);
    }
  }

  updateVisual(sample: FlowSample, elapsed: number, intensity: number) {
    const fade = Math.sin(Math.min(1, Math.max(0, this.progress)) * Math.PI);
    const flicker = 0.86 + Math.sin(elapsed * 3.4 + this.phase) * 0.12;
    const stretch = 0.9 + intensity * 0.18 + Math.sin(elapsed * 1.2 + this.phase) * 0.04;

    this.sprite.position.set(sample.x, sample.y);
    this.sprite.rotation = sample.angle + Math.sin(elapsed * 1.7 + this.phase) * 0.055;
    this.sprite.scale.set(
      (this.length * stretch) / Math.max(1, this.sprite.texture.width),
      this.thickness / Math.max(1, this.sprite.texture.height)
    );
    this.sprite.alpha = Math.max(0, fade) * this.baseAlpha * flicker;
  }
}

class InletFoamParticle {
  readonly view = new Graphics();

  active = false;

  private age = 0;
  private life = 1;
  private radius = 1.6;
  private baseAlpha = 0.28;
  private position: Point = { x: 0, y: 0 };
  private velocity: Point = { x: 0, y: 0 };
  private phase = 0;

  constructor() {
    this.view
      .circle(0, 0, 1)
      .fill({ color: 0xffffff, alpha: 0.58 })
      .circle(-0.38, -0.26, 0.38)
      .fill({ color: 0xd9f0ea, alpha: 0.22 });
    this.view.eventMode = "none";
    this.view.visible = false;
  }

  spawn(point: Point, direction: Point, width: number) {
    const normal = { x: -direction.y, y: direction.x };
    const side = randomRange(-0.34, 0.34) * width;
    const forward = randomRange(5, 16);

    this.active = true;
    this.age = 0;
    this.life = randomRange(0.8, 1.8);
    this.radius = randomRange(0.9, 2.8);
    this.baseAlpha = randomRange(0.18, 0.42);
    this.phase = randomRange(0, Math.PI * 2);
    this.position = {
      x: point.x + normal.x * side + randomRange(-2.5, 2.5),
      y: point.y + normal.y * side + randomRange(-2.5, 2.5),
    };
    this.velocity = {
      x: direction.x * forward + normal.x * randomRange(-7, 7),
      y: direction.y * forward + normal.y * randomRange(-7, 7),
    };
    this.view.visible = true;
    this.view.position.set(this.position.x, this.position.y);
  }

  update(deltaSeconds: number, elapsed: number) {
    if (!this.active) {
      return;
    }

    this.age += deltaSeconds;
    const progress = Math.min(1, this.age / this.life);
    const drift = Math.sin(elapsed * 2.2 + this.phase) * 1.8;

    this.position.x += this.velocity.x * deltaSeconds + drift * deltaSeconds;
    this.position.y += this.velocity.y * deltaSeconds;
    this.velocity.x *= 1 - deltaSeconds * 0.42;
    this.velocity.y *= 1 - deltaSeconds * 0.36;

    const fade = Math.sin(progress * Math.PI);
    this.view.position.set(this.position.x, this.position.y);
    this.view.rotation += deltaSeconds * 0.28;
    this.view.scale.set(this.radius * (0.8 + progress * 0.28));
    this.view.alpha = fade * this.baseAlpha;

    if (progress >= 1) {
      this.active = false;
      this.view.visible = false;
      this.view.alpha = 0;
    }
  }
}

export class InletFlowPatch {
  readonly container = new Container();
  readonly inletFlowLayer = new Container();
  readonly foamLayer = new Container();
  readonly rippleLayer = new Container();

  private readonly streakLayer = new Container();
  private readonly maskLayer = new Container();
  private readonly ripples: InletRipple[] = [];
  private readonly foams: InletFoamParticle[] = [];
  private readonly streaks: InletFlowStreak[] = [];
  private readonly segmentLengths: number[] = [];

  private flowA: TilingSprite | null = null;
  private flowB: TilingSprite | null = null;
  private coverWash: Graphics | null = null;
  private maskSprite: Sprite | null = null;
  private displacementSprite: Sprite | null = null;
  private displacementFilter: DisplacementFilter | null = null;
  private path: Point[] = [];
  private width = 32;
  private intensity = 0.8;
  private totalLength = 1;
  private patchWidth = 1;
  private patchLength = 1;
  private foamTimer = 0;
  private nextFoamAt = 0.1;
  private rippleTimer = 0;
  private nextRippleAt = 0.72;
  private lastPulseBoost = 0;

  constructor(private readonly options: InletFlowPatchOptions) {
    this.container.eventMode = "none";
    this.inletFlowLayer.eventMode = "none";
    this.streakLayer.eventMode = "none";
    this.foamLayer.eventMode = "none";
    this.rippleLayer.eventMode = "none";
    this.maskLayer.eventMode = "none";
    this.container.addChild(this.inletFlowLayer, this.streakLayer, this.foamLayer, this.rippleLayer, this.maskLayer);

    const rippleCount = options.isMobile ? 3 : 4;
    const foamCount = options.isMobile ? 10 : 16;
    for (let index = 0; index < rippleCount; index += 1) {
      const ripple = this.createRipple();
      this.ripples.push(ripple);
      this.rippleLayer.addChild(ripple.view);
    }
    for (let index = 0; index < foamCount; index += 1) {
      const foam = new InletFoamParticle();
      this.foams.push(foam);
      this.foamLayer.addChild(foam.view);
    }
  }

  setTextures(textures: InletFlowPatchTextures) {
    textures.flowTexture.source.style.addressMode = "repeat";
    textures.flowTexture.source.update();
    textures.displacementTexture.source.style.addressMode = "repeat";
    textures.displacementTexture.source.update();

    this.inletFlowLayer.removeChildren();
    this.streakLayer.removeChildren();
    this.maskLayer.removeChildren();
    this.streaks.length = 0;

    this.coverWash = new Graphics();
    this.flowA = new TilingSprite({ texture: textures.flowTexture, width: 1, height: 1 });
    this.flowB = new TilingSprite({ texture: textures.flowTexture, width: 1, height: 1 });
    this.maskSprite = new Sprite(textures.maskTexture);
    this.displacementSprite = new Sprite(textures.displacementTexture);

    this.flowA.eventMode = "none";
    this.flowB.eventMode = "none";
    this.coverWash.eventMode = "none";
    this.maskSprite.eventMode = "none";
    this.displacementSprite.eventMode = "none";
    this.displacementSprite.renderable = false;

    this.flowA.blendMode = "add";
    this.flowB.blendMode = "add";
    this.flowA.alpha = this.options.isMobile ? 0.22 : 0.28;
    this.flowB.alpha = this.options.isMobile ? 0.12 : 0.16;
    this.flowA.tileScale.set(this.options.isMobile ? 0.58 : 0.52);
    this.flowB.tileScale.set(this.options.isMobile ? 0.88 : 0.76);
    this.flowB.tileRotation = 0.32;

    this.inletFlowLayer.addChild(this.coverWash, this.flowA, this.flowB, this.displacementSprite);
    this.maskLayer.addChild(this.maskSprite);
    this.inletFlowLayer.mask = this.maskSprite;
    this.streakLayer.mask = this.maskSprite;
    this.foamLayer.mask = this.maskSprite;

    if (!this.options.isMobile) {
      this.displacementFilter = new DisplacementFilter({
        sprite: this.displacementSprite,
        scale: { x: 4.5, y: 6 },
      });
      this.inletFlowLayer.filters = [this.displacementFilter];
    } else {
      this.displacementFilter = null;
      this.inletFlowLayer.filters = null;
    }

    const streakCount = this.options.isMobile ? 9 : 15;
    for (let index = 0; index < streakCount; index += 1) {
      const streak = new InletFlowStreak(textures.streakTexture, this.options.isMobile);
      this.streaks.push(streak);
      this.streakLayer.addChild(streak.sprite);
    }

    this.layoutPatch();
  }

  setPath(path: Point[], width = this.width, intensity = this.intensity) {
    this.path = path.map(clonePoint);
    this.width = width;
    this.intensity = intensity;
    this.recomputeSegments();
    this.layoutPatch();
  }

  pulse() {
    this.lastPulseBoost = 0.42;
    this.spawnFoamBurst(4);
    this.activateRipple(1.22);
  }

  update(deltaSeconds: number, elapsed: number) {
    if (this.path.length < 2 || !this.flowA || !this.flowB) {
      return;
    }

    this.lastPulseBoost = Math.max(0, this.lastPulseBoost - deltaSeconds * 0.85);
    const activeIntensity = this.intensity + this.lastPulseBoost;

    this.flowA.tilePosition.y += (58 + activeIntensity * 28) * deltaSeconds;
    this.flowA.tilePosition.x += (10 + Math.sin(elapsed * 0.8) * 2) * deltaSeconds;
    this.flowB.tilePosition.y += (34 + activeIntensity * 18) * deltaSeconds;
    this.flowB.tilePosition.x -= (8 + Math.cos(elapsed * 0.55) * 2) * deltaSeconds;
    this.flowA.alpha = (this.options.isMobile ? 0.2 : 0.27) + Math.sin(elapsed * 0.9) * 0.035;
    this.flowB.alpha = (this.options.isMobile ? 0.1 : 0.15) + Math.cos(elapsed * 0.7) * 0.025;

    if (this.displacementSprite) {
      this.displacementSprite.x += 8 * deltaSeconds;
      this.displacementSprite.y += 15 * deltaSeconds;
    }

    for (const streak of this.streaks) {
      streak.advance(deltaSeconds, activeIntensity);
      const lane = streak.lane + Math.sin(elapsed * 0.55 + streak.progress * 7) * 0.08;
      streak.updateVisual(this.sample(streak.progress, lane, elapsed), elapsed, activeIntensity);
    }

    this.foamTimer += deltaSeconds;
    if (this.foamTimer >= this.nextFoamAt) {
      this.foamTimer = 0;
      this.nextFoamAt = randomRange(this.options.isMobile ? 0.12 : 0.08, this.options.isMobile ? 0.22 : 0.16);
      this.spawnFoamBurst(1);
    }

    this.rippleTimer += deltaSeconds;
    if (this.rippleTimer >= this.nextRippleAt) {
      this.rippleTimer = 0;
      this.nextRippleAt = randomRange(0.62, 1.0);
      this.activateRipple(1);
    }

    for (const foam of this.foams) {
      foam.update(deltaSeconds, elapsed);
    }
    for (const ripple of this.ripples) {
      this.updateRipple(ripple, deltaSeconds);
    }
  }

  destroy() {
    this.inletFlowLayer.filters = null;
    this.container.destroy({ children: true });
  }

  private recomputeSegments() {
    this.segmentLengths.length = 0;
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

  private layoutPatch() {
    if (this.path.length < 2 || !this.flowA || !this.flowB || !this.maskSprite) {
      return;
    }

    const start = this.path[0];
    const end = this.path[this.path.length - 1];
    const tangent = normalize({ x: end.x - start.x, y: end.y - start.y });
    const angle = Math.atan2(tangent.y, tangent.x);

    this.patchWidth = this.width * (this.options.isMobile ? 3.25 : 3.65);
    this.patchLength = this.totalLength + this.width * 2.4;

    for (const flow of [this.flowA, this.flowB]) {
      flow.width = this.patchWidth;
      flow.height = this.patchLength;
    }

    this.coverWash?.clear();
    if (this.coverWash && this.options.hideStaticInletWater) {
      this.coverWash
        .rect(0, 0, this.patchWidth, this.patchLength)
        .fill({ color: 0x86bbb7, alpha: this.options.isMobile ? 0.045 : 0.06 })
        .rect(0, 0, this.patchWidth, this.patchLength)
        .fill({ color: 0x5c9a9a, alpha: this.options.isMobile ? 0.025 : 0.035 });
      this.coverWash.blendMode = "normal";
    }

    this.inletFlowLayer.pivot.set(this.patchWidth / 2, this.patchLength * 0.08);
    this.inletFlowLayer.position.set(start.x, start.y);
    this.inletFlowLayer.rotation = angle - Math.PI / 2;

    this.maskSprite.anchor.set(0.5, 0.08);
    this.maskSprite.position.set(start.x, start.y);
    this.maskSprite.rotation = angle - Math.PI / 2;
    this.maskSprite.width = this.patchWidth;
    this.maskSprite.height = this.patchLength;

    if (this.displacementSprite) {
      this.displacementSprite.width = this.patchWidth * 1.4;
      this.displacementSprite.height = this.patchLength * 1.4;
      this.displacementSprite.position.set(-this.patchWidth * 0.2, -this.patchLength * 0.2);
    }

    this.inletFlowLayer.filterArea = new Rectangle(
      start.x - this.patchWidth,
      start.y - this.patchLength * 0.2,
      this.patchWidth * 2,
      this.patchLength * 1.6
    );
  }

  private sample(progress: number, lane: number, elapsed: number): FlowSample {
    if (this.path.length < 2) {
      return { x: 0, y: 0, angle: 0 };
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
    const localT = smoothstep(Math.max(0, Math.min(1, (distance - accumulated) / segmentLength)));
    const tangent = normalize({ x: end.x - start.x, y: end.y - start.y });
    const normal = { x: -tangent.y, y: tangent.x };
    const laneOffset = lane * this.width * 0.38 + Math.sin(elapsed * 1.2 + progress * 8) * this.width * 0.035;

    return {
      x: start.x + (end.x - start.x) * localT + normal.x * laneOffset,
      y: start.y + (end.y - start.y) * localT + normal.y * laneOffset,
      angle: Math.atan2(tangent.y, tangent.x),
    };
  }

  private getSplashPoint() {
    return this.path[this.path.length - 1] ?? { x: 0, y: 0 };
  }

  private getSplashDirection() {
    if (this.path.length < 2) {
      return { x: 0, y: 1 };
    }

    const last = this.path[this.path.length - 1];
    const before = this.path[this.path.length - 2];
    return normalize({ x: last.x - before.x, y: last.y - before.y });
  }

  private spawnFoamBurst(count: number) {
    if (this.path.length < 2) {
      return;
    }

    const point = this.getSplashPoint();
    const direction = this.getSplashDirection();
    for (let index = 0; index < count; index += 1) {
      const foam = this.foams.find((item) => !item.active);
      if (!foam) {
        return;
      }
      foam.spawn(point, direction, this.width);
    }
  }

  private createRipple(): InletRipple {
    const view = new Graphics()
      .circle(0, 0, 1)
      .stroke({ color: 0xffffff, alpha: 0.36, width: 0.034 })
      .circle(0, 0, 0.56)
      .stroke({ color: 0xccebe7, alpha: 0.22, width: 0.02 });
    view.eventMode = "none";
    view.visible = false;

    return {
      view,
      active: false,
      age: 0,
      duration: 1.1,
      maxRadius: 22,
      baseAlpha: 0.18,
    };
  }

  private activateRipple(boost: number) {
    if (this.path.length < 2) {
      return;
    }

    const ripple = this.ripples.find((item) => !item.active) ?? this.ripples[0];
    const point = this.getSplashPoint();
    const direction = this.getSplashDirection();
    const normal = { x: -direction.y, y: direction.x };

    ripple.active = true;
    ripple.age = 0;
    ripple.duration = randomRange(0.9, 1.35);
    ripple.maxRadius = this.width * randomRange(0.92, 1.55) * boost;
    ripple.baseAlpha = randomRange(0.14, 0.24) * Math.max(0.7, Math.min(1.25, boost));
    ripple.view.position.set(
      point.x + direction.x * this.width * 0.12 + normal.x * randomRange(-this.width * 0.22, this.width * 0.22),
      point.y + direction.y * this.width * 0.12 + normal.y * randomRange(-this.width * 0.22, this.width * 0.22)
    );
    ripple.view.visible = true;
    ripple.view.alpha = ripple.baseAlpha;
    ripple.view.scale.set(1.5);
  }

  private updateRipple(ripple: InletRipple, deltaSeconds: number) {
    if (!ripple.active) {
      return;
    }

    ripple.age += deltaSeconds;
    const progress = Math.min(1, ripple.age / ripple.duration);
    const eased = 1 - Math.pow(1 - progress, 2.2);

    ripple.view.scale.set(Math.max(1.5, eased * ripple.maxRadius));
    ripple.view.alpha = ripple.baseAlpha * (1 - progress);

    if (progress >= 1) {
      ripple.active = false;
      ripple.view.visible = false;
    }
  }
}

import { Container, Graphics } from "pixi.js";

import type { Point } from "./fishBehavior";

type Wavefront = {
  view: Graphics;
  delay: number;
  travel: number;
  alpha: number;
  driftX: number;
  driftY: number;
};

function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function directionAngle(direction: Point) {
  if (Math.abs(direction.x) + Math.abs(direction.y) < 0.001) {
    return 0;
  }

  return Math.atan2(direction.y, direction.x);
}

function createBrokenWave(radius: number, rotation: number, warm = false) {
  const wave = new Graphics();
  const segments = [
    [-0.12, 1.05],
    [1.65, 2.95],
    [3.75, 4.85],
    [5.42, 5.9],
  ] as const;

  for (const [start, end] of segments) {
    wave
      .moveTo(Math.cos(start + rotation) * radius, Math.sin(start + rotation) * radius)
      .arc(0, 0, radius, start + rotation, end + rotation)
      .stroke({
        color: warm ? 0xfff2cf : 0xf2fffb,
        alpha: warm ? 0.82 : 0.9,
        width: warm ? 2.2 : 1.9,
        cap: "round",
      });
  }

  wave.blendMode = "add";
  wave.eventMode = "none";
  return wave;
}

export interface SurfaceDisturbance {
  readonly view: Container;
  update(deltaSeconds: number): boolean;
  destroy(): void;
}

export class Ripple implements SurfaceDisturbance {
  readonly view = new Container();

  private age = 0;
  private readonly duration: number;
  private readonly crown: Graphics;
  private readonly wavefronts: Wavefront[];

  constructor(x: number, y: number, maxRadius = 96, duration = 1.15) {
    this.duration = duration;
    this.view.position.set(x, y);
    this.view.eventMode = "none";

    this.crown = new Graphics()
      .ellipse(0, 0, maxRadius * 0.115, maxRadius * 0.038)
      .stroke({ color: 0xffffff, alpha: 0.86, width: 1.4 })
      .ellipse(-maxRadius * 0.018, -maxRadius * 0.012, maxRadius * 0.045, maxRadius * 0.018)
      .fill({ color: 0xe8fff9, alpha: 0.22 });
    this.crown.blendMode = "add";
    this.crown.eventMode = "none";

    this.wavefronts = [
      {
        view: createBrokenWave(maxRadius, -0.08, false),
        delay: 0,
        travel: 0.9,
        alpha: 0.68,
        driftX: maxRadius * 0.028,
        driftY: maxRadius * 0.012,
      },
      {
        view: createBrokenWave(maxRadius * 0.72, 0.42, true),
        delay: 0.09,
        travel: 0.74,
        alpha: 0.48,
        driftX: -maxRadius * 0.018,
        driftY: maxRadius * 0.014,
      },
      {
        view: createBrokenWave(maxRadius * 0.42, 0.9, false),
        delay: 0.17,
        travel: 0.56,
        alpha: 0.33,
        driftX: maxRadius * 0.01,
        driftY: -maxRadius * 0.008,
      },
    ];

    this.view.addChild(this.crown, ...this.wavefronts.map((wave) => wave.view));
    this.updateVisuals(0);
  }

  update(deltaSeconds: number) {
    this.age += deltaSeconds;
    const progress = Math.min(this.age / this.duration, 1);
    this.updateVisuals(progress);

    return progress >= 1;
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private updateVisuals(progress: number) {
    const crownFade = clamp01(1 - progress / 0.34);
    this.crown.alpha = crownFade * crownFade * 0.78;
    this.crown.scale.set(0.42 + easeOutCubic(clamp01(progress / 0.24)) * 0.82);
    this.crown.position.set(progress * 1.8, progress * 0.7);

    for (const wave of this.wavefronts) {
      const local = clamp01((progress - wave.delay) / wave.travel);
      const expansion = 0.08 + easeOutCubic(local) * 0.92;
      const fadeIn = clamp01(local / 0.08);
      const fadeOut = Math.pow(1 - local, 1.35);

      wave.view.visible = progress >= wave.delay && local < 1;
      wave.view.alpha = wave.alpha * fadeIn * fadeOut;
      wave.view.scale.set(expansion, expansion * 0.72);
      wave.view.position.set(wave.driftX * local, wave.driftY * local);
    }
  }
}

type TimedFront = {
  view: Graphics;
  delay: number;
  travel: number;
  alpha: number;
};

function createWakeChevron(length: number, width: number, warm = false) {
  const wake = new Graphics();
  const crestColor = warm ? 0xfff0c8 : 0xe9fffb;

  for (const side of [-1, 1]) {
    wake
      .moveTo(-3, side * 1.6)
      .quadraticCurveTo(-length * 0.38, side * width * 0.18, -length, side * width)
      .stroke({
        color: 0x18575e,
        alpha: warm ? 0.36 : 0.46,
        width: warm ? 5 : 5.4,
        cap: "round",
      })
      .moveTo(-3, side * 1.6)
      .quadraticCurveTo(-length * 0.38, side * width * 0.18, -length, side * width)
      .stroke({
        color: crestColor,
        alpha: warm ? 0.78 : 0.96,
        width: warm ? 2 : 2.4,
        cap: "round",
      });
  }

  // A dark trough keeps the wake readable over the bright pond centre while
  // the pale crest still catches light over the shaded water.
  wake.blendMode = "normal";
  wake.eventMode = "none";
  return wake;
}

/**
 * A fish wake is a directional V, not another impact ring. Its geometry is
 * built once and only transformed/faded while alive.
 */
export class FishWake implements SurfaceDisturbance {
  readonly view = new Container();

  private age = 0;
  private readonly duration: number;
  private readonly fronts: TimedFront[];

  constructor(point: Point, direction: Point, strength: number) {
    const safeStrength = clamp01(strength);
    const length = 22 + safeStrength * 16;
    const width = 8 + safeStrength * 6;
    this.duration = 1.15 + safeStrength * 0.2;
    this.view.position.set(point.x, point.y);
    this.view.rotation = directionAngle(direction);
    this.view.eventMode = "none";

    this.fronts = [
      {
        view: createWakeChevron(length, width),
        delay: 0,
        travel: 0.86,
        alpha: 0.18 + safeStrength * 0.1,
      },
      {
        view: createWakeChevron(length * 0.72, width * 0.7, true),
        delay: 0.12,
        travel: 0.78,
        alpha: 0.1 + safeStrength * 0.06,
      },
    ];
    this.view.addChild(...this.fronts.map((front) => front.view));
    this.updateVisuals(0);
  }

  update(deltaSeconds: number) {
    this.age += deltaSeconds;
    const progress = Math.min(1, this.age / this.duration);
    this.updateVisuals(progress);
    return progress >= 1;
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private updateVisuals(progress: number) {
    for (const front of this.fronts) {
      const local = clamp01((progress - front.delay) / front.travel);
      const expansion = 0.16 + easeOutCubic(local) * 0.84;
      const fadeIn = clamp01(local / 0.09);
      const fadeOut = Math.pow(1 - local, 1.55);
      front.view.visible = progress >= front.delay && local < 1;
      front.view.alpha = front.alpha * fadeIn * fadeOut;
      front.view.scale.set(expansion, 0.28 + expansion * 0.72);
      front.view.position.x = -2 - easeOutCubic(local) * 6;
    }
  }
}

function createLeafRing(radius: number, warm = false) {
  const ring = new Graphics()
    .circle(0, 0, radius)
    .stroke({
      color: 0x18575e,
      alpha: warm ? 0.3 : 0.4,
      width: warm ? 3.8 : 4.4,
    })
    .circle(0, 0, radius)
    .stroke({
      color: warm ? 0xfff2d4 : 0xedfffb,
      alpha: warm ? 0.74 : 0.9,
      width: warm ? 1.55 : 1.9,
    });
  ring.blendMode = "normal";
  ring.eventMode = "none";
  return ring;
}

/** A soft, flattened waterline for a light wish leaf crossing into the pond. */
export class LeafEntryRipple implements SurfaceDisturbance {
  readonly view = new Container();

  private age = 0;
  private readonly duration: number;
  private readonly crown: Graphics;
  private readonly fronts: TimedFront[];

  constructor(point: Point, direction: Point, strength: number) {
    const safeStrength = clamp01(strength);
    const radius = 30 + safeStrength * 22;
    this.duration = 1.08 + safeStrength * 0.2;
    this.view.position.set(point.x, point.y);
    this.view.rotation = directionAngle(direction);
    this.view.eventMode = "none";

    this.crown = new Graphics()
      .ellipse(0, 0, radius * 0.19, radius * 0.07)
      .fill({ color: 0x18575e, alpha: 0.18 })
      .ellipse(0, 0, radius * 0.19, radius * 0.07)
      .stroke({ color: 0x18575e, alpha: 0.42, width: 3.2 })
      .ellipse(0, 0, radius * 0.19, radius * 0.07)
      .stroke({ color: 0xf2fff8, alpha: 0.86, width: 1.35 });
    this.crown.blendMode = "normal";
    this.crown.eventMode = "none";

    this.fronts = [
      { view: createLeafRing(radius), delay: 0.02, travel: 0.86, alpha: 0.56 },
      { view: createLeafRing(radius * 0.72, true), delay: 0.16, travel: 0.7, alpha: 0.34 },
    ];
    this.view.addChild(this.crown, ...this.fronts.map((front) => front.view));
    this.updateVisuals(0);
  }

  update(deltaSeconds: number) {
    this.age += deltaSeconds;
    const progress = Math.min(1, this.age / this.duration);
    this.updateVisuals(progress);
    return progress >= 1;
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private updateVisuals(progress: number) {
    const crownFade = clamp01(1 - progress / 0.28);
    this.crown.alpha = crownFade * crownFade * 0.65;
    this.crown.scale.set(0.72 + progress * 0.46, 0.7 + progress * 0.24);
    this.crown.position.x = progress * 3;

    for (const front of this.fronts) {
      const local = clamp01((progress - front.delay) / front.travel);
      const expansion = 0.18 + easeOutCubic(local) * 0.82;
      const fadeIn = clamp01(local / 0.08);
      const fadeOut = Math.pow(1 - local, 1.45);
      front.view.visible = progress >= front.delay && local < 1;
      front.view.alpha = front.alpha * fadeIn * fadeOut;
      front.view.scale.set(expansion * 0.58, expansion);
      front.view.position.x = local * 5;
    }
  }
}

function createContactCrescent(span: number, bulge: number, warm = false) {
  const crescent = new Graphics()
    .moveTo(-2, -span)
    .quadraticCurveTo(bulge, 0, -2, span)
    .stroke({
      color: 0x18575e,
      alpha: warm ? 0.3 : 0.42,
      width: warm ? 3.8 : 4.4,
      cap: "round",
    })
    .moveTo(-2, -span)
    .quadraticCurveTo(bulge, 0, -2, span)
    .stroke({
      color: warm ? 0xffecc4 : 0xeafffb,
      alpha: warm ? 0.76 : 0.92,
      width: warm ? 1.55 : 1.9,
      cap: "round",
    });
  crescent.blendMode = "normal";
  crescent.eventMode = "none";
  return crescent;
}

/**
 * A short crescent that travels away from a lotus edge after a fish brushes it.
 */
export class LotusContactRipple implements SurfaceDisturbance {
  readonly view = new Container();

  private age = 0;
  private readonly duration: number;
  private readonly fronts: TimedFront[];

  constructor(point: Point, outwardNormal: Point, strength: number) {
    const safeStrength = clamp01(strength);
    const span = 13 + safeStrength * 12;
    this.duration = 0.88 + safeStrength * 0.18;
    this.view.position.set(point.x, point.y);
    this.view.rotation = directionAngle(outwardNormal);
    this.view.eventMode = "none";

    this.fronts = [
      {
        view: createContactCrescent(span, 7 + safeStrength * 6),
        delay: 0,
        travel: 0.88,
        alpha: 0.56 + safeStrength * 0.2,
      },
      {
        view: createContactCrescent(span * 0.74, 5 + safeStrength * 4, true),
        delay: 0.15,
        travel: 0.7,
        alpha: 0.32 + safeStrength * 0.14,
      },
    ];
    this.view.addChild(...this.fronts.map((front) => front.view));
    this.updateVisuals(0);
  }

  update(deltaSeconds: number) {
    this.age += deltaSeconds;
    const progress = Math.min(1, this.age / this.duration);
    this.updateVisuals(progress);
    return progress >= 1;
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private updateVisuals(progress: number) {
    for (const front of this.fronts) {
      const local = clamp01((progress - front.delay) / front.travel);
      const fadeIn = clamp01(local / 0.08);
      const fadeOut = Math.pow(1 - local, 1.5);
      front.view.visible = progress >= front.delay && local < 1;
      front.view.alpha = front.alpha * fadeIn * fadeOut;
      front.view.scale.set(0.74 + local * 0.36, 0.64 + local * 0.36);
      front.view.position.x = easeOutCubic(local) * (7 + front.delay * 12);
    }
  }
}

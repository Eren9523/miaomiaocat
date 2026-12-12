import { Container, Graphics, Sprite, type Texture } from "pixi.js";

import type { Point, PondBounds } from "./fishBehavior";
import { clampToEllipse, randomRange } from "./fishBehavior";
import type { FlowField, FlowPathKind } from "./FlowField";

export type PondHydraulicsTextures = {
  inletFall: Texture;
  outletFall: Texture;
  rippleA: Texture;
  rippleB: Texture;
};

type FlowRibbon = {
  view: Graphics;
  kind: FlowPathKind;
  progress: number;
  speed: number;
  lane: number;
  width: number;
  phase: number;
  alpha: number;
};

type FoamParticle = {
  view: Graphics;
  source: "inlet" | "outlet";
  progress: number;
  lane: number;
  speed: number;
  phase: number;
  radius: number;
};

type PortSprite = {
  sprite: Sprite;
  source: "inlet" | "outlet";
  offset: number;
  baseAlpha: number;
};

export class PondHydraulics {
  readonly waterView = new Container();
  readonly portView = new Container();

  private readonly ribbons: FlowRibbon[] = [];
  private readonly foamParticles: FoamParticle[] = [];
  private readonly falls: PortSprite[] = [];
  private readonly ripples: PortSprite[] = [];
  private pulsePoint: Point | null = null;
  private pulseAge = 99;

  constructor(textures: PondHydraulicsTextures, isMobile: boolean) {
    this.waterView.eventMode = "none";
    this.portView.eventMode = "none";
    this.waterView.alpha = 0.92;
    this.portView.alpha = 0.96;

    const ribbonCount = isMobile ? 34 : 58;
    const foamCount = isMobile ? 20 : 34;

    for (let index = 0; index < ribbonCount; index += 1) {
      const kind = this.pickRibbonKind(index);
      const ribbon = this.createRibbon(kind);
      ribbon.progress = randomRange(0, 1);
      ribbon.lane = randomRange(-1, 1);
      ribbon.speed = randomRange(kind === "main" ? 0.045 : 0.13, kind === "main" ? 0.1 : 0.29);
      ribbon.phase = randomRange(0, Math.PI * 2);
      ribbon.width = randomRange(0.72, kind === "main" ? 1.25 : 1.55);
      ribbon.alpha = kind === "main" ? randomRange(0.12, 0.24) : randomRange(0.22, 0.46);
      this.ribbons.push(ribbon);
      this.waterView.addChild(ribbon.view);
    }

    for (let index = 0; index < foamCount; index += 1) {
      const particle = this.createFoam(index < foamCount * 0.45 ? "inlet" : "outlet");
      particle.progress = randomRange(0, 1);
      particle.lane = randomRange(-1, 1);
      particle.speed = randomRange(0.12, 0.28);
      particle.phase = randomRange(0, Math.PI * 2);
      particle.radius = randomRange(0.6, 1.25);
      this.foamParticles.push(particle);
      this.portView.addChild(particle.view);
    }

    this.addPortSprites(textures);
  }

  resize(bounds: PondBounds, flowField: FlowField) {
    this.positionPortSprites(bounds, flowField);
  }

  update(deltaSeconds: number, elapsed: number, bounds: PondBounds, flowField: FlowField) {
    this.pulseAge += deltaSeconds;

    for (const ribbon of this.ribbons) {
      ribbon.progress += ribbon.speed * deltaSeconds;
      if (ribbon.progress >= 1) {
        ribbon.progress -= 1;
        ribbon.lane = randomRange(-1, 1);
      }

      const lane = ribbon.lane + Math.sin(elapsed * 0.45 + ribbon.phase) * 0.08;
      const sample = flowField.samplePath(ribbon.kind, bounds, ribbon.progress, lane, elapsed);
      const pulse = this.getPulseBoost(sample);
      const fade = Math.sin(ribbon.progress * Math.PI);

      ribbon.view.position.set(sample.x, sample.y);
      ribbon.view.rotation = sample.angle + Math.sin(elapsed * 1.2 + ribbon.phase) * 0.08;
      ribbon.view.scale.set(
        ribbon.width * (0.85 + sample.strength * 0.18 + pulse * 0.35),
        0.82 + Math.sin(elapsed * 1.1 + ribbon.phase) * 0.08
      );
      ribbon.view.alpha = Math.max(0, fade) * (ribbon.alpha + pulse * 0.22);
    }

    for (const particle of this.foamParticles) {
      particle.progress += particle.speed * deltaSeconds;
      if (particle.progress >= 1) {
        particle.progress -= 1;
        particle.lane = randomRange(-1, 1);
        particle.radius = randomRange(0.6, 1.3);
      }

      const kind = particle.source === "inlet" ? "inlet" : "outflow";
      const sample = flowField.samplePath(kind, bounds, particle.progress, particle.lane, elapsed);
      const drift = Math.sin(elapsed * 2 + particle.phase) * Math.min(bounds.rx, bounds.ry) * 0.008;
      const fade = Math.sin(particle.progress * Math.PI);

      particle.view.position.set(sample.x + drift, sample.y - drift * 0.45);
      particle.view.rotation += deltaSeconds * (particle.source === "inlet" ? 0.3 : -0.36);
      particle.view.scale.set(particle.radius * (0.8 + fade * 0.45));
      particle.view.alpha = fade * (particle.source === "inlet" ? 0.34 : 0.42);
    }

    for (const port of this.falls) {
      this.updateFall(port, elapsed, bounds, flowField);
    }

    for (const ripple of this.ripples) {
      this.updatePortRipple(ripple, elapsed, bounds, flowField);
    }
  }

  pulseAt(point: Point, bounds: PondBounds) {
    this.pulsePoint = clampToEllipse(point, bounds, 10);
    this.pulseAge = 0;

    for (let index = 0; index < Math.min(8, this.ribbons.length); index += 1) {
      const ribbon = this.ribbons[index];
      ribbon.kind = "main";
      ribbon.progress = randomRange(0, 1);
      ribbon.lane = randomRange(-0.65, 0.65);
      ribbon.speed = randomRange(0.08, 0.16);
    }
  }

  destroy() {
    this.waterView.destroy({ children: true });
    this.portView.destroy({ children: true });
  }

  private pickRibbonKind(index: number): FlowPathKind {
    if (index % 7 === 0) return "outflow";
    if (index % 5 === 0) return "outlet";
    if (index % 3 === 0) return "inlet";
    return "main";
  }

  private createRibbon(kind: FlowPathKind): FlowRibbon {
    const length = kind === "main" ? 34 : 48;
    const view = new Graphics()
      .ellipse(0, 0, length, 2.4)
      .fill({ color: 0xffffff, alpha: 0.58 })
      .ellipse(-length * 0.34, 0, length * 0.26, 1.2)
      .fill({ color: 0x9edbd3, alpha: 0.26 });
    view.eventMode = "none";
    view.alpha = 0;

    return {
      view,
      kind,
      progress: 0,
      speed: 0.1,
      lane: 0,
      width: 1,
      phase: 0,
      alpha: 0.2,
    };
  }

  private createFoam(source: "inlet" | "outlet"): FoamParticle {
    const view = new Graphics()
      .circle(0, 0, 5.4)
      .fill({ color: 0xffffff, alpha: 0.48 })
      .circle(-2.2, -1.8, 2.6)
      .fill({ color: 0xd6f2ed, alpha: 0.28 });
    view.eventMode = "none";

    return {
      view,
      source,
      progress: 0,
      lane: 0,
      speed: 0.15,
      phase: 0,
      radius: 1,
    };
  }

  private addPortSprites(textures: PondHydraulicsTextures) {
    const inletFall = this.createPortSprite(textures.inletFall, "inlet", 0.68, -0.02);
    const inletFallGhost = this.createPortSprite(textures.inletFall, "inlet", 0.38, 0.08);
    const outletFall = this.createPortSprite(textures.outletFall, "outlet", 0.58, 0.02);
    const outletFallGhost = this.createPortSprite(textures.outletFall, "outlet", 0.3, -0.08);

    this.falls.push(inletFall, inletFallGhost, outletFall, outletFallGhost);
    this.portView.addChild(...this.falls.map((item) => item.sprite));

    const inletRipple = this.createPortSprite(textures.rippleA, "inlet", 0.34, 0);
    const outletRipple = this.createPortSprite(textures.rippleB, "outlet", 0.42, 0);
    const outletRippleWide = this.createPortSprite(textures.rippleA, "outlet", 0.22, 0.13);

    this.ripples.push(inletRipple, outletRipple, outletRippleWide);
    this.portView.addChild(...this.ripples.map((item) => item.sprite));
  }

  private createPortSprite(texture: Texture, source: "inlet" | "outlet", alpha: number, offset: number): PortSprite {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.eventMode = "none";
    sprite.alpha = alpha;

    return {
      sprite,
      source,
      offset,
      baseAlpha: alpha,
    };
  }

  private positionPortSprites(bounds: PondBounds, flowField: FlowField) {
    const width = Math.min(bounds.rx, bounds.ry);

    for (const fall of this.falls) {
      const dir = fall.source === "inlet" ? flowField.getInletDirection(bounds) : flowField.getOutletDirection(bounds);
      const normal = { x: -dir.y, y: dir.x };
      const origin = fall.source === "inlet" ? flowField.inlet : flowField.outlet;
      const targetWidth = width * (fall.source === "inlet" ? 0.33 : 0.3);
      const scale = targetWidth / Math.max(1, fall.sprite.texture.width);

      fall.sprite.position.set(
        origin.x + dir.x * width * (fall.source === "inlet" ? 0.08 : 0.04) + normal.x * fall.offset * width,
        origin.y + dir.y * width * (fall.source === "inlet" ? 0.08 : 0.04) + normal.y * fall.offset * width
      );
      fall.sprite.rotation = Math.atan2(dir.y, dir.x) - Math.PI / 2;
      fall.sprite.scale.set(scale);
    }

    for (const ripple of this.ripples) {
      const origin = ripple.source === "inlet" ? flowField.inlet : flowField.outlet;
      const targetWidth = width * (ripple.source === "inlet" ? 0.44 : 0.5 + Math.abs(ripple.offset) * 0.48);
      const scale = targetWidth / Math.max(1, ripple.sprite.texture.width);

      ripple.sprite.position.set(origin.x, origin.y);
      ripple.sprite.scale.set(scale);
    }
  }

  private updateFall(port: PortSprite, elapsed: number, bounds: PondBounds, flowField: FlowField) {
    const dir = port.source === "inlet" ? flowField.getInletDirection(bounds) : flowField.getOutletDirection(bounds);
    const pulse = Math.sin(elapsed * (port.source === "inlet" ? 3.6 : 2.9) + port.offset * 10);
    const drift = Math.cos(elapsed * 1.4 + port.offset * 7);
    const normal = { x: -dir.y, y: dir.x };

    port.sprite.x += normal.x * drift * 0.22;
    port.sprite.y += normal.y * drift * 0.22 + dir.y * pulse * 0.18;
    port.sprite.alpha = port.baseAlpha + pulse * (port.source === "inlet" ? 0.055 : 0.045);
    port.sprite.scale.y = Math.abs(port.sprite.scale.x) * (1 + pulse * 0.05);
  }

  private updatePortRipple(port: PortSprite, elapsed: number, bounds: PondBounds, flowField: FlowField) {
    const dir = port.source === "inlet" ? flowField.getInletDirection(bounds) : flowField.getOutletDirection(bounds);
    const pulse = (Math.sin(elapsed * (port.source === "inlet" ? 1.6 : 1.95) + port.offset * 6) + 1) / 2;
    const out = port.source === "outlet" ? 1 : -0.45;

    port.sprite.rotation += (port.source === "inlet" ? 0.08 : -0.12) / 60;
    port.sprite.alpha = port.baseAlpha * (0.68 + pulse * 0.42);
    port.sprite.x += dir.x * out * 0.14;
    port.sprite.y += dir.y * out * 0.14;
  }

  private getPulseBoost(sample: Point) {
    if (!this.pulsePoint || this.pulseAge > 1.5) {
      return 0;
    }

    const distance = Math.hypot(sample.x - this.pulsePoint.x, sample.y - this.pulsePoint.y);
    const spatial = Math.max(0, 1 - distance / 120);
    const temporal = Math.max(0, 1 - this.pulseAge / 1.5);
    return spatial * temporal;
  }
}

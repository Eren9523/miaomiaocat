import { Container, Graphics } from "pixi.js";

import type { Point, PondBounds } from "./fishBehavior";
import { clampToEllipse, lerp, randomPointInEllipse, randomRange } from "./fishBehavior";
import type { FlowField } from "./FlowField";

type CurrentParticle = {
  view: Graphics;
  position: Point;
  age: number;
  life: number;
  speed: number;
  radius: number;
  seed: number;
};

type StreamRibbon = {
  view: Graphics;
  source: "inlet" | "outlet";
  progress: number;
  speed: number;
  lane: number;
  seed: number;
  length: number;
};

export class WaterCurrent {
  readonly view = new Container();

  private readonly particles: CurrentParticle[] = [];
  private readonly streamRibbons: StreamRibbon[] = [];
  private initialized = false;

  constructor(count = 42) {
    for (let index = 0; index < count; index += 1) {
      const view = new Graphics()
        .ellipse(0, 0, 14, 2.8)
        .fill({ color: 0xffffff, alpha: 0.34 })
        .ellipse(-6, 0, 5, 1.4)
        .fill({ color: 0x9ad8d1, alpha: 0.08 });

      view.alpha = 0;
      this.view.addChild(view);
      this.particles.push({
        view,
        position: { x: 0, y: 0 },
        age: 0,
        life: randomRange(3.8, 7.4),
        speed: randomRange(0.62, 1.12),
        radius: randomRange(0.42, 1),
        seed: randomRange(0, Math.PI * 2),
      });
    }

    for (let index = 0; index < 18; index += 1) {
      const view = new Graphics()
        .ellipse(0, 0, 22, 2.4)
        .fill({ color: 0xffffff, alpha: 0.26 })
        .ellipse(-9, 0, 9, 1.3)
        .fill({ color: 0xa9ddd5, alpha: 0.08 });

      view.alpha = 0;
      this.view.addChild(view);
      this.streamRibbons.push({
        view,
        source: index < 10 ? "inlet" : "outlet",
        progress: Math.random(),
        speed: randomRange(0.16, 0.32),
        lane: randomRange(-1, 1),
        seed: randomRange(0, Math.PI * 2),
        length: randomRange(0.76, 1.35),
      });
    }

    this.view.alpha = 0.34;
    this.view.blendMode = "add";
  }

  reset(bounds: PondBounds) {
    this.initialized = true;

    for (const particle of this.particles) {
      this.resetParticle(particle, bounds, Math.random());
    }

    for (const ribbon of this.streamRibbons) {
      this.resetRibbon(ribbon, Math.random());
    }
  }

  update(deltaSeconds: number, elapsed: number, bounds: PondBounds, flowField: FlowField) {
    if (!this.initialized) {
      this.reset(bounds);
    }

    for (const particle of this.particles) {
      particle.age += deltaSeconds;

      const flow = flowField.getVelocity(particle.position, bounds, elapsed + particle.seed);
      const surface = flowField.getSurfacePhase(particle.position, bounds, elapsed + particle.seed);
      particle.position.x += flow.x * deltaSeconds * particle.speed;
      particle.position.y += flow.y * deltaSeconds * particle.speed;
      particle.position.x += Math.cos(elapsed * 1.2 + particle.seed) * deltaSeconds * 5;
      particle.position.y += Math.sin(elapsed * 0.9 + particle.seed) * deltaSeconds * 3;

      if (particle.age >= particle.life || !this.isInsideSoftEllipse(particle.position, bounds)) {
        this.resetParticle(particle, bounds, 0);
      }

      const progress = particle.age / particle.life;
      const fade = Math.sin(Math.min(1, progress) * Math.PI);
      const clamped = clampToEllipse(particle.position, bounds, 8);
      particle.position.x = clamped.x;
      particle.position.y = clamped.y;
      particle.view.position.set(particle.position.x, particle.position.y);
      particle.view.rotation = Math.atan2(flow.y, flow.x) + surface * 0.18;
      particle.view.scale.set(0.58 + particle.radius * 0.55 + surface * 0.06, 0.82 + surface * 0.1);
      particle.view.alpha = Math.max(0, fade) * (0.05 + particle.radius * 0.12);
    }

    for (const ribbon of this.streamRibbons) {
      this.updateRibbon(ribbon, deltaSeconds, elapsed, bounds, flowField);
    }
  }

  pulseAt(point: Point, bounds: PondBounds) {
    for (let index = 0; index < 7; index += 1) {
      const particle = this.particles[index % this.particles.length];
      particle.position = clampToEllipse(
        {
          x: point.x + randomRange(-32, 32),
          y: point.y + randomRange(-22, 22),
        },
        bounds,
        12
      );
      particle.age = randomRange(0, 0.8);
      particle.life = randomRange(2.2, 4.4);
      particle.radius = randomRange(0.7, 1.25);
      particle.speed = randomRange(0.8, 1.26);
    }
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private resetParticle(particle: CurrentParticle, bounds: PondBounds, ageProgress: number) {
    const fromInlet = Math.random() < 0.45;
    particle.position = fromInlet
      ? {
          x: bounds.cx + randomRange(-bounds.rx * 0.2, bounds.rx * 0.2),
          y: bounds.cy - bounds.ry * randomRange(0.75, 0.95),
        }
      : randomPointInEllipse(bounds);
    particle.age = particle.life * ageProgress;
    particle.life = randomRange(3.8, 7.6);
    particle.speed = randomRange(0.6, 1.12);
    particle.radius = randomRange(0.42, 1);
    particle.seed = randomRange(0, Math.PI * 2);
  }

  private resetRibbon(ribbon: StreamRibbon, progress = 0) {
    ribbon.progress = progress;
    ribbon.speed = randomRange(ribbon.source === "inlet" ? 0.18 : 0.14, ribbon.source === "inlet" ? 0.34 : 0.28);
    ribbon.lane = randomRange(-1, 1);
    ribbon.seed = randomRange(0, Math.PI * 2);
    ribbon.length = randomRange(0.76, ribbon.source === "inlet" ? 1.35 : 1.08);
  }

  private updateRibbon(
    ribbon: StreamRibbon,
    deltaSeconds: number,
    elapsed: number,
    bounds: PondBounds,
    flowField: FlowField
  ) {
    ribbon.progress += deltaSeconds * ribbon.speed;

    if (ribbon.progress >= 1) {
      this.resetRibbon(ribbon, 0);
    }

    const t = ribbon.progress;
    const ease = t * t * (3 - 2 * t);
    const lane = ribbon.lane;
    const inletStart = {
      x: flowField.inlet.x + lane * bounds.rx * 0.09,
      y: flowField.inlet.y - bounds.ry * 0.06,
    };
    const inletEnd = {
      x: bounds.cx + lane * bounds.rx * 0.16,
      y: bounds.cy - bounds.ry * 0.28,
    };
    const outletStart = {
      x: bounds.cx + lane * bounds.rx * 0.16,
      y: bounds.cy + bounds.ry * 0.44,
    };
    const outletEnd = {
      x: flowField.outlet.x + lane * bounds.rx * 0.08,
      y: flowField.outlet.y + bounds.ry * 0.07,
    };
    const start = ribbon.source === "inlet" ? inletStart : outletStart;
    const end = ribbon.source === "inlet" ? inletEnd : outletEnd;
    const wobble = Math.sin(elapsed * 2.2 + ribbon.seed + t * 3.8);
    const point = {
      x: lerp(start.x, end.x, ease) + wobble * bounds.rx * 0.014,
      y: lerp(start.y, end.y, ease) + Math.cos(elapsed * 1.8 + ribbon.seed) * bounds.ry * 0.008,
    };
    const flow = flowField.getVelocity(point, bounds, elapsed + ribbon.seed);
    const fade = Math.sin(Math.min(1, t) * Math.PI);
    const sourceBoost = ribbon.source === "inlet" ? 1 : 0.78;

    ribbon.view.position.set(point.x, point.y);
    ribbon.view.rotation = Math.atan2(flow.y, flow.x) + wobble * 0.14;
    ribbon.view.scale.set(ribbon.length * sourceBoost, 0.72 + Math.sin(elapsed + ribbon.seed) * 0.08);
    ribbon.view.alpha = fade * (ribbon.source === "inlet" ? 0.14 : 0.1);
  }

  private isInsideSoftEllipse(point: Point, bounds: PondBounds) {
    const nx = (point.x - bounds.cx) / (bounds.rx * 1.08);
    const ny = (point.y - bounds.cy) / (bounds.ry * 1.08);

    return nx * nx + ny * ny <= 1;
  }
}

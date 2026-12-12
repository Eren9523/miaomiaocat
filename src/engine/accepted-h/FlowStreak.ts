import { Graphics } from "pixi.js";

import type { Point } from "./fishBehavior";

export type FlowSample = Point & {
  angle: number;
  strength: number;
};

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export class FlowStreak {
  readonly view = new Graphics();

  progress = 0;
  lane = 0;
  speed = 0.2;

  private length = 24;
  private width = 1;
  private baseAlpha = 0.28;
  private phase = 0;

  constructor(private readonly direction: "in" | "out") {
    this.view
      .ellipse(0, 0, 1, 0.11)
      .fill({ color: 0xffffff, alpha: 0.66 })
      .ellipse(-0.36, 0, 0.38, 0.07)
      .fill({ color: 0xa9ddd8, alpha: 0.3 });
    this.view.eventMode = "none";
    this.view.alpha = 0;
    this.reset(Math.random());
  }

  reset(progress = 0) {
    this.progress = progress;
    this.lane = randomRange(-1, 1);
    this.speed = randomRange(this.direction === "in" ? 0.18 : 0.14, this.direction === "in" ? 0.36 : 0.3);
    this.length = randomRange(this.direction === "in" ? 16 : 14, this.direction === "in" ? 42 : 36);
    this.width = randomRange(0.72, this.direction === "in" ? 1.25 : 1.05);
    this.baseAlpha = randomRange(this.direction === "in" ? 0.22 : 0.18, this.direction === "in" ? 0.48 : 0.38);
    this.phase = randomRange(0, Math.PI * 2);
  }

  advance(deltaSeconds: number, intensity: number) {
    this.progress += this.speed * Math.max(0.2, intensity) * deltaSeconds;
    if (this.progress >= 1) {
      this.reset(0);
    }
  }

  updateVisual(sample: FlowSample, elapsed: number, intensity: number) {
    const fade = Math.sin(Math.min(1, Math.max(0, this.progress)) * Math.PI);
    const flicker = 0.84 + Math.sin(elapsed * 2.1 + this.phase) * 0.12;
    const stretch = 0.86 + sample.strength * 0.16 + intensity * 0.1;

    this.view.position.set(sample.x, sample.y);
    this.view.rotation = sample.angle + Math.sin(elapsed * 1.45 + this.phase) * 0.06;
    this.view.scale.set(this.length * stretch, this.width * (0.72 + Math.sin(elapsed + this.phase) * 0.06));
    this.view.alpha = Math.max(0, fade) * this.baseAlpha * flicker;
  }
}

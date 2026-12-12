import { Graphics } from "pixi.js";

import type { FlowSample } from "./FlowStreak";

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export class FoamParticle {
  readonly view = new Graphics();

  progress = 0;
  lane = 0;
  speed = 0.18;

  private age = 0;
  private life = 1.2;
  private radius = 2;
  private baseAlpha = 0.34;
  private phase = 0;

  constructor(private readonly direction: "in" | "out") {
    this.view
      .circle(0, 0, 1)
      .fill({ color: 0xffffff, alpha: 0.58 })
      .circle(-0.38, -0.3, 0.42)
      .fill({ color: 0xf2ead7, alpha: 0.28 });
    this.view.eventMode = "none";
    this.view.alpha = 0;
    this.reset(Math.random());
  }

  reset(progress = 0) {
    this.progress = progress;
    this.age = this.life * progress * 0.35;
    this.life = randomRange(0.8, 2);
    this.lane = randomRange(-0.9, 0.9);
    this.speed = randomRange(this.direction === "in" ? 0.16 : 0.12, this.direction === "in" ? 0.34 : 0.28);
    this.radius = randomRange(1, this.direction === "in" ? 3.4 : 4);
    this.baseAlpha = randomRange(0.2, this.direction === "in" ? 0.52 : 0.6);
    this.phase = randomRange(0, Math.PI * 2);
  }

  advance(deltaSeconds: number, intensity: number) {
    this.age += deltaSeconds;
    this.progress += this.speed * Math.max(0.2, intensity) * deltaSeconds;

    if (this.age >= this.life || this.progress >= 1) {
      this.reset(0);
    }
  }

  updateVisual(sample: FlowSample, elapsed: number, channelWidth: number) {
    const lifeFade = Math.sin(Math.min(1, this.age / this.life) * Math.PI);
    const drift = Math.sin(elapsed * 2.2 + this.phase) * channelWidth * 0.035;

    this.view.position.set(
      sample.x + Math.cos(sample.angle + Math.PI / 2) * drift,
      sample.y + Math.sin(sample.angle + Math.PI / 2) * drift
    );
    this.view.rotation += (this.direction === "in" ? 0.36 : -0.28) * 0.016;
    this.view.scale.set(this.radius * (0.78 + lifeFade * 0.34));
    this.view.alpha = Math.max(0, lifeFade) * this.baseAlpha;
  }
}

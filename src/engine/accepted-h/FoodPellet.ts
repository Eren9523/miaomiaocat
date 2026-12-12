import { Graphics } from "pixi.js";

import type { Point, PondBounds } from "./fishBehavior";
import { clampToEllipse, randomRange } from "./fishBehavior";
import type { PondBoundary } from "./PondBoundary";

export class FoodPellet {
  readonly view = new Graphics();
  readonly position: Point;

  eaten = false;

  private readonly velocity: Point;
  private age = 0;
  private readonly life: number;
  private radius: number;

  constructor(origin: Point, bounds: PondBounds, boundary: PondBoundary | null = null) {
    const angle = Math.random() * Math.PI * 2;
    const spread = randomRange(18, 64);
    const rawPosition = {
      x: origin.x + Math.cos(angle) * spread,
      y: origin.y + Math.sin(angle) * spread * 0.65,
    };
    this.position = boundary ? boundary.clamp(rawPosition, 26) : clampToEllipse(rawPosition, bounds, 26);
    this.velocity = {
      x: Math.cos(angle) * randomRange(5, 18),
      y: Math.sin(angle) * randomRange(4, 12) + randomRange(5, 18),
    };
    this.life = randomRange(6.5, 9.5);
    this.radius = randomRange(4.2, 6.6);
    this.view.position.set(this.position.x, this.position.y);
    this.draw(1);
  }

  update(deltaSeconds: number, bounds: PondBounds, boundary: PondBoundary | null = null) {
    this.age += deltaSeconds;
    this.position.x += this.velocity.x * deltaSeconds;
    this.position.y += this.velocity.y * deltaSeconds;

    const clamped = boundary ? boundary.clamp(this.position, 30) : clampToEllipse(this.position, bounds, 30);
    this.position.x = clamped.x;
    this.position.y = clamped.y;

    const progress = Math.min(this.age / this.life, 1);
    const alpha = Math.max(0, 1 - progress);
    this.radius *= 1 - deltaSeconds * 0.018;

    this.view.position.set(this.position.x, this.position.y);
    this.view.scale.set(1 - progress * 0.3);
    this.draw(alpha);

    return progress >= 1 || this.eaten;
  }

  markEaten() {
    this.eaten = true;
  }

  destroy() {
    this.view.destroy();
  }

  private draw(alpha: number) {
    this.view
      .clear()
      .circle(0, 0, this.radius + 2)
      .fill({ color: 0xffffff, alpha: alpha * 0.28 })
      .circle(0, 0, this.radius)
      .fill({ color: 0xc7862e, alpha: alpha * 0.95 })
      .circle(-1.4, -1.8, this.radius * 0.28)
      .fill({ color: 0xffefb8, alpha: alpha * 0.72 });
  }
}

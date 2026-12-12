import { Graphics } from "pixi.js";

export class Ripple {
  readonly view = new Graphics();

  private age = 0;
  private readonly duration: number;
  private readonly maxRadius: number;

  constructor(x: number, y: number, maxRadius = 96, duration = 1.15) {
    this.maxRadius = maxRadius;
    this.duration = duration;
    this.view.position.set(x, y);
    this.draw(0);
  }

  update(deltaSeconds: number) {
    this.age += deltaSeconds;
    const progress = Math.min(this.age / this.duration, 1);
    this.draw(progress);

    return progress >= 1;
  }

  destroy() {
    this.view.destroy();
  }

  private draw(progress: number) {
    const eased = 1 - Math.pow(1 - progress, 2.4);
    const radius = Math.max(3, eased * this.maxRadius);
    const alpha = Math.max(0, 0.62 * (1 - progress));

    this.view
      .clear()
      .circle(0, 0, radius)
      .stroke({ color: 0xfff4cf, alpha, width: 3 })
      .circle(0, 0, radius * 0.55)
      .stroke({ color: 0xffffff, alpha: alpha * 0.65, width: 1.5 });
  }
}

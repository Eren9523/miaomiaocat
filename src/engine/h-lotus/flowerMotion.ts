import type { WaterSample } from "./lotusPhysics";

export const FLOWER_FRAMES = [
  { id: "lotus-bud", x: 1025, y: 157, width: 39, height: 57, pivotX: 19, pivotY: 51, phase: 0.7 },
  { id: "lotus-bloom", x: 1165, y: 297, width: 139, height: 123, pivotX: 69, pivotY: 107, phase: 2.4 },
] as const;

export const FLOWER_MAX_ANGLE = Math.PI / 60;

export class FlowerMotion {
  angle = 0;
  angularVelocity = 0;
  lift = 0;
  private liftVelocity = 0;

  update(deltaSeconds: number, elapsed: number, phase: number, water: WaterSample) {
    const duration = Math.max(0, Math.min(deltaSeconds, 0.05));
    const steps = Math.max(1, Math.ceil(duration * 120));
    const step = duration / steps;
    const rest = Math.sin(elapsed * 1.05 + phase) * 0.011 + Math.sin(elapsed * 0.57 + phase * 2) * 0.005;
    const torque = Math.max(-3.2, Math.min(3.2, water.x * 9 + water.y * 4 + water.height * 0.5));
    const verticalForce = Math.max(-32, Math.min(32, water.height * 16));
    for (let index = 0; index < steps; index++) {
      this.angularVelocity += ((rest - this.angle) * 52 - this.angularVelocity * 5.8 + torque) * step;
      this.angle += this.angularVelocity * step;
      if (Math.abs(this.angle) > FLOWER_MAX_ANGLE) {
        this.angle = Math.sign(this.angle) * FLOWER_MAX_ANGLE;
        if (this.angularVelocity * this.angle > 0) this.angularVelocity *= -0.15;
      }
      this.liftVelocity += (verticalForce - this.lift * 70 - this.liftVelocity * 9) * step;
      this.lift += this.liftVelocity * step;
    }
  }
}

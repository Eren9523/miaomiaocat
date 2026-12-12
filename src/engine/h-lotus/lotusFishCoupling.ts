import type { LotusFish, Vector } from "./lotusPhysics";

export type SwimmingFish = {
  position: Vector;
  velocity: Vector;
  view: { width: number; height: number; rotation: number };
  state: string;
  target: Vector;
};

export type LotusRect = { x: number; y: number; w: number; h: number };
type ContactHistory = { position: Vector; surface: number };

export class LotusFishCoupling {
  private history = new WeakMap<SwimmingFish, ContactHistory>();

  reset(fish?: SwimmingFish) {
    if (fish) this.history.delete(fish);
    else this.history = new WeakMap();
  }

  sample(fish: SwimmingFish, rect: LotusRect, deltaSeconds: number): LotusFish {
    const scaleX = Math.max(0.0001, rect.w / 1448);
    const scaleY = Math.max(0.0001, rect.h / 1086);
    const headOffset = fish.view.width * 0.3;
    const position = {
      x: (fish.position.x + Math.cos(fish.view.rotation) * headOffset - rect.x) / scaleX,
      y: (fish.position.y + Math.sin(fish.view.rotation) * headOffset - rect.y) / scaleY,
    };
    const distanceToFood = Math.hypot(fish.position.x - fish.target.x, fish.position.y - fish.target.y);
    const proximity = Math.max(0, Math.min(1, 2 - distanceToFood / Math.max(1, fish.view.width)));
    const desiredSurface = fish.state === "eating" ? 1 : fish.state === "seekFood" ? proximity * 0.65 : 0;
    const previous = this.history.get(fish) ?? { position, surface: 0 };
    const blend = 1 - Math.exp(-Math.max(0, Math.min(0.1, deltaSeconds)) * 8);
    const mixedSurface = previous.surface + (desiredSurface - previous.surface) * blend;
    const surface = desiredSurface === 0 && mixedSurface < 0.002 ? 0 : mixedSurface;
    this.history.set(fish, { position, surface });
    return {
      contactKey: fish,
      position,
      previousPosition: previous.position,
      previousSurface: previous.surface,
      surface,
      velocity: { x: fish.velocity.x / scaleX, y: fish.velocity.y / scaleY },
      radius: Math.max(3, fish.view.height * 0.2 / scaleY),
    };
  }
}

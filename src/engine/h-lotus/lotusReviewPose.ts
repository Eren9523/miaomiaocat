import type { Vector } from "./lotusPhysics";

type PoseView = { position: Vector & { set: (x: number, y: number) => void }; rotation: number };
export type ReviewFish = {
  position: Vector;
  velocity: Vector;
  target: Vector;
  state: string;
  view: PoseView;
  shadow: PoseView;
};

export function captureReviewFish(fish: ReviewFish) {
  return {
    position: { ...fish.position }, velocity: { ...fish.velocity }, target: { ...fish.target },
    state: fish.state, rotation: fish.view.rotation,
    shadowPosition: { x: fish.shadow.position.x, y: fish.shadow.position.y }, shadowRotation: fish.shadow.rotation,
  };
}

export function placeReviewFish(fish: ReviewFish, position: Vector, velocity: Vector, surface: boolean, original: ReturnType<typeof captureReviewFish>) {
  Object.assign(fish.position, position);
  Object.assign(fish.velocity, velocity);
  Object.assign(fish.target, position);
  fish.state = surface ? "eating" : "wander";
  fish.view.position.set(position.x, position.y);
  fish.view.rotation = Math.atan2(velocity.y, velocity.x);
  fish.shadow.position.set(position.x + original.shadowPosition.x - original.position.x, position.y + original.shadowPosition.y - original.position.y);
  fish.shadow.rotation = fish.view.rotation;
}

export function restoreReviewFish(fish: ReviewFish, original: ReturnType<typeof captureReviewFish>) {
  Object.assign(fish.position, original.position);
  Object.assign(fish.velocity, original.velocity);
  Object.assign(fish.target, original.target);
  fish.state = original.state;
  fish.view.position.set(fish.position.x, fish.position.y);
  fish.view.rotation = original.rotation;
  fish.shadow.position.set(original.shadowPosition.x, original.shadowPosition.y);
  fish.shadow.rotation = original.shadowRotation;
}

import type { Point } from "../accepted-h/fishBehavior";
import type { FloatingGrain } from "./foodPhysics";

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

export function integrateSwimVelocity(velocity: Point, target: Point, response: number, acceleration: number, deltaSeconds: number): Point {
  const blend = 1 - Math.exp(-Math.max(0, response) * Math.max(0, deltaSeconds));
  const change = { x: (target.x - velocity.x) * blend, y: (target.y - velocity.y) * blend };
  const magnitude = Math.hypot(change.x, change.y);
  const limit = Math.max(0, acceleration * deltaSeconds);
  const scale = magnitude > limit ? limit / magnitude : 1;
  return { x: velocity.x + change.x * scale, y: velocity.y + change.y * scale };
}

export function feedingSpeed(gap: number, headingError: number, bodyLength: number, cruiseSpeed: number) {
  const arrival = clamp(gap / Math.max(12, bodyLength * 0.9), 0, 1);
  const alignment = 0.08 + 0.92 * Math.pow(Math.max(0, Math.cos(headingError)), 2);
  return cruiseSpeed * (0.035 + arrival * 1.3) * alignment;
}

export function swimDrive(elapsed: number, phase: number, resting: boolean, feeding: boolean) {
  if (resting) return 0.035;
  if (feeding) return 0.8;
  const cycle = Math.sin(elapsed * 2.1 + phase);
  const pulse = clamp((cycle + 0.25) / 1.15, 0, 1);
  return 0.16 + 0.84 * pulse * pulse * (3 - 2 * pulse);
}

export function drawFoodTowardMouth(grain: FloatingGrain, mouth: Point, heading: Point, reach: number, openness: number, deltaSeconds: number) {
  if (grain.eaten || grain.expired || openness <= 0 || deltaSeconds <= 0) return false;
  const offset = { x: grain.position.x - mouth.x, y: grain.position.y - mouth.y };
  const distance = Math.hypot(offset.x, offset.y);
  if (distance > reach || distance < 0.001) return false;
  const forward = (offset.x * heading.x + offset.y * heading.y) / distance;
  if (forward < -0.2) return false;
  const influence = (1 - distance / reach) * clamp(openness, 0, 1);
  const blend = 1 - Math.exp(-deltaSeconds * 22 * influence);
  const speed = Math.min(50, distance * 14);
  grain.surfaceVelocity.x += (-offset.x / distance * speed - grain.surfaceVelocity.x) * blend;
  grain.surfaceVelocity.y += (-offset.y / distance * speed - grain.surfaceVelocity.y) * blend;
  return true;
}

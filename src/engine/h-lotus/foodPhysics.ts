import type { Point } from "../accepted-h/fishBehavior";

export type FloatingGrain = {
  position: Point;
  surfaceVelocity: Point;
  collisionRadius: number;
  eaten: boolean;
  expired?: boolean;
};

export function sweptGrainContact(previousGrain: Point, grain: Point, previousMouth: Point, mouth: Point, radius: number) {
  const startX = previousGrain.x - previousMouth.x;
  const startY = previousGrain.y - previousMouth.y;
  const travelX = grain.x - mouth.x - startX;
  const travelY = grain.y - mouth.y - startY;
  const squaredTravel = travelX * travelX + travelY * travelY;
  const progress = squaredTravel > 1e-10 ? Math.max(0, Math.min(1, -(startX * travelX + startY * travelY) / squaredTravel)) : 0;
  return Math.hypot(startX + travelX * progress, startY + travelY * progress) <= radius;
}

export function pushGrainsFromMouth(grains: readonly FloatingGrain[], previous: Point, mouth: Point, mouthRadius: number, deltaSeconds: number) {
  if (deltaSeconds <= 0) return 0;
  const mouthVelocity = { x: (mouth.x - previous.x) / deltaSeconds, y: (mouth.y - previous.y) / deltaSeconds };
  let contacts = 0;
  for (const grain of grains) {
    if (grain.eaten || grain.expired) continue;
    const radius = mouthRadius + grain.collisionRadius;
    if (!sweptGrainContact(grain.position, grain.position, previous, mouth, radius)) continue;
    const offsetX = grain.position.x - mouth.x;
    const offsetY = grain.position.y - mouth.y;
    const separation = Math.hypot(offsetX, offsetY);
    const normalX = separation > 0.0001 ? offsetX / separation : 1;
    const normalY = separation > 0.0001 ? offsetY / separation : 0;
    const penetration = Math.max(0, radius - separation);
    grain.position.x += normalX * penetration;
    grain.position.y += normalY * penetration;
    const closing = (mouthVelocity.x - grain.surfaceVelocity.x) * normalX + (mouthVelocity.y - grain.surfaceVelocity.y) * normalY;
    const impulse = Math.max(0, Math.min(24, closing * 0.7 + penetration * 5));
    grain.surfaceVelocity.x += normalX * impulse;
    grain.surfaceVelocity.y += normalY * impulse;
    const speed = Math.hypot(grain.surfaceVelocity.x, grain.surfaceVelocity.y);
    if (speed > 36) { grain.surfaceVelocity.x *= 36 / speed; grain.surfaceVelocity.y *= 36 / speed; }
    contacts++;
  }
  return contacts;
}

export function resolveGrainCollisions(grains: readonly FloatingGrain[]) {
  const cellSize = grains.reduce((size, grain) => Math.max(size, grain.collisionRadius * 2), 1);
  const cells = new Map<string, FloatingGrain[]>();
  let contacts = 0;
  for (const grain of grains) {
    if (grain.eaten || grain.expired) continue;
    const column = Math.floor(grain.position.x / cellSize);
    const row = Math.floor(grain.position.y / cellSize);
    for (let vertical = -1; vertical <= 1; vertical++) {
      for (let horizontal = -1; horizontal <= 1; horizontal++) {
        const neighbors = cells.get(`${column + horizontal}:${row + vertical}`) ?? [];
        for (const other of neighbors) {
          const offsetX = grain.position.x - other.position.x;
          const offsetY = grain.position.y - other.position.y;
          const distance = Math.hypot(offsetX, offsetY);
          const separation = grain.collisionRadius + other.collisionRadius;
          if (distance >= separation) continue;
          const normalX = distance > 1e-6 ? offsetX / distance : 1;
          const normalY = distance > 1e-6 ? offsetY / distance : 0;
          const correction = (separation - distance + 0.001) * 0.5;
          grain.position.x += normalX * correction;
          grain.position.y += normalY * correction;
          other.position.x -= normalX * correction;
          other.position.y -= normalY * correction;
          const closing = (grain.surfaceVelocity.x - other.surfaceVelocity.x) * normalX + (grain.surfaceVelocity.y - other.surfaceVelocity.y) * normalY;
          if (closing < 0) {
            const impulse = -closing * 0.6;
            grain.surfaceVelocity.x += normalX * impulse;
            grain.surfaceVelocity.y += normalY * impulse;
            other.surfaceVelocity.x -= normalX * impulse;
            other.surfaceVelocity.y -= normalY * impulse;
          }
          contacts++;
        }
      }
    }
    const key = `${Math.floor(grain.position.x / cellSize)}:${Math.floor(grain.position.y / cellSize)}`;
    const bucket = cells.get(key) ?? [];
    bucket.push(grain);
    cells.set(key, bucket);
  }
  return contacts;
}

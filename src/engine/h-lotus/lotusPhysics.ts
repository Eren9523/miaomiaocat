export type Vector = { x: number; y: number };
export type LotusBody = {
  id: string;
  anchor: Vector;
  radius: number;
  offset: Vector;
  velocity: Vector;
  angle: number;
  angularVelocity: number;
};
export type LotusFish = {
  contactKey?: object;
  position: Vector;
  previousPosition?: Vector;
  velocity: Vector;
  radius: number;
  surface: number;
  previousSurface?: number;
};
export type WaterSample = { x: number; y: number; height: number };

export const LOTUS_LIMITS = Object.freeze({
  offsetRadius: 0.06,
  angle: Math.PI / 90,
  spring: 330,
  damping: 7.2,
  step: 1 / 120,
  maxFrame: 0.1,
});

export function makeLotusBody(id: string, anchor: Vector, radius: number): LotusBody {
  return { id, anchor, radius, offset: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, angle: 0, angularVelocity: 0 };
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value));
}

export function getLotusStemRadius(body: Pick<LotusBody, "radius">) {
  return Math.max(3, body.radius * 0.14);
}

export function resolveLotusContact(body: LotusBody, fish: LotusFish) {
  const previous = fish.previousPosition ?? fish.position;
  const travelX = fish.position.x - previous.x;
  const travelY = fish.position.y - previous.y;
  const startX = previous.x - body.anchor.x;
  const startY = previous.y - body.anchor.y;
  const reach = getLotusStemRadius(body) + fish.radius;
  const travelSquared = travelX * travelX + travelY * travelY;
  let progress = 0;
  if (startX * startX + startY * startY > reach * reach) {
    if (travelSquared < 1e-12) return false;
    const projection = startX * travelX + startY * travelY;
    const discriminant = projection * projection - travelSquared * (startX * startX + startY * startY - reach * reach);
    if (discriminant < 0) return false;
    progress = (-projection - Math.sqrt(discriminant)) / travelSquared;
    if (progress < 0 || progress > 1) return false;
  }
  const differenceX = body.anchor.x - (previous.x + travelX * progress);
  const differenceY = body.anchor.y - (previous.y + travelY * progress);
  const distance = Math.hypot(differenceX, differenceY);
  const speed = Math.hypot(fish.velocity.x, fish.velocity.y);
  const normalX = distance > 0.001 ? differenceX / distance : fish.velocity.x / Math.max(speed, 0.001);
  const normalY = distance > 0.001 ? differenceY / distance : fish.velocity.y / Math.max(speed, 0.001);
  const closing = (fish.velocity.x - body.velocity.x) * normalX + (fish.velocity.y - body.velocity.y) * normalY;
  if (closing <= 0) return false;
  const impulse = Math.min(body.radius * 1.35, closing * 0.58);
  body.velocity.x += normalX * impulse;
  body.velocity.y += normalY * impulse;
  body.angularVelocity += clamp((normalX * fish.velocity.y - normalY * fish.velocity.x) / Math.max(speed, 1), 1) * 0.42;
  const reaction = impulse * 0.08;
  fish.velocity.x -= normalX * reaction;
  fish.velocity.y -= normalY * reaction;
  return impulse > 0;
}

export function stepLotus(body: LotusBody, deltaSeconds: number, water: WaterSample) {
  const forceX = clamp(water.x, 1) * body.radius * 22;
  const forceY = (clamp(water.y, 1) * 22 + clamp(water.height, 2) * 6) * body.radius;
  body.velocity.x += (forceX - body.offset.x * LOTUS_LIMITS.spring - body.velocity.x * LOTUS_LIMITS.damping) * deltaSeconds;
  body.velocity.y += (forceY - body.offset.y * LOTUS_LIMITS.spring - body.velocity.y * LOTUS_LIMITS.damping) * deltaSeconds;
  body.offset.x += body.velocity.x * deltaSeconds;
  body.offset.y += body.velocity.y * deltaSeconds;
  const displacement = Math.hypot(body.offset.x, body.offset.y);
  const maximum = body.radius * LOTUS_LIMITS.offsetRadius;
  if (displacement > maximum) {
    const normalX = body.offset.x / displacement;
    const normalY = body.offset.y / displacement;
    body.offset.x = normalX * maximum;
    body.offset.y = normalY * maximum;
    const outward = Math.max(0, body.velocity.x * normalX + body.velocity.y * normalY);
    body.velocity.x -= normalX * outward;
    body.velocity.y -= normalY * outward;
  }
  body.angularVelocity += (clamp(water.height, 1) * 3.6 - body.angle * 280 - body.angularVelocity * 7.8) * deltaSeconds;
  body.angle += body.angularVelocity * deltaSeconds;
  if (Math.abs(body.angle) > LOTUS_LIMITS.angle) {
    body.angle = clamp(body.angle, LOTUS_LIMITS.angle);
    body.angularVelocity = 0;
  }
}

export class LotusSimulation {
  private accumulator = 0;
  private readonly contacts = new WeakMap<LotusBody, WeakSet<object>>();
  contactSteps = 0;
  lastContactId: string | null = null;

  constructor(readonly bodies: LotusBody[]) {}

  update(deltaSeconds: number, fishes: LotusFish[], sample: (point: Vector) => WaterSample) {
    const duration = Math.max(0, Math.min(deltaSeconds, LOTUS_LIMITS.maxFrame));
    let sampleTime = LOTUS_LIMITS.step - this.accumulator;
    const proxies = fishes.map(fish => ({ ...fish, contactKey: fish.contactKey ?? fish, position: { ...(fish.previousPosition ?? fish.position) } }));
    this.accumulator += duration;
    while (this.accumulator + 1e-10 >= LOTUS_LIMITS.step) {
      const progress = duration > 0 ? Math.min(1, sampleTime / duration) : 1;
      proxies.forEach((proxy, index) => {
        const fish = fishes[index];
        const previous = fish.previousPosition ?? fish.position;
        proxy.previousPosition = { ...proxy.position };
        proxy.position.x = previous.x + (fish.position.x - previous.x) * progress;
        proxy.position.y = previous.y + (fish.position.y - previous.y) * progress;
        const previousSurface = fish.previousSurface ?? fish.surface;
        proxy.surface = previousSurface + (fish.surface - previousSurface) * progress;
      });
      for (const body of this.bodies) {
        let contacts = this.contacts.get(body);
        if (!contacts) {
          contacts = new WeakSet();
          this.contacts.set(body, contacts);
        }
        for (const fish of proxies) {
          const previous = fish.previousPosition ?? fish.position;
          if (Math.hypot(previous.x - body.anchor.x, previous.y - body.anchor.y) > getLotusStemRadius(body) + fish.radius + 1) contacts.delete(fish.contactKey);
          if (!contacts.has(fish.contactKey) && resolveLotusContact(body, fish)) {
            contacts.add(fish.contactKey);
            this.contactSteps++;
            this.lastContactId = body.id;
          }
        }
        stepLotus(body, LOTUS_LIMITS.step, sample(body.anchor));
      }
      this.accumulator -= LOTUS_LIMITS.step;
      sampleTime += LOTUS_LIMITS.step;
    }
  }
}

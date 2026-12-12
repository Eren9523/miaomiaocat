export type Point = {
  x: number;
  y: number;
};

export type PondBounds = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

export function distance(a: Point, b: Point) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;

  return Math.sqrt(dx * dx + dy * dy);
}

export function length(vector: Point) {
  return Math.sqrt(vector.x * vector.x + vector.y * vector.y);
}

export function normalize(vector: Point): Point {
  const currentLength = length(vector);

  if (currentLength <= 0.0001) {
    return { x: 1, y: 0 };
  }

  return {
    x: vector.x / currentLength,
    y: vector.y / currentLength,
  };
}

export function limitVector(vector: Point, maxLength: number): Point {
  const currentLength = length(vector);

  if (currentLength <= maxLength || currentLength <= 0.0001) {
    return vector;
  }

  const scale = maxLength / currentLength;

  return {
    x: vector.x * scale,
    y: vector.y * scale,
  };
}

export function lerp(current: number, target: number, amount: number) {
  return current + (target - current) * amount;
}

export function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export function randomPointInEllipse(bounds: PondBounds): Point {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random());

  return {
    x: bounds.cx + Math.cos(angle) * bounds.rx * radius,
    y: bounds.cy + Math.sin(angle) * bounds.ry * radius,
  };
}

export function isInsideEllipse(point: Point, bounds: PondBounds, padding = 0) {
  const rx = Math.max(12, bounds.rx - padding);
  const ry = Math.max(12, bounds.ry - padding);
  const nx = (point.x - bounds.cx) / rx;
  const ny = (point.y - bounds.cy) / ry;

  return nx * nx + ny * ny <= 1;
}

export function clampToEllipse(point: Point, bounds: PondBounds, padding = 0): Point {
  const rx = Math.max(12, bounds.rx - padding);
  const ry = Math.max(12, bounds.ry - padding);
  const dx = point.x - bounds.cx;
  const dy = point.y - bounds.cy;
  const value = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);

  if (value <= 1) {
    return point;
  }

  const scale = 1 / Math.sqrt(value);

  return {
    x: bounds.cx + dx * scale * 0.985,
    y: bounds.cy + dy * scale * 0.985,
  };
}

export function nudgeTowardInside(point: Point, bounds: PondBounds, amount = 0.08): Point {
  return {
    x: lerp(point.x, bounds.cx, amount),
    y: lerp(point.y, bounds.cy, amount),
  };
}

export function smoothAngle(current: number, target: number, amount: number) {
  let delta = target - current;

  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  return current + delta * amount;
}

/** Wrap an angle into the range [-PI, PI]. */
export function wrapAngle(angle: number) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Smooth inward steering force that grows as a point nears the elliptical
 * shoreline, so fish bank away before touching the edge (no hard-clamp jitter).
 * Returns a direction vector scaled by proximity, zeroed while comfortably
 * inside.
 */
export function ellipseEdgeForce(point: Point, bounds: PondBounds): Point {
  const nx = (point.x - bounds.cx) / bounds.rx;
  const ny = (point.y - bounds.cy) / bounds.ry;
  const r = Math.sqrt(nx * nx + ny * ny);
  const margin = 0.74;

  if (r < margin) {
    return { x: 0, y: 0 };
  }

  const strength = Math.min(1.6, (r - margin) / (1 - margin));
  const len = Math.max(0.0001, r);
  return { x: -(nx / len) * strength, y: -(ny / len) * strength };
}

import type { Point, PondBounds } from "./fishBehavior";

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getWishLeafOutletPull(position: Point, bounds: PondBounds, outlet: Point) {
  const dx = outlet.x - position.x;
  const dy = outlet.y - position.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const captureRadius = Math.max(62, Math.min(bounds.rx, bounds.ry) * 0.5);
  const capture = clamp(1 - distance / captureRadius, 0, 1);
  const lowerWater = clamp((position.y - (bounds.cy + bounds.ry * 0.08)) / (bounds.ry * 0.72), 0, 1);
  const strength = Math.pow(capture, 1.18) * 72 + lowerWater * lowerWater * 24;

  return {
    x: (dx / distance) * strength,
    y: (dy / distance) * strength,
    capture,
  };
}

export function shouldWishLeafExit(position: Point, bounds: PondBounds, outlet: Point) {
  const nx = (position.x - bounds.cx) / Math.max(1, bounds.rx);
  const ny = (position.y - bounds.cy) / Math.max(1, bounds.ry);
  const outletNx = (outlet.x - bounds.cx) / Math.max(1, bounds.rx);
  const outletNy = (outlet.y - bounds.cy) / Math.max(1, bounds.ry);
  const normalizedDistance = Math.hypot(nx - outletNx, ny - outletNy);
  const lowerOutletBand = ny > 0.58 && Math.abs(nx - outletNx) < 0.3;

  return normalizedDistance < 0.24 || lowerOutletBand;
}

export const DEFAULT_MAX_VISIBLE_WISH_LEAVES = 3;

export function getVisibleWishLeafCount(available: number, maxVisibleLeaves = DEFAULT_MAX_VISIBLE_WISH_LEAVES) {
  const cap = Math.max(0, Math.floor(maxVisibleLeaves));

  if (available <= 0 || cap <= 0) {
    return 0;
  }

  return Math.min(available, cap);
}

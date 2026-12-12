import type { Point, PondBounds } from "./fishBehavior";

export type FlowPathKind = "inlet" | "main" | "outlet" | "outflow";

export type FlowPathSample = Point & {
  angle: number;
  strength: number;
};

export class FlowField {
  readonly inlet: Point = { x: 0, y: 0 };
  readonly outlet: Point = { x: 0, y: 0 };

  setBounds(bounds: PondBounds) {
    this.inlet.x = bounds.cx;
    this.inlet.y = bounds.cy - bounds.ry * 0.92;
    this.outlet.x = bounds.cx + bounds.rx * 0.12;
    this.outlet.y = bounds.cy + bounds.ry * 0.94;
  }

  getVelocity(point: Point, bounds: PondBounds, elapsed: number): Point {
    const nx = (point.x - bounds.cx) / bounds.rx;
    const ny = (point.y - bounds.cy) / bounds.ry;
    const swirl = Math.sin(nx * 4.1 + elapsed * 0.75) + Math.cos(ny * 3.2 - elapsed * 0.55);
    const softVortex = Math.sin((nx - ny) * 2.4 + elapsed * 0.42);
    const inletPull = Math.max(0, 1 - Math.hypot(nx, ny + 0.92) * 1.35);
    const outletPull = Math.max(0, 1 - Math.hypot(nx - 0.12, ny - 0.94) * 1.6);
    const towardOutlet = {
      x: this.outlet.x - point.x,
      y: this.outlet.y - point.y,
    };
    const length = Math.max(1, Math.sqrt(towardOutlet.x * towardOutlet.x + towardOutlet.y * towardOutlet.y));

    return {
      x: (towardOutlet.x / length) * (18 + inletPull * 26 + outletPull * 10) + -ny * 12 + swirl * 5,
      y:
        (towardOutlet.y / length) * (14 + inletPull * 22 + outletPull * 8) +
        nx * 5 +
        softVortex * 4 +
        Math.cos(elapsed + nx * 2) * 3,
    };
  }

  getSurfacePhase(point: Point, bounds: PondBounds, elapsed: number) {
    const nx = (point.x - bounds.cx) / bounds.rx;
    const ny = (point.y - bounds.cy) / bounds.ry;

    return (
      Math.sin(nx * 8.5 + elapsed * 1.8) * 0.5 +
      Math.cos((ny - nx) * 6.2 - elapsed * 1.15) * 0.35 +
      Math.sin((nx + ny) * 10 + elapsed * 0.65) * 0.15
    );
  }

  samplePath(kind: FlowPathKind, bounds: PondBounds, progress: number, lane = 0, elapsed = 0): FlowPathSample {
    const t = wrap01(progress);
    const laneOffset = Math.max(-1, Math.min(1, lane));

    if (kind === "main") {
      return this.sampleMainCurrent(bounds, t, laneOffset, elapsed);
    }

    const dir = kind === "inlet" ? this.getInletDirection(bounds) : this.getOutletDirection(bounds);
    const normal = { x: -dir.y, y: dir.x };
    const width = Math.min(bounds.rx, bounds.ry);
    const side = laneOffset * width;

    if (kind === "inlet") {
      const start = {
        x: this.inlet.x + normal.x * side * 0.22 - dir.x * width * 0.12,
        y: this.inlet.y + normal.y * side * 0.22 - dir.y * width * 0.12,
      };
      const control = {
        x: this.inlet.x + normal.x * side * 0.12 + dir.x * width * 0.18,
        y: this.inlet.y + normal.y * side * 0.12 + dir.y * width * 0.18,
      };
      const end = {
        x: bounds.cx + normal.x * side * 0.15 - bounds.rx * 0.04,
        y: bounds.cy - bounds.ry * 0.32 + normal.y * side * 0.1,
      };

      return sampleQuadratic(start, control, end, easeInOut(t), 1.18);
    }

    if (kind === "outflow") {
      const start = {
        x: this.outlet.x - dir.x * width * 0.1 + normal.x * side * 0.18,
        y: this.outlet.y - dir.y * width * 0.1 + normal.y * side * 0.18,
      };
      const control = {
        x: this.outlet.x + dir.x * width * 0.12 + normal.x * side * 0.1,
        y: this.outlet.y + dir.y * width * 0.12 + normal.y * side * 0.1,
      };
      const end = {
        x: this.outlet.x + dir.x * width * 0.34 + normal.x * side * 0.08,
        y: this.outlet.y + dir.y * width * 0.34 + normal.y * side * 0.08,
      };

      return sampleQuadratic(start, control, end, easeInOut(t), 1.35);
    }

    const start = {
      x: bounds.cx + laneOffset * bounds.rx * 0.18,
      y: bounds.cy + bounds.ry * 0.34,
    };
    const control = {
      x: this.outlet.x - dir.x * width * 0.24 - laneOffset * bounds.rx * 0.04,
      y: this.outlet.y - dir.y * width * 0.24 - bounds.ry * 0.08,
    };
    const end = {
      x: this.outlet.x + normal.x * side * 0.1,
      y: this.outlet.y + normal.y * side * 0.1,
    };

    return sampleQuadratic(start, control, end, easeInOut(t), 1.12);
  }

  getInletDirection(bounds: PondBounds): Point {
    return normalize({
      x: bounds.cx - this.inlet.x,
      y: bounds.cy - bounds.ry * 0.18 - this.inlet.y,
    });
  }

  getOutletDirection(bounds: PondBounds): Point {
    return normalize({
      x: this.outlet.x - bounds.cx,
      y: this.outlet.y - bounds.cy,
    });
  }

  isInOutletCapture(point: Point, bounds: PondBounds) {
    const nx = (point.x - bounds.cx) / Math.max(1, bounds.rx);
    const ny = (point.y - bounds.cy) / Math.max(1, bounds.ry);
    const outletNx = (this.outlet.x - bounds.cx) / Math.max(1, bounds.rx);
    const outletNy = (this.outlet.y - bounds.cy) / Math.max(1, bounds.ry);

    return Math.hypot(nx - outletNx, ny - outletNy) < 0.26 || (ny > 0.62 && Math.abs(nx - outletNx) < 0.32);
  }

  private sampleMainCurrent(bounds: PondBounds, progress: number, lane: number, elapsed: number): FlowPathSample {
    const angle = progress * Math.PI * 2 + lane * 0.32 + elapsed * 0.025;
    const wobble = Math.sin(angle * 2.2 + elapsed * 0.4 + lane * 1.7);
    const rx = bounds.rx * (0.38 + lane * 0.05 + wobble * 0.018);
    const ry = bounds.ry * (0.34 - lane * 0.025 + wobble * 0.014);
    const x = bounds.cx + Math.cos(angle) * rx + Math.sin(angle * 0.7 + elapsed) * bounds.rx * 0.025;
    const y = bounds.cy + Math.sin(angle) * ry * 0.82 + Math.cos(angle * 0.9 - elapsed * 0.5) * bounds.ry * 0.018;
    const dx = -Math.sin(angle) * rx;
    const dy = Math.cos(angle) * ry * 0.82;

    return {
      x,
      y,
      angle: Math.atan2(dy, dx),
      strength: 0.78,
    };
  }
}

function normalize(vector: Point): Point {
  const length = Math.max(0.0001, Math.hypot(vector.x, vector.y));
  return {
    x: vector.x / length,
    y: vector.y / length,
  };
}

function wrap01(value: number) {
  return value - Math.floor(value);
}

function easeInOut(value: number) {
  return value * value * (3 - 2 * value);
}

function sampleQuadratic(start: Point, control: Point, end: Point, t: number, strength: number): FlowPathSample {
  const oneMinusT = 1 - t;
  const x = oneMinusT * oneMinusT * start.x + 2 * oneMinusT * t * control.x + t * t * end.x;
  const y = oneMinusT * oneMinusT * start.y + 2 * oneMinusT * t * control.y + t * t * end.y;
  const dx = 2 * oneMinusT * (control.x - start.x) + 2 * t * (end.x - control.x);
  const dy = 2 * oneMinusT * (control.y - start.y) + 2 * t * (end.y - control.y);

  return {
    x,
    y,
    angle: Math.atan2(dy, dx),
    strength,
  };
}

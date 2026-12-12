import { clampPondHeight, POND_HEIGHT } from "./pondHeight";

export const BASIN_VIEW_RAY = { x: 0, y: -0.065 } as const;
export const BASIN_LIGHT_RAY = { x: 0.024, y: 0.025 } as const;
export const BASIN_TRACE_STEPS = 10;
export const BASIN_MARCH_STEPS = 32;

type Point = { x: number; y: number };

export function traceBasin(surface: Point, ray: Point, sampleDepth: (point: Point) => number, height = 1) {
  const column = clampPondHeight(height);
  if (column === 0 || sampleDepth(surface) <= 0) return { ...surface, depth: 0 };
  let near = 0;
  let far = column;
  for (let step = 1; step <= BASIN_MARCH_STEPS; step++) {
    const travel = column * step / BASIN_MARCH_STEPS;
    const point = { x: surface.x + ray.x * travel, y: surface.y + ray.y * travel };
    if (travel >= sampleDepth(point) * column) { far = travel; break; }
    near = travel;
  }
  for (let step = 0; step < BASIN_TRACE_STEPS; step++) {
    const travel = (near + far) * 0.5;
    const point = { x: surface.x + ray.x * travel, y: surface.y + ray.y * travel };
    if (travel < sampleDepth(point) * column) near = travel;
    else far = travel;
  }
  const depth = (near + far) * 0.5;
  return { x: surface.x + ray.x * depth, y: surface.y + ray.y * depth, depth };
}

export function projectBasinShadow(surface: Point, sampleDepth: (point: Point) => number, height = 1) {
  const hit = traceBasin(surface, BASIN_LIGHT_RAY, sampleDepth, height);
  return { x: hit.x - BASIN_VIEW_RAY.x * hit.depth, y: hit.y - BASIN_VIEW_RAY.y * hit.depth, depth: hit.depth };
}

export const basinProjectionGLSL = `
uniform float uBasinHeight;
uniform float uLegacyDepth;
const vec2 basinViewRay = vec2(${BASIN_VIEW_RAY.x.toFixed(3)}, ${BASIN_VIEW_RAY.y.toFixed(3)});
const vec2 basinLightRay = vec2(${BASIN_LIGHT_RAY.x.toFixed(3)}, ${BASIN_LIGHT_RAY.y.toFixed(3)});
float basinDepthAt(vec2 point) {
  if (any(lessThan(point, vec2(0.0))) || any(greaterThan(point, vec2(1.0)))) return 0.0;
  return texture(uDepth, point).r;
}
vec3 basinHit(vec2 surface) {
  float column = uLegacyDepth > 0.5 ? 1.0 : clamp(uBasinHeight, 0.0, ${POND_HEIGHT.max.toFixed(1)});
  if (column <= 0.0 || basinDepthAt(surface) <= 0.0) return vec3(surface, 0.0);
  float near = 0.0;
  float far = column;
  if (uLegacyDepth < 0.5) {
    for (int step = 1; step <= ${BASIN_MARCH_STEPS}; step++) {
      float travel = column * float(step) / ${BASIN_MARCH_STEPS}.0;
      if (travel >= basinDepthAt(surface + basinViewRay * travel) * column) { far = travel; break; }
      near = travel;
    }
  }
  for (int step = 0; step < ${BASIN_TRACE_STEPS}; step++) {
    float travel = (near + far) * 0.5;
    if (travel < basinDepthAt(surface + basinViewRay * travel) * column) near = travel;
    else far = travel;
  }
  float depth = (near + far) * 0.5;
  return vec3(surface + basinViewRay * depth, depth);
}
`;

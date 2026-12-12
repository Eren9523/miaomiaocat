/** Optical and wave kernels adapted from ScottieFox/caustic-volume CAUSTIC//LITE.
 * Copyright (c) 2026 Scottie, MIT. Full notice: vendor/caustic-volume/LICENSE.
 * Changes: irregular opaque banks replace the glass box; procedural sand replaces
 * tiles; no duck, painted pool texture, glass-wall light or CPU ray-tracer fallback. */
import { HALF_DEPTH, HALF_WIDTH, WAVE_COUNT } from "./CausticWaves";
import { rippleCoefficients, RIPPLE_DAMPING } from "./CausticInteractions";

const f = (n: number) => Number.isInteger(n) ? n.toFixed(1) : String(n);
const extent = `vec2(${f(HALF_WIDTH)}, ${f(HALF_DEPTH)})`;

export const common = /* glsl */`
uniform sampler2D uSurf, uCaus, uMask, uTerrain;
uniform vec3 uLight, uLightCol, uAmb, uGlow;
uniform float uDepth, uCausticOn, uCausticStrength, uWaterVisible, uRefractionCheck;
const float PI = 3.14159265, IOR = 1.333;
const vec2 EXTENT = ${extent};
const vec3 ABSORB = vec3(1.5, 0.18, 0.12);
vec2 pondUv(vec2 p) { return p / (2.0 * EXTENT) + 0.5; }
vec4 terrain(vec2 p) { return texture2D(uTerrain, pondUv(p)); }
float shore(vec2 p) { return terrain(p).r; }
float wet(vec2 p) {
  vec2 uv = pondUv(p);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  return step(0.0, terrain(p).r);
}
float bedHeight(vec2 p) {
  vec4 t = terrain(p);
  return uDepth - mix(0.025, uDepth, t.g) + t.b * t.g;
}
vec3 bedNormal(vec2 p) {
  const float e = 0.006;
  return normalize(vec3(bedHeight(p - vec2(e, 0.0)) - bedHeight(p + vec2(e, 0.0)),
    2.0 * e, bedHeight(p - vec2(0.0, e)) - bedHeight(p + vec2(0.0, e))));
}
vec3 bedHit(vec3 p, vec3 d) {
  float lo = 0.0, hi = max(0.0, p.y / max(-d.y, 0.1));
  for (int i = 0; i < 12; i++) {
    float mid = 0.5 * (lo + hi);
    vec3 q = p + d * mid;
    if (q.y > bedHeight(q.xz)) lo = mid; else hi = mid;
  }
  return p + d * (0.5 * (lo + hi));
}
vec3 wave(vec2 p) { return texture2D(uSurf, pondUv(p)).xyz; }
vec3 normalOf(vec3 w) { return normalize(vec3(-w.y, 1.0, -w.z)); }
float fresnel(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), a = fract(p); a = a * a * (3.0 - 2.0 * a);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), a.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), a.x), a.y);
}
vec3 sky(vec3 d) {
  float s = max(dot(d, uLight), 0.0);
  vec3 c = mix(vec3(0.64, 0.77, 0.84), vec3(0.24, 0.48, 0.73), sqrt(clamp(d.y, 0.0, 1.0)));
  return c + uLightCol * (pow(s, 2400.0) * 2.4 + pow(s, 24.0) * 0.08);
}
vec3 sand(vec2 p) {
  // Quiet mineral variation, never a static caustic pattern.
  float broad = noise(p * 2.1), grain = noise(p * 65.0);
  vec3 c = mix(vec3(0.59, 0.66, 0.50), vec3(0.81, 0.78, 0.60), broad);
  vec3 stone = mix(vec3(0.34, 0.42, 0.36), vec3(0.72, 0.73, 0.60), noise(p * 8.5));
  c = mix(c, stone, terrain(p).a);
  return c * (0.975 + grain * 0.05);
}
vec3 floorColor(vec3 q) {
  #ifdef POND_FRAGMENT
  if (uRefractionCheck > 0.5) {
    vec2 grid = q.xz / 0.10;
    vec2 distanceToLine = abs(fract(grid - 0.5) - 0.5) / max(fwidth(grid), vec2(0.001));
    float line = 1.0 - smoothstep(0.65, 1.65, min(distanceToLine.x, distanceToLine.y));
    return mix(vec3(0.55, 0.65, 0.59), vec3(0.10, 0.20, 0.16), line);
  }
  #endif
  vec2 uv = pondUv(q.xz);
  vec3 normal = bedNormal(q.xz);
  vec3 caus = texture2D(uCaus, uv).rgb * normal.y;
  float depth = max(0.0, uDepth - bedHeight(q.xz));
  vec3 flatLight = exp(-ABSORB * depth / max(uLight.y, 0.3)) * max(dot(normal, uLight), 0.12) * 0.98;
  vec3 incoming = mix(flatLight, caus, uCausticOn * uCausticStrength);
  float contact = mix(0.78, 1.0, smoothstep(0.0, 0.07, shore(q.xz)));
  return sand(q.xz) / PI * (uLightCol * incoming + uAmb * exp(-ABSORB * depth * 1.5)) * contact;
}
vec3 water(vec3 p, vec3 d) {
  // Camera rays and photons hit the same sloping bed and raised pebbles.
  vec3 q = bedHit(p, d);
  vec3 T = exp(-ABSORB * length(q - p));
  return uGlow * (1.0 - T) + T * floorColor(q);
}
`;

export function causticShaders(simWidth: number, simHeight: number, causWidth: number, causHeight: number) {
  const coefficients = rippleCoefficients(simWidth, simHeight);
  const optical = `#define CAUSTIC_WIDTH ${f(causWidth)}\n#define CAUSTIC_HEIGHT ${f(causHeight)}\n` + common;
  const ripple = /* glsl */`
    uniform vec4 uDrops[8]; uniform float uDropPrevious[8]; uniform sampler2D uMask;
    float neighbour(vec2 uv, vec2 offset, float centre) {
      vec2 p = uv + offset;
      return texture2D(uMask, p).r < 0.5 ? centre : texture2D(heightmap, p).r;
    }
    void main() {
      vec2 cell = 1.0 / resolution.xy, uv = gl_FragCoord.xy * cell;
      if (texture2D(uMask, uv).r < 0.5) { gl_FragColor = vec4(0.0); return; }
      vec4 c = texture2D(heightmap, uv);
      float vertical = neighbour(uv, vec2(0.0, cell.y), c.r) + neighbour(uv, vec2(0.0, -cell.y), c.r) - 2.0 * c.r;
      float horizontal = neighbour(uv, vec2(cell.x, 0.0), c.r) + neighbour(uv, vec2(-cell.x, 0.0), c.r) - 2.0 * c.r;
      float diagonal = neighbour(uv, cell, c.r) + neighbour(uv, -cell, c.r)
        + neighbour(uv, vec2(cell.x, -cell.y), c.r) + neighbour(uv, vec2(-cell.x, cell.y), c.r) - 4.0 * c.r;
      float laplacian = vertical * ${f(coefficients.vertical)} + horizontal * ${f(coefficients.horizontal)}
        + (diagonal - 2.0 * (vertical + horizontal)) * ${f(Math.min(coefficients.horizontal, coefficients.vertical) / 6)};
      float h = c.r + (c.r - c.g) * ${f(RIPPLE_DAMPING)} + laplacian;
      float previous = c.r;
      vec2 p = (uv - 0.5) * (2.0 * ${extent});
      for (int i = 0; i < 8; i++) {
        vec2 q = (p - uDrops[i].xy) / uDrops[i].z;
        float squared = dot(q, q);
        float impulse = -uDrops[i].w * (1.0 - squared) * exp(-squared);
        h += impulse;
        previous += impulse * uDropPrevious[i];
      }
      gl_FragColor = vec4(h, previous, 0.0, 1.0);
    }`;
  const surface = /* glsl */`
    uniform float uTime, uRippleStrength, uRefractionCheck; uniform vec4 uW[${WAVE_COUNT}]; uniform float uA[${WAVE_COUNT}];
    uniform sampler2D uSim, uTerrain;
    void main() {
      vec2 uv = gl_FragCoord.xy / resolution.xy, e = 1.0 / resolution.xy;
      vec2 p = (uv - 0.5) * (2.0 * ${extent});
      vec3 w = vec3(0.0);
      for (int i = 0; i < ${WAVE_COUNT}; i++) {
        vec2 kd = uW[i].xy;
        float ph = dot(kd, p) - uW[i].z * uTime + uW[i].w;
        w += uA[i] * vec3(sin(ph), cos(ph) * kd);
      }
      w *= 1.0 - uRefractionCheck;
      float h = texture2D(uSim, uv).r;
      float hx = texture2D(uSim, uv + vec2(e.x, 0.0)).r - texture2D(uSim, uv - vec2(e.x, 0.0)).r;
      float hz = texture2D(uSim, uv + vec2(0.0, e.y)).r - texture2D(uSim, uv - vec2(0.0, e.y)).r;
      vec3 interaction = 0.001 * uRippleStrength * vec3(h, hx * ${f(simWidth / (4 * HALF_WIDTH))}, hz * ${f(simHeight / (4 * HALF_DEPTH))});
      w += interaction;
      // Reduce displacement at the waterline, including its spatial derivative.
      float s = clamp(texture2D(uTerrain, uv).r / 0.10, 0.0, 1.0);
      float fade = s * s * (3.0 - 2.0 * s), df = 6.0 * s * (1.0 - s) / 0.10;
      vec2 grad = vec2(texture2D(uTerrain, uv + vec2(e.x, 0.0)).r - texture2D(uTerrain, uv - vec2(e.x, 0.0)).r,
        texture2D(uTerrain, uv + vec2(0.0, e.y)).r - texture2D(uTerrain, uv - vec2(0.0, e.y)).r)
        * vec2(${f(simWidth / (4 * HALF_WIDTH))}, ${f(simHeight / (4 * HALF_DEPTH))});
      gl_FragColor = vec4(w.x * fade, w.yz * fade + w.x * df * grad, 1.0);
    }`;
  const photonVertex = optical + /* glsl */`
    varying vec2 vSurf; varying vec3 vI;
    void main() {
      vec3 w = wave(position.xz), P = vec3(position.x, uDepth + w.x, position.z), n = normalOf(w);
      vec3 Lin = -uLight;
      vec3 r = refract(Lin, n, 1.0 / IOR);
      vec3 F = bedHit(P, r);
      float t = length(F - P);
      vI = max(-Lin.y, 0.0) * (1.0 - fresnel(dot(-Lin, n))) * exp(-ABSORB * t);
      vSurf = position.xz;
      gl_Position = vec4(F.x / EXTENT.x, F.z / EXTENT.y, 0.0, 1.0);
    }`;
  const photonFragment = /* glsl */`
    uniform sampler2D uMask; varying vec2 vSurf; varying vec3 vI;
    void main() {
      vec2 origin = vSurf / (2.0 * ${extent}) + 0.5;
      vec2 target = gl_FragCoord.xy / vec2(${f(causWidth)}, ${f(causHeight)});
      if (texture2D(uMask, origin).r < 0.5 || texture2D(uMask, target).r < 0.5) discard;
      vec2 a = dFdx(vSurf), b = dFdy(vSurf);
      // Upstream area-ratio photon splatting: converging triangles brighten;
      // overlapping triangles add energy instead of scrolling a painted net.
      gl_FragColor = vec4(vI * min(abs(a.x * b.y - a.y * b.x) / ${
        (4 * HALF_WIDTH * HALF_DEPTH / (causWidth * causHeight)).toExponential(6)}, 40.0), 1.0);
    }`;
  const waterVertex = optical + /* glsl */`
    varying vec3 vPos;
    void main() {
      float h = uDepth + wave(position.xz).x;
      vPos = vec3(position.x, mix(bedHeight(position.xz), h, uWaterVisible), position.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
    }`;
  const waterFragment = `#define POND_FRAGMENT\nvarying vec3 vPos;\n` + optical + /* glsl */`
    void main() {
      float edge = shore(vPos.xz), aa = max(fwidth(edge), 0.0008);
      float coverage = smoothstep(-aa, aa, edge);
      if (coverage < 0.01) discard;
      // The overhead orthographic camera has parallel view rays.
      vec3 n = normalOf(wave(vPos.xz)), d = vec3(0.0, -1.0, 0.0);
      if (dot(d, n) > -0.02) n = normalize(n - d * (dot(d, n) + 0.02));
      float F = fresnel(-dot(d, n));
      vec3 col = F * sky(reflect(d, n)) + (1.0 - F) * water(vPos, refract(d, n, 1.0 / IOR));
      gl_FragColor = vec4(mix(floorColor(vec3(vPos.x, 0.0, vPos.z)), col, uWaterVisible), coverage);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  return { ripple, surface, photonVertex, photonFragment, waterVertex, waterFragment };
}

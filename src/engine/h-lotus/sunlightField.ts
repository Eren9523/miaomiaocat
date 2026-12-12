export const LIGHT_MAP_WIDTH = 1024;
export const LIGHT_MAP_HEIGHT = 768;
export const LIGHT_PATTERN_SCALE = [32, 24] as const;
export const SUNLIGHT_MOTION = { caustics: 0.56, clouds: 1.15 } as const;

export type SunWeather = "clouds" | "clear" | "overcast";

export const LIGHT_LENSES = Array.from({ length: 18 }, (_, index) => {
  const frequency = 2.6 * 2.1 ** (index / 17);
  const direction = index * 2.399963 + Math.sin(index * 7.31) * 0.28;
  return {
    horizontal: Math.cos(direction) * frequency,
    vertical: Math.sin(direction) * frequency,
    amplitude: 0.44 / (frequency * frequency),
    speed: 0.7 + (index % 7) * 0.13,
    phase: (index * 2.71828) % (Math.PI * 2),
  };
});

export function makeLightGrid(columns = 384, rows = 288) {
  const positions = new Float32Array((columns + 1) * (rows + 1) * 2);
  const uvs = new Float32Array(positions.length);
  const indices = new Uint32Array(columns * rows * 6);
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const offset = (row * (columns + 1) + column) * 2;
      const horizontal = column / columns * 1.16 - 0.08;
      const vertical = row / rows * 1.16 - 0.08;
      positions[offset] = horizontal * LIGHT_MAP_WIDTH;
      positions[offset + 1] = vertical * LIGHT_MAP_HEIGHT;
      uvs[offset] = horizontal;
      uvs[offset + 1] = vertical;
      if (row === rows || column === columns) continue;
      const first = row * (columns + 1) + column;
      indices.set([first, first + 1, first + columns + 1, first + 1, first + columns + 2, first + columns + 1], (row * columns + column) * 6);
    }
  }
  return { positions, uvs, indices };
}

export const sunlightCloudGLSL = `
float cloudHash(vec2 point) {
  vec3 hashed = fract(vec3(point.xyx) * 0.1031);
  hashed += dot(hashed, hashed.yzx + 33.33);
  return fract((hashed.x + hashed.y) * hashed.z);
}
float cloudNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 weight = fract(point);
  weight = weight * weight * (3.0 - 2.0 * weight);
  return mix(mix(cloudHash(cell), cloudHash(cell + vec2(1.0, 0.0)), weight.x),
             mix(cloudHash(cell + vec2(0.0, 1.0)), cloudHash(cell + 1.0), weight.x), weight.y);
}
float sunlightAt(vec2 point, float elapsed, float weather) {
  if (weather > 1.5) return 0.0;
  if (weather > 0.5) return 1.0;
  float time = elapsed * ${SUNLIGHT_MOTION.clouds.toFixed(2)};
  vec2 cloud = point * vec2(5.2, 3.9) + vec2(5.7, 9.2) + time * vec2(-0.026, 0.011);
  vec2 curl = vec2(cloudNoise(cloud * 0.55 + time * 0.002), cloudNoise(cloud * 0.55 + 11.8 + time * 0.002));
  cloud += (curl - 0.5) * 0.52;
  mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
  float coverage = cloudNoise(cloud) * 0.54;
  cloud = turn * cloud * 2.03 + 7.1;
  coverage += cloudNoise(cloud) * 0.27;
  cloud = turn * cloud * 2.03 + 7.1;
  coverage += cloudNoise(cloud) * 0.13;
  cloud = turn * cloud * 2.03 + 7.1;
  coverage += cloudNoise(cloud) * 0.06;
  float opticalDepth = smoothstep(0.38, 0.67, coverage);
  float transmission = exp(-opticalDepth * 3.2);
  return smoothstep(0.055, 0.88, transmission);
}`;

export const sunlightBedGLSL = `
vec3 bedRadiance(vec3 albedo, float sunMask, vec2 focusedLight) {
  vec3 ambient = vec3(0.30, 0.43, 0.49);
  vec3 directSun = vec3(1.43, 1.30, 1.13);
  vec3 transmittedSun = vec3(1.08, 1.04, 0.98);
  vec3 waterFill = vec3(0.74, 1.03, 1.09);
  vec3 irradiance = ambient + sunMask * (directSun + transmittedSun * focusedLight.x + waterFill * focusedLight.y);
  return pow(max(albedo, vec3(0.0)), vec3(2.2)) * irradiance;
}
vec3 illuminateBed(vec3 albedo, float sunMask, vec2 focusedLight) {
  vec3 radiance = bedRadiance(albedo, sunMask, focusedLight);
  return pow(vec3(1.0) - exp(-radiance), vec3(1.0 / 2.2));
}`;

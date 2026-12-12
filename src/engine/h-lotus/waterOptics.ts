export const OPTICAL_DEPTH = { min: 0, max: 2, step: 0.05, initial: 0.75 } as const;
export const SUN_FOCUS = { min: 0, max: 2.5, step: 0.05, initial: 1 } as const;
export const OPTICS_STORAGE = "pond-h-lotus-optical-v16";
export const OPTICAL_ABSORPTION = [0.42, 0.16, 0.105] as const;
export type WaterOptics = { depth: number; focus: number };

function bounded(value: unknown, range: { min: number; max: number; initial: number }) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(range.min, Math.min(range.max, value)) : range.initial;
}

export function normalizeOptics(value: Partial<WaterOptics> = {}): WaterOptics {
  return { depth: bounded(value.depth, OPTICAL_DEPTH), focus: bounded(value.focus, SUN_FOCUS) };
}

export function readOptics(storage: Pick<Storage, "getItem">): WaterOptics {
  try {
    const value: unknown = JSON.parse(storage.getItem(OPTICS_STORAGE) ?? "{}");
    return normalizeOptics(value && typeof value === "object" ? value : {});
  } catch {
    return normalizeOptics();
  }
}

export function saveOptics(storage: Pick<Storage, "setItem">, value: WaterOptics) {
  try { storage.setItem(OPTICS_STORAGE, JSON.stringify(normalizeOptics(value))); } catch { return; }
}

export function opticalTransmission(distance: number) {
  const path = bounded(distance, OPTICAL_DEPTH);
  return OPTICAL_ABSORPTION.map(coefficient => Math.exp(-coefficient * path));
}

export function opticalRadiance(albedo: readonly number[], distance: number, sunlight: number, focused: number) {
  const linear = albedo.map(channel => Math.max(0, channel) ** 2.2);
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  const mineral = [1.10, 1.03, 0.90];
  const ambient = [0.40, 0.49, 0.55];
  const direct = [1.55, 1.48, 1.33];
  const concentrated = [1.10, 1.07, 1.0];
  const water = [0.018, 0.065, 0.07];
  const path = bounded(distance, OPTICAL_DEPTH);
  const sun = Math.max(0, Math.min(1, sunlight));
  return linear.map((channel, index) => {
    const material = channel * 0.75 + luminance * mineral[index] * 0.25;
    const coefficient = OPTICAL_ABSORPTION[index];
    const viewTransmission = Math.exp(-coefficient * path);
    const incident = ambient[index] * Math.exp(-coefficient * path * 0.65)
      + sun * (direct[index] + concentrated[index] * Math.max(0, focused)) * Math.exp(-coefficient * path / 0.9);
    return material * incident * viewTransmission + water[index] * (0.55 + 0.45 * sun) * (1 - viewTransmission);
  });
}

export const waterOpticsGLSL = `
vec3 opticalBedRadiance(vec3 albedo, float distance, float sunMask, float focusEnergy) {
  vec3 linearBed = pow(max(albedo, vec3(0.0)), vec3(2.2));
  float luminance = dot(linearBed, vec3(0.2126, 0.7152, 0.0722));
  vec3 material = mix(linearBed, luminance * vec3(1.10, 1.03, 0.90), 0.25);
  vec3 absorption = vec3(${OPTICAL_ABSORPTION.join(", ")});
  vec3 transmission = exp(-absorption * distance);
  vec3 incoming = vec3(0.40, 0.49, 0.55) * exp(-absorption * distance * 0.65)
    + sunMask * (vec3(1.55, 1.48, 1.33) + vec3(1.10, 1.07, 1.0) * focusEnergy)
      * exp(-absorption * distance / 0.9);
  vec3 water = vec3(0.018, 0.065, 0.07) * (0.55 + 0.45 * sunMask);
  return material * incoming * transmission + water * (vec3(1.0) - transmission);
}
vec3 displayWaterRadiance(vec3 radiance) {
  return pow(vec3(1.0) - exp(-max(radiance, vec3(0.0))), vec3(1.0 / 2.2));
}`;

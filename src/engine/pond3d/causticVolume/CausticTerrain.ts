import type { CausticPondBoundary } from "./CausticPondBoundary";

export const CAUSTIC_DEFAULTS = { depth: 0.62, wind: 1, sun: 225 } as const;
export type CausticTerrain = { width: number; height: number; data: Float32Array; sample: (x: number, z: number, channel?: number) => number };

/** Geometry data only: signed shore distance, depth fraction, pebble height,
 * pebble coverage. There are deliberately no painted lighting patterns. */
export function createCausticTerrain(boundary: CausticPondBoundary): CausticTerrain {
  const { width, height, inside, distance } = boundary;
  const data = new Float32Array(width * height * 4);
  const signed = new Float32Array(width * height), horizontal = new Float32Array(width * height);
  const halfCell = 2 / width;
  for (let i = 0; i < signed.length; i++) signed[i] = (inside[i] ? 1 : -1) * (distance[i] + halfCell);
  // One texel reconstruction smooths pixel stair steps without redesigning the outline.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    horizontal[i] = (signed[y * width + Math.max(0, x - 1)] + 2 * signed[i] + signed[y * width + Math.min(width - 1, x + 1)]) / 4;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    const s = (horizontal[Math.max(0, y - 1) * width + x] + 2 * horizontal[i] + horizontal[Math.min(height - 1, y + 1) * width + x]) / 4;
    const t = Math.max(0, Math.min(1, s / 0.60));
    data[i * 4] = s;
    data[i * 4 + 1] = t * t * (3 - 2 * t);
  }
  // Bathymetry needs a broader reconstruction than the shoreline itself.
  // Otherwise every little outline notch produces a radial crease in the bed.
  let depths = Float32Array.from(signed, (_, i) => data[i * 4 + 1]);
  const radius = Math.max(1, Math.round(width * 0.009));
  for (let pass = 0; pass < 3; pass++) {
    const across = new Float32Array(width * height), down = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += depths[y * width + Math.max(0, x)];
      for (let x = 0; x < width; x++) {
        across[y * width + x] = sum / (2 * radius + 1);
        sum += depths[y * width + Math.min(width - 1, x + radius + 1)] - depths[y * width + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += across[Math.max(0, y) * width + x];
      for (let y = 0; y < height; y++) {
        down[y * width + x] = sum / (2 * radius + 1);
        sum += across[Math.min(height - 1, y + radius + 1) * width + x] - across[Math.max(0, y - radius) * width + x];
      }
    }
    depths = down;
  }
  for (let i = 0; i < signed.length; i++) {
    const t = Math.max(0, Math.min(1, data[i * 4] / 0.025));
    data[i * 4 + 1] = depths[i] * t * t * (3 - 2 * t);
  }
  const sample = (x: number, z: number, channel = 0) => {
    const fx = Math.max(0, Math.min(width - 1, (x / 4 + 0.5) * width - 0.5));
    const fy = Math.max(0, Math.min(height - 1, (z / 3 + 0.5) * height - 0.5));
    const ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
    const at = (a: number, b: number) => data[(Math.min(height - 1, b) * width + Math.min(width - 1, a)) * 4 + channel];
    return (at(ix, iy) * (1 - ax) + at(ix + 1, iy) * ax) * (1 - ay) +
      (at(ix, iy + 1) * (1 - ax) + at(ix + 1, iy + 1) * ax) * ay;
  };
  let seed = 12457;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 115; n++) {
    let x = 0, z = 0, valid = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      x = (random() - 0.5) * 3.6; z = (random() - 0.5) * 2.7;
      const shore = sample(x, z);
      if (shore > 0.035 && (shore < 0.34 || (n % 5 === 0 && shore < 0.65))) { valid = true; break; }
    }
    if (!valid) continue;
    const radius = n < 55 ? 0.038 + random() * 0.09 : 0.009 + random() * 0.022;
    const rz = radius * (0.55 + random() * 0.5), angle = random() * Math.PI;
    const rise = radius * (0.22 + random() * 0.22), cos = Math.cos(angle), sin = Math.sin(angle);
    const x0 = Math.max(0, Math.floor((x - radius + 2) / 4 * width));
    const x1 = Math.min(width - 1, Math.ceil((x + radius + 2) / 4 * width));
    const y0 = Math.max(0, Math.floor((z - radius + 1.5) / 3 * height));
    const y1 = Math.min(height - 1, Math.ceil((z + radius + 1.5) / 3 * height));
    for (let y = y0; y <= y1; y++) for (let col = x0; col <= x1; col++) {
      const dx = (col + 0.5) / width * 4 - 2 - x, dz = (y + 0.5) / height * 3 - 1.5 - z;
      const qx = (dx * cos + dz * sin) / radius, qz = (-dx * sin + dz * cos) / rz;
      const q = qx * qx + qz * qz;
      if (q >= 1) continue;
      const i = (y * width + col) * 4;
      if (data[i] <= 0) continue;
      const dome = (1 - q) ** 0.75;
      data[i + 2] = Math.max(data[i + 2], rise * dome);
      data[i + 3] = Math.max(data[i + 3], Math.min(1, (1 - q) * 9));
    }
  }
  return { width, height, data, sample };
}

/** CPU counterpart of the shared shader terrain, used for geometric tests. */
export function causticBedHeight(terrain: CausticTerrain, x: number, z: number, depth: number) {
  const fraction = terrain.sample(x, z, 1);
  return depth - (0.025 + (depth - 0.025) * fraction) + terrain.sample(x, z, 2) * fraction;
}

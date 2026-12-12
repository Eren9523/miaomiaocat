export const WATER_ABSORPTION = [0.20, 0.135, 0.11] as const;
export const WATER_OPTICAL_PATH = 1.4;
export const CLEAR_WATER_OPTICAL_PATH = 0.35;

export function waterTransmittance(depth: number) {
  const path = Math.max(0, Math.min(1, depth)) * WATER_OPTICAL_PATH;
  return WATER_ABSORPTION.map(absorption => Math.exp(-absorption * path));
}

export function makePondDepthMap(mask: Uint8ClampedArray, width: number, height: number, maxSize = 384) {
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const columns = Math.max(2, Math.round(width * scale));
  const rows = Math.max(2, Math.round(height * scale));
  const wet = new Uint8Array(columns * rows);
  const distance = new Float32Array(columns * rows);
  const diagonal = Math.SQRT2;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const sourceX = Math.min(width - 1, Math.floor((column + 0.5) / columns * width));
      const sourceY = Math.min(height - 1, Math.floor((row + 0.5) / rows * height));
      const index = row * columns + column;
      wet[index] = Number(mask[(sourceY * width + sourceX) * 4 + 3] > 96);
      distance[index] = wet[index] ? (column === 0 || row === 0 || column === columns - 1 || row === rows - 1 ? 1 : Infinity) : 0;
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      if (column > 0) distance[index] = Math.min(distance[index], distance[index - 1] + 1);
      if (row > 0) {
        distance[index] = Math.min(distance[index], distance[index - columns] + 1);
        if (column > 0) distance[index] = Math.min(distance[index], distance[index - columns - 1] + diagonal);
        if (column < columns - 1) distance[index] = Math.min(distance[index], distance[index - columns + 1] + diagonal);
      }
    }
  }
  for (let row = rows - 1; row >= 0; row--) {
    for (let column = columns - 1; column >= 0; column--) {
      const index = row * columns + column;
      if (column < columns - 1) distance[index] = Math.min(distance[index], distance[index + 1] + 1);
      if (row < rows - 1) {
        distance[index] = Math.min(distance[index], distance[index + columns] + 1);
        if (column > 0) distance[index] = Math.min(distance[index], distance[index + columns - 1] + diagonal);
        if (column < columns - 1) distance[index] = Math.min(distance[index], distance[index + columns + 1] + diagonal);
      }
    }
  }
  const pixels = new Uint8ClampedArray(columns * rows * 4);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      if (!wet[index]) continue;
      const shore = distance[index] / Math.min(columns, rows);
      const slope = Math.max(0, Math.min(1, (shore - 0.012) / 0.16));
      const basin = 0.92 + Math.sin(column / columns * 5.2 + row / rows * 2.4) * 0.05;
      const depth = 0.018 + 0.982 * slope * slope * (3 - 2 * slope) * basin;
      pixels[index * 4] = pixels[index * 4 + 1] = pixels[index * 4 + 2] = Math.round(depth * 255);
      pixels[index * 4 + 3] = 255;
    }
  }
  return { width: columns, height: rows, pixels };
}

export const pondDepthGLSL = `
vec3 transmitPondLight(vec3 bedLight, float depth, float sunlight, float slopeLight, float opticalPath) {
  vec3 transmission = exp(-vec3(${WATER_ABSORPTION.join(", ")}) * depth * opticalPath);
  vec3 waterLight = vec3(0.025, 0.055, 0.05) * (0.4 + 0.6 * sunlight);
  vec3 radiance = bedLight * transmission * slopeLight + waterLight * (vec3(1.0) - transmission);
  return pow(vec3(1.0) - exp(-max(radiance, vec3(0.0))), vec3(1.0 / 2.2));
}`;

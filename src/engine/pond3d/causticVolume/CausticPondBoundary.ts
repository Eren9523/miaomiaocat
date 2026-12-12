import { HALF_DEPTH, HALF_WIDTH } from "./CausticWaves";

export type CausticPondBoundary = {
  width: number; height: number; inside: Uint8Array; distance: Float32Array;
  contains: (x: number, z: number) => boolean;
};

/** Reuse geometry only, never colour/caustics from the old pond illustration.
 * Disconnected green corners in the authoring mask are not part of the pond. */
export function createCausticPondBoundary(pixels: Uint8ClampedArray, width: number, height: number): CausticPondBoundary {
  const count = width * height;
  const inside = new Uint8Array(count), visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let largest: number[] = [];
  const wet = (i: number) => pixels[i * 4 + 3] > 12 && pixels[i * 4 + 1] > 130 &&
    pixels[i * 4 + 1] > pixels[i * 4] * 1.45 && pixels[i * 4 + 1] > pixels[i * 4 + 2] * 1.45;
  for (let start = 0; start < count; start++) {
    if (visited[start] || !wet(start)) continue;
    let head = 0, tail = 1; queue[0] = start; visited[start] = 1;
    const component: number[] = [];
    while (head < tail) {
      const i = queue[head++], x = i % width, y = Math.floor(i / width);
      component.push(i);
      for (const n of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1,
        y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]) {
        if (n >= 0 && !visited[n] && wet(n)) { visited[n] = 1; queue[tail++] = n; }
      }
    }
    if (component.length > largest.length) largest = component;
  }
  if (!largest.length) throw new Error("水域轮廓为空，无法创建水池。");
  for (const i of largest) inside[i] = 1;
  // The original fish mask excludes both spillways. Registered capsules add
  // those channels; their placement uses the original 1448×1086 artboard.
  const channels = [
    [0.235, 0.115, 0.258, 0.195, 0.028],
    [0.75, 0.785, 0.766, 0.925, 0.042],
  ];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width, v = (y + 0.5) / height;
    for (const [ax, ay, bx, by, radius] of channels) {
      const dx = (bx - ax) * 4, dy = (by - ay) * 3;
      const qx = (u - ax) * 4, qy = (v - ay) * 3;
      const t = Math.max(0, Math.min(1, (qx * dx + qy * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(qx - dx * t, qy - dy * t) < radius * 4) inside[y * width + x] = 1;
    }
  }
  // Chamfer distance: metre-scaled, used for bank geometry and shoreline fade.
  const distance = new Float32Array(count).fill(100);
  const cellX = 2 * HALF_WIDTH / width, cellY = 2 * HALF_DEPTH / height;
  const diagonal = Math.hypot(cellX, cellY);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    // Only a wet/dry transition is a shoreline. An empty artboard edge must
    // not seed a second rectangular bank outside the actual pond.
    if ((x > 0 && inside[i] !== inside[i - 1]) ||
      (x < width - 1 && inside[i] !== inside[i + 1]) ||
      (y > 0 && inside[i] !== inside[i - width]) ||
      (y < height - 1 && inside[i] !== inside[i + width]) ||
      (inside[i] && (x === 0 || y === 0 || x === width - 1 || y === height - 1))) distance[i] = 0;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    distance[i] = Math.min(distance[i], x > 0 ? distance[i - 1] + cellX : 100,
      y > 0 ? distance[i - width] + cellY : 100,
      x > 0 && y > 0 ? distance[i - width - 1] + diagonal : 100,
      x < width - 1 && y > 0 ? distance[i - width + 1] + diagonal : 100);
  }
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
    const i = y * width + x;
    distance[i] = Math.min(distance[i], x < width - 1 ? distance[i + 1] + cellX : 100,
      y < height - 1 ? distance[i + width] + cellY : 100,
      x < width - 1 && y < height - 1 ? distance[i + width + 1] + diagonal : 100,
      x > 0 && y < height - 1 ? distance[i + width - 1] + diagonal : 100);
  }
  const contains = (x: number, z: number) => {
    const u = x / (2 * HALF_WIDTH) + 0.5, v = z / (2 * HALF_DEPTH) + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    return inside[Math.floor(v * height) * width + Math.floor(u * width)] === 1;
  };
  return { width, height, inside, distance, contains };
}

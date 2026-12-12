export type WaterRect = { x: number; y: number; w: number; h: number };

export function isOutletWaterPixel(horizontal: number, vertical: number, red: number, green: number, blue: number, alpha: number) {
  return horizontal > 0.67 && horizontal < 0.85 && vertical > 0.76 && vertical < 0.99
    && alpha > 32 && green - red > 8 && blue - red > 3;
}

export function makeWaterDomainPixels(primary: Uint8ClampedArray, artwork: Uint8ClampedArray, width: number, height: number) {
  const mask = new Uint8ClampedArray(primary.length);
  const visited = new Uint8Array(width * height);
  const candidates = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let length = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const offset = (row * width + column) * 4;
      const outlet = isOutletWaterPixel(column / width, row / height, artwork[offset], artwork[offset + 1], artwork[offset + 2], artwork[offset + 3]);
      const index = row * width + column;
      candidates[index] = Number(artwork[offset + 3] > 12 && artwork[offset + 1] - artwork[offset] > 6 && artwork[offset + 2] - artwork[offset] > 1);
      if (primary[offset + 3] > 96 || outlet) {
        queue[length++] = index;
        visited[index] = 1;
      }
      mask[offset] = mask[offset + 1] = mask[offset + 2] = 255;
    }
  }
  for (let head = 0; head < length; head++) {
    const index = queue[head];
    const column = index % width;
    const neighbors = [column > 0 ? index - 1 : -1, column + 1 < width ? index + 1 : -1, index - width, index + width];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || neighbor >= visited.length || visited[neighbor] || !candidates[neighbor]) continue;
      visited[neighbor] = 1;
      queue[length++] = neighbor;
    }
  }
  for (let index = 0; index < visited.length; index++) {
    const offset = index * 4;
    mask[offset + 3] = visited[index] ? Math.max(primary[offset + 3], artwork[offset + 3]) : 0;
  }
  return mask;
}

export class WaterDomainSampler {
  rect: WaterRect = { x: 0, y: 0, w: 1, h: 1 };

  constructor(readonly pixels: Uint8ClampedArray, readonly width: number, readonly height: number) {}

  attenuationAt(point: { x: number; y: number }) {
    const horizontal = (point.x - this.rect.x) / this.rect.w;
    const vertical = (point.y - this.rect.y) / this.rect.h;
    if (horizontal <= 0.67 || horizontal >= 0.85) return 1;
    const fade = Math.max(0, Math.min(1, (vertical - 0.89) / 0.09));
    return 1 - fade * fade * (3 - 2 * fade) * 0.32;
  }

  contains(point: { x: number; y: number }) {
    const column = Math.floor((point.x - this.rect.x) / this.rect.w * this.width);
    const row = Math.floor((point.y - this.rect.y) / this.rect.h * this.height);
    if (column < 0 || row < 0 || column >= this.width || row >= this.height) return false;
    return this.pixels[(row * this.width + column) * 4 + 3] > 96;
  }
}

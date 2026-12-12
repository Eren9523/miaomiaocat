export function ridgeAt(horizontal, vertical, seed, cells = 8) {
  const random = (column, row, offset) => {
    const value = Math.sin(column * 127.1 + row * 311.7 + offset * 43.17) * 43758.5453;
    return value - Math.floor(value);
  };
  const column = Math.floor(horizontal), row = Math.floor(vertical);
  let nearest = Infinity, second = Infinity;
  for (let across = -1; across <= 1; across++) for (let down = -1; down <= 1; down++) {
    const sampleColumn = column + across, sampleRow = row + down;
    const wrappedColumn = ((sampleColumn % cells) + cells) % cells;
    const wrappedRow = ((sampleRow % cells) + cells) % cells;
    const deltaX = sampleColumn + random(wrappedColumn, wrappedRow, seed) - horizontal;
    const deltaY = sampleRow + random(wrappedColumn, wrappedRow, seed + 5) - vertical;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance < nearest) { second = nearest; nearest = distance; }
    else if (distance < second) second = distance;
  }
  return Math.pow(Math.max(0, 1 - Math.min(1, (second - nearest) / 0.38)), 2.2);
}

export function makeLightPixels(size = 512) {
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const horizontal = (column + 0.5) / size * 8, vertical = (row + 0.5) / size * 8;
    const index = (row * size + column) * 4;
    pixels[index] = Math.round(ridgeAt(horizontal, vertical, 12.4) * 255);
    pixels[index + 1] = Math.round(ridgeAt(horizontal, vertical, 39.8) * 255);
    pixels[index + 3] = 255;
  }
  return pixels;
}

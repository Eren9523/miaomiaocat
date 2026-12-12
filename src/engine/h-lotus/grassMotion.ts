export function grassBend(elapsed: number, phase: number, heightAboveRoot: number, height: number) {
  const reach = Math.max(0, Math.min(1, heightAboveRoot / Math.max(1, height)));
  const breeze = Math.sin(elapsed * 1.25 + phase) * 0.6 + Math.sin(elapsed * 2.17 + phase * 1.8) * 0.22;
  const gust = 0.65 + 0.35 * Math.sin(elapsed * 0.31 + phase * 0.2);
  return height * 0.065 * reach * reach * breeze * gust;
}

/** Render cadence independent of the simulation. Preserve sub-frame remainder
 * on 90/144/165 Hz panels; return actual elapsed render time, not the target. */
export class PondFrameClock {
  private previous = 0;
  private lastRender: number | null = null;
  private remainder = 0;

  reset(now: number) { this.previous = now; this.lastRender = null; this.remainder = 0; }

  tick(now: number, fps: 30 | 60, force = false): number | null {
    this.remainder += Math.max(0, Math.min(100, now - this.previous));
    this.previous = now;
    const interval = 1000 / fps;
    if (this.remainder < interval - .1 && !force) return null;
    const elapsed = this.lastRender === null ? this.remainder : Math.max(0, now - this.lastRender);
    this.lastRender = now;
    this.remainder = this.remainder >= interval - .1 ? Math.max(0, this.remainder - interval) : 0;
    this.remainder = Math.min(this.remainder, interval);
    return elapsed;
  }
}

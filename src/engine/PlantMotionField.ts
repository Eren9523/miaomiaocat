export type PlantMotionSample = {
  windX: number;
  windY: number;
  waterX: number;
  waterY: number;
  gust: number;
  flutter: number;
};

const TAU = Math.PI * 2;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function hash01(x: number, y: number, seed: number) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Coherent, directional breeze with occasional gusts.
 *
 * Unlike a per-position swirl, the wind blows in ONE slowly-drifting direction
 * across the whole scene, so every plant leans the same way. A gust is a broad
 * front that travels *along* the wind (phase = distance-along-wind − time), so a
 * gust visibly sweeps across the pond — one row of grass bends, then the next.
 * On top sits a gentle always-on breeze, a high-frequency per-plant flutter, and
 * a separate slow near-uniform water drift for the floating lotus leaves.
 */
export class PlantMotionField {
  sample(x: number, y: number, elapsed: number, seed: number): PlantMotionSample {
    // Global wind direction, drifting slowly over ~minutes.
    const windAngle = 0.7 + Math.sin(elapsed * 0.021) * 0.5 + Math.sin(elapsed * 0.0063 + 1.3) * 0.85;
    const wdx = Math.cos(windAngle);
    const wdy = Math.sin(windAngle);
    const along = x * wdx + y * wdy;

    // Gentle always-on breeze, a soft travelling ripple.
    const breeze =
      Math.sin(elapsed * 0.5 + along / 210) * 0.15 + Math.sin(elapsed * 0.32 + along / 380 + 1.1) * 0.09;

    // Occasional gust: a calm baseline that peaks every ~12-18s, modulated by a
    // broad front sweeping along the wind so the gust travels across the scene.
    const gustTimeline = Math.pow(clamp01(Math.sin(elapsed * 0.086 + Math.sin(elapsed * 0.027) * 1.6) * 0.5 + 0.5), 5);
    const front = 0.5 + 0.5 * Math.sin(along / 460 - elapsed * 1.05);
    const gust = gustTimeline * (0.3 + 0.7 * front);

    // Fine per-plant flutter (leaf-tip shimmer), stronger while gusting.
    const localSeed = hash01(Math.floor(x / 70), Math.floor(y / 70), seed);
    const flutter = Math.sin(elapsed * (1.1 + localSeed * 0.5) + localSeed * TAU * 3);

    // Slow, near-uniform water drift (slightly off-wind) for floating leaves.
    const waterAngle = windAngle + 0.5;
    const drift = Math.sin(elapsed * 0.14 + along / 540) * 0.5 + 0.3;
    const wdx2 = Math.cos(waterAngle);
    const wdy2 = Math.sin(waterAngle);

    const windAmp = breeze + gust * 0.9;

    return {
      windX: wdx * windAmp,
      windY: wdy * windAmp,
      waterX: wdx2 * drift * 0.4,
      waterY: wdy2 * drift * 0.4,
      gust,
      flutter,
    };
  }
}

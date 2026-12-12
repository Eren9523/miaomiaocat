import { Texture } from "pixi.js";

/**
 * Pond base framework: each base art (stones + water baked in) declares where
 * its water area and inlet/outlet sit, as fractions of the displayed base rect.
 * The engine contain-fits the base so the whole stone ring stays visible, then
 * derives koi/leaf bounds and flow ports from these fractions.
 *
 * Switch bases with `?base=b` for side-by-side comparison.
 * NOTE: water/inlet/outlet numbers are first-pass estimates; nudge them when
 * the art needs tighter alignment.
 */
export type PondBaseConfig = {
  texture: string;
  /** Image is the historical static base; video is clipped into the pond water area. */
  mediaType?: "image" | "video";
  /** Fallback shown if a video base fails to load. */
  fallbackTexture?: string;
  /** Full-artboard pond-bottom layers drawn above the base and below effects. */
  baseLayers?: readonly string[];
  /** Transparent caustic layer that is mesh-warped above the pond bottom. */
  sunCausticTexture?: string;
  /** Green-screen activity mask used for fish bounds and water-effect clipping. */
  activityMask?: string;
  /** Logical artboard size for layered bases whose media aspect differs from the overlays. */
  layoutSize?: { width: number; height: number };
  /** Full-artboard layers drawn above the pond bottom, such as stones. */
  rimLayers?: readonly string[];
  /** Full-artboard layers drawn in the water, above the bottom and below fish. */
  waterDecorLayers?: readonly string[];
  /** Water ellipse as fractions of the displayed base rect. */
  water: { cx: number; cy: number; rx: number; ry: number };
  /** Inlet where leaves drift in, as fractions of the displayed base rect. */
  inlet: { x: number; y: number };
  /** Outlet where leaves drift out, as fractions of the displayed base rect. */
  outlet: { x: number; y: number };
  /** Lotus-leaf area centers where a few koi can idle for shade. */
  shadeSpots?: readonly { x: number; y: number }[];
  /** The base art has baked inlet water that the dynamic patch should soften. */
  hideStaticInletWater?: boolean;
};

export const POND_BASES: Record<"a" | "b", PondBaseConfig> = {
  // Layered pond: v3 base stack with a mask-driven activity shape.
  a: {
    texture: "/assets/pond-h/layered/v3/pond-base-green.png",
    mediaType: "image",
    layoutSize: { width: 1448, height: 1086 },
    // No water-color cover: the base art's own crackle IS the look we want; the
    // additive moving caustics below animate it (drift + shimmer) so it reads as
    // living water instead of a frozen pattern. Covering it flattened the pond.
    baseLayers: [],
    // Sun caustics are generated procedurally in SunCausticMesh (rolling
    // cracked highlights), so no baked caustic image is loaded here.
    activityMask: "/assets/pond-h/layered/v3/activity-mask.png",
    rimLayers: [
      "/assets/pond-h/layered/v2/rim-grass.png",
      "/assets/pond-h/layered/v2/rim-grass-overlay.png",
    ],
    waterDecorLayers: [
      "/assets/pond-h/layered/v2/lotus-leaves.png",
      "/assets/pond-h/layered/v3/lotus-flowers-clean.png",
    ],
    shadeSpots: [
      { x: 0.84, y: 0.3 },
      { x: 0.86, y: 0.52 },
      { x: 0.73, y: 0.6 },
      { x: 0.63, y: 0.26 },
    ],
    water: { cx: 0.5, cy: 0.5, rx: 0.42, ry: 0.35 },
    inlet: { x: 0.23, y: 0.17 },
    outlet: { x: 0.75, y: 0.83 },
    hideStaticInletWater: false,
  },
  // 21_21_28: mossier pond; flow runs roughly top to bottom.
  b: {
    texture: "/assets/pond-h/pond-base-b.png",
    water: { cx: 0.5, cy: 0.52, rx: 0.4, ry: 0.36 },
    inlet: { x: 0.5, y: 0.16 },
    outlet: { x: 0.5, y: 0.86 },
    hideStaticInletWater: true,
  },
};

export function resolvePondBase(): PondBaseConfig {
  if (typeof window !== "undefined") {
    const key = new URLSearchParams(window.location.search).get("base");
    if (key === "b") {
      return POND_BASES.b;
    }
  }
  return POND_BASES.a;
}

export const RIM_TEX_SIZE = 256;

/**
 * Soft radial inner shadow used to darken water near the stone rim so the pool
 * reads as recessed rather than flat.
 */
export function createRimShadowTexture(): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = RIM_TEX_SIZE;
  canvas.height = RIM_TEX_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Texture.WHITE;
  }

  const r = RIM_TEX_SIZE / 2;
  const gradient = ctx.createRadialGradient(r, r, r * 0.55, r, r, r);
  gradient.addColorStop(0, "rgba(24,44,48,0)");
  gradient.addColorStop(0.72, "rgba(24,44,48,0)");
  gradient.addColorStop(0.93, "rgba(20,38,42,0.34)");
  gradient.addColorStop(1, "rgba(20,38,42,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, RIM_TEX_SIZE, RIM_TEX_SIZE);

  return Texture.from(canvas);
}

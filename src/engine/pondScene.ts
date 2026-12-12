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
  /** Smaller texture for narrow/coarse-pointer devices; geometry stays on the logical artboard. */
  mobileTexture?: string;
  /** Registered water-only replacement; original base owns bank and silhouette. */
  bottomTexture?: string;
  mobileBottomTexture?: string;
  /** Relative strength of animated caustics when no highlights are baked in. */
  sunCausticStrength?: number;
  /** Image is the historical static base; video is clipped into the pond water area. */
  mediaType?: "image" | "video";
  /** Fallback shown if a video base fails to load. */
  fallbackTexture?: string;
  /** Full-artboard pond-bottom layers drawn above the base and below effects. */
  baseLayers?: readonly string[];
  /** Mobile-sized counterparts to `baseLayers`, in the same order. */
  mobileBaseLayers?: readonly string[];
  /** Transparent caustic layer that is mesh-warped above the pond bottom. */
  sunCausticTexture?: string;
  /** Fine bottom detail attenuation; keep authored water depth and colours. */
  waterDetailStrength?: number;
  /** Green-screen activity mask used for fish bounds and water-effect clipping. */
  activityMask?: string;
  /** Logical artboard size for layered bases whose media aspect differs from the overlays. */
  layoutSize?: { width: number; height: number };
  /** Full-artboard layers drawn above the pond bottom, such as stones. */
  rimLayers?: readonly string[];
  /** Mobile-sized counterparts to `rimLayers`, in the same order. */
  mobileRimLayers?: readonly string[];
  /** Full-artboard layers drawn in the water, above the bottom and below fish. */
  waterDecorLayers?: readonly string[];
  /** Mobile-sized counterparts to `waterDecorLayers`, in the same order. */
  mobileWaterDecorLayers?: readonly string[];
  /** Water ellipse as fractions of the displayed base rect. */
  water: { cx: number; cy: number; rx: number; ry: number };
  /** Inlet where leaves drift in, as fractions of the displayed base rect. */
  inlet: { x: number; y: number };
  /** Visual pour origin (the stone spillway gap), as fractions of the displayed
   *  base rect. Drives the waterfall cascade + inlet shader tongue so the pour
   *  emerges from the gap in the art. Falls back to `inlet` (the leaf-drift/
   *  current source) when unset. */
  inletMouth?: { x: number; y: number };
  /** Outlet where leaves drift out, as fractions of the displayed base rect. */
  outlet: { x: number; y: number };
  /** Waterfall flow direction at the inlet/outlet (screen space, y down; the
   *  vector the water visibly pours along). Overrides the center-relative
   *  default so the cascade matches the art (inlet pours into the pond, outlet
   *  runs straight down the spout). */
  inletDir?: { x: number; y: number };
  outletDir?: { x: number; y: number };
  /** Lotus-leaf area centers where a few koi can idle for shade. */
  shadeSpots?: readonly { x: number; y: number }[];
  /** The base art has baked inlet water that the dynamic patch should soften. */
  hideStaticInletWater?: boolean;
};

export const POND_BASES: Record<"a" | "b", PondBaseConfig> = {
  // Layered pond: v3 base stack with a mask-driven activity shape.
  a: {
    texture: "/assets/koi-pond/layered/v3/pond-base-water-clean.webp",
    mobileTexture: "/assets/koi-pond/layered/v3/mobile/pond-base-water-clean.webp",
    bottomTexture: "/assets/koi-pond/layered/v3/pond-bottom-sunny.webp",
    mobileBottomTexture: "/assets/koi-pond/layered/v3/mobile/pond-bottom-sunny.webp",
    sunCausticStrength: 1.5,
    mediaType: "image",
    layoutSize: { width: 1448, height: 1086 },
    waterDetailStrength: 0.1,
    // Original art owns the bank and alpha; the sunny bottom replaces only
    // water pixels, with caustic highlights supplied by the moving light layer.
    baseLayers: [],
    // Sun caustics are generated procedurally in SunCausticMesh (rolling
    // cracked highlights), so no baked caustic image is loaded here.
    activityMask: "/assets/koi-pond/layered/v3/activity-mask.webp",
    rimLayers: [
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-01.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-02.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-03.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-04.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-05.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-06.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-07.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-08.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-09.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-10.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-11.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-12.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-13.webp",
    ],
    mobileRimLayers: [
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-01.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-02.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-03.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-04.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-05.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-06.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-07.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-08.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-09.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-10.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-11.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-12.webp",
      "/assets/koi-pond/layered/v3/mobile/grass-clumps/rim-grass-clump-13.webp",
    ],
    waterDecorLayers: [
      "/assets/koi-pond/layered/v3/lotus-leaves-aligned.webp",
      "/assets/koi-pond/layered/v3/lotus-flowers-aligned.webp",
    ],
    mobileWaterDecorLayers: [
      "/assets/koi-pond/layered/v3/mobile/lotus-leaves-aligned.webp",
      "/assets/koi-pond/layered/v3/mobile/lotus-flowers-aligned.webp",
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
    // Centre of the water between the upper-left stones. The previous x=.20
    // sat on the left stone, so the animated pour appeared to emerge from rock.
    inletMouth: { x: 0.235, y: 0.14 },
    inletDir: { x: 0.36, y: 0.93 },
    outletDir: { x: 0.24, y: 0.97 },
    hideStaticInletWater: false,
  },
  // 21_21_28: mossier pond; flow runs roughly top to bottom.
  b: {
    texture: "/assets/koi-pond/pond-base-b.webp",
    mobileTexture: "/assets/koi-pond/mobile/pond-base-b.webp",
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
    if (new URLSearchParams(window.location.search).get("bottom") === "legacy") {
      return {
        ...POND_BASES.a,
        texture: "/assets/koi-pond/layered/v3/pond-base-green.webp",
        mobileTexture: "/assets/koi-pond/layered/v3/mobile/pond-base-green.webp",
        waterDetailStrength: 0.6,
        bottomTexture: undefined,
        mobileBottomTexture: undefined,
        sunCausticStrength: 1,
      };
    }
    if (new URLSearchParams(window.location.search).get("bottom") === "previous") {
      return { ...POND_BASES.a, bottomTexture: undefined, mobileBottomTexture: undefined,
        waterDetailStrength: 0.25, sunCausticStrength: 1 };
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

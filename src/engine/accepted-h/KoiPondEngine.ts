import {
  Application,
  Assets,
  Container,
  DisplacementFilter,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  RenderTexture,
  Sprite,
  Texture,
} from "pixi.js";

import type { PondWish } from "@/src/stores/useWishStore";

import { Fish } from "./Fish";
import { FlowField } from "./FlowField";
import { FoodPellet } from "./FoodPellet";
import type { Point, PondBounds } from "./fishBehavior";
import { distance, isInsideEllipse, randomRange } from "./fishBehavior";
import { getFishTargetLengths } from "./fishGeometry";
import { InletFlowPatch } from "./InletFlowPatch";
import { LightGobo } from "./LightGobo";
import { PondBoundary } from "./PondBoundary";
import { PondLayerMesh, type PondLayerMeshKind } from "./PondLayerMesh";
import { resolvePondBase, type PondBaseConfig } from "./pondScene";
import { Ripple } from "./Ripple";
import { SunCausticMesh } from "./SunCausticMesh";
import { WaterCausticLayer } from "./WaterCausticLayer";
import { WaterCurrent } from "./WaterCurrent";
import { WaterFlowChannel } from "./WaterFlowChannel";
import { WaterRipples } from "./WaterRipples";
import { WaterSurface } from "./WaterSurface";
import { getVisibleWishLeafCount } from "./wishLeafFlow";
import { WishLeaf } from "./WishLeaf";

type KoiPondEngineOptions = {
  container: HTMLElement;
  onFeedRequest: (point: Point) => void;
  onWishLeafClick: (wish: PondWish) => void;
};

type PondAssetParser = "texture" | "video";

type PondAssetEntry = {
  key: string;
  label: string;
  src: string;
  fallbackSrc?: string;
  parser?: PondAssetParser;
  fallbackParser?: PondAssetParser;
  data?: Record<string, unknown>;
  fallbackData?: Record<string, unknown>;
};

type LoadedLayerTexture = {
  src: string;
  texture: Texture;
};

type PondTextureBundle = {
  base: Texture;
  baseLayers: LoadedLayerTexture[];
  rim: LoadedLayerTexture[];
  waterDecor: LoadedLayerTexture[];
  sunCaustic: Texture | null;
  fish: Texture[];
  flow: Record<keyof typeof ASSETS.flow, Texture>;
  wishLeaf: Texture;
  wishLeafFulfilled: Texture;
};

const LOCAL_ASSET_ORIGIN = /^(https?:)?\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i;

const ASSETS = {
  pondBg: "/assets/pond-h/pond-bg.png",
  // Pool of flat top-down koi (head-up). The engine picks a random
  // non-repeating subset each load and bakes them head-right for the mesh.
  fish: Array.from(
    { length: 26 },
    (_, index) => `/assets/pond-h/fish-flat/koi-${String(index + 1).padStart(2, "0")}.png`
  ),
  flow: {
    inletMask: "/assets/pond-h/flow/inlet-mask.png",
    flowNoise: "/assets/pond-h/flow/flow-noise.png",
    flowStreak: "/assets/pond-h/flow/flow-streak.png",
    displacementNoise: "/assets/pond-h/flow/displacement-noise.png",
  },
  wishLeaf: "/assets/pond-h/wish-leaf.png",
  wishLeafFulfilled: "/assets/pond-h/wish-leaf-fulfilled.png",
};

const MOBILE_ASSETS = {
  fish: Array.from(
    { length: 26 },
    (_, index) => `/assets/pond-h/mobile/fish-flat/koi-${String(index + 1).padStart(2, "0")}.webp`
  ),
};

function describeAssetUrl(src: string) {
  if (typeof window === "undefined") {
    return src;
  }

  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

function formatAssetError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export class KoiPondEngine {
  private readonly app = new Application();
  private readonly container: HTMLElement;
  private readonly onFeedRequest: (point: Point) => void;
  private readonly onWishLeafClick: (wish: PondWish) => void;
  private readonly scene = new Container();
  private readonly waterLayer = new Container();
  private readonly waterLightLayer = new Container();
  private readonly lightGobo = new LightGobo();
  private readonly waterEffectLayer = new Container();
  private readonly baseWaterMask = new Graphics();
  private readonly waterMask = new Graphics();
  private readonly waterCausticLayer = new WaterCausticLayer();
  private readonly currentLayer = new WaterCurrent();
  private readonly waterFlowLayer = new Container();
  private readonly inletFlow: InletFlowPatch;
  private readonly outletFlow = new WaterFlowChannel({
    direction: "out",
    path: [],
    width: 32,
    intensity: 0.62,
    streakCount: 16,
    foamCount: 8,
    rippleCount: 5,
  });
  private readonly waterSurface = new WaterSurface();
  private readonly waterRipples = new WaterRipples();
  private readonly waterFilters = [this.waterSurface.filter, this.waterRipples.filter];
  private readonly refractedBottomFilters = [
    new DisplacementFilter({ sprite: this.waterSurface.displacement, scale: { x: 9, y: 12 } }),
    new DisplacementFilter({ sprite: this.waterRipples.displacement, scale: { x: 30, y: 30 } }),
  ];
  private readonly waterFilterArea = new Rectangle(0, 0, 1, 1);
  private readonly baseLayer = new Container();
  private readonly plantShadowLayer = new Container();
  private readonly waterDecorLayer = new Container();
  private readonly rimLayer = new Container();
  private readonly shadowLayer = new Container();
  private readonly fishLayer = new Container();
  private readonly foodLayer = new Container();
  private readonly wishLeafLayer = new Container();
  private readonly rippleLayer = new Container();
  private readonly flowField = new FlowField();
  private readonly ripples: Ripple[] = [];
  private readonly fish: Fish[] = [];
  private readonly foods: FoodPellet[] = [];
  private readonly leaves: WishLeaf[] = [];

  private background: Sprite | null = null;
  private baseLayerMaskSprite: Sprite | null = null;
  private waterLayerMaskSprite: Sprite | null = null;
  private boundaryMaskSprite: Sprite | null = null;
  private rippleMaskSprite: Sprite | null = null;
  private readonly baseLayerSprites: Sprite[] = [];
  private readonly rimMeshes: PondLayerMesh[] = [];
  private readonly plantMeshes: PondLayerMesh[] = [];
  private readonly plantShadowMeshes: PondLayerMesh[] = [];
  private boundary: PondBoundary | null = null;
  private sunCausticMesh: SunCausticMesh | null = null;
  private shadeAnchors: Point[] = [];
  private leafBumpCooldowns: number[] = [];
  private leafTextures: { drifting: Texture; fulfilled: Texture } | null = null;
  private pausedWishLeaf: WishLeaf | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private bounds: PondBounds = { cx: 0, cy: 0, rx: 1, ry: 1 };
  private elapsed = 0;
  private destroyed = false;
  private readonly isMobile =
    typeof window !== "undefined" &&
    (window.matchMedia("(max-width: 760px)").matches ||
      (window.matchMedia("(pointer: coarse)").matches && window.matchMedia("(max-width: 900px)").matches));
  private readonly base: PondBaseConfig = resolvePondBase();
  private baseRect = { x: 0, y: 0, w: 1, h: 1 };
  private readonly bakedTextures: Texture[] = [];

  private constructor(options: KoiPondEngineOptions) {
    this.container = options.container;
    this.onFeedRequest = options.onFeedRequest;
    this.onWishLeafClick = options.onWishLeafClick;
    this.inletFlow = new InletFlowPatch({
      isMobile: this.isMobile,
      hideStaticInletWater: this.base.hideStaticInletWater ?? true,
    });
  }

  static async create(options: KoiPondEngineOptions) {
    const engine = new KoiPondEngine(options);
    await engine.init();

    return engine;
  }

  setWishes(wishes: PondWish[]) {
    for (const leaf of this.leaves) {
      leaf.destroy();
    }
    this.leaves.length = 0;
    this.pausedWishLeaf = null;
    this.wishLeafLayer.removeChildren();

    const wishCandidates = wishes.filter((wish) => wish.visibility !== "private");
    const visibleWishes = wishCandidates.slice(0, getVisibleWishLeafCount(wishCandidates.length));

    visibleWishes.forEach((wish, index) => {
      if (!this.leafTextures) {
        return;
      }

      const leaf = new WishLeaf(
        wish,
        this.bounds,
        index,
        this.leafTextures,
        (clickedWish, clickedLeaf) => {
          this.pauseWishLeaf(clickedLeaf);
          this.onWishLeafClick(clickedWish);
        },
        this.flowField
      );
      this.leaves.push(leaf);
      this.wishLeafLayer.addChild(leaf.view);
    });
  }

  resumeWishLeaves() {
    for (const leaf of this.leaves) {
      leaf.setPaused(false);
    }
    this.pausedWishLeaf = null;
  }

  feedAt(point?: Point) {
    const origin = point && this.isPointInsidePond(point, 8)
      ? point
      : this.getDefaultFeedPoint();
    const count = Math.floor(randomRange(8, 16));

    this.addRipple(origin.x, origin.y, 125);
    this.currentLayer.pulseAt(origin, this.bounds);
    this.waterRipples.injectAt(origin.x, origin.y, 6);
    this.inletFlow.pulse();
    this.outletFlow.pulse();

    for (let index = 0; index < count; index += 1) {
      const food = new FoodPellet(origin, this.bounds, this.boundary);
      this.foods.push(food);
      this.foodLayer.addChild(food.view);
    }

    for (const koi of this.fish) {
      koi.seekFoodAt(origin, this.foods);
    }
  }

  getDefaultFeedPoint(): Point {
    if (this.boundary) {
      return this.boundary.randomPoint(54);
    }

    return {
      x: this.bounds.cx + randomRange(-this.bounds.rx * 0.12, this.bounds.rx * 0.18),
      y: this.bounds.cy + randomRange(-this.bounds.ry * 0.06, this.bounds.ry * 0.14),
    };
  }

  destroy() {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.videoElement?.pause();
    this.videoElement = null;
    this.app.ticker.remove(this.update, this);
    this.ripples.splice(0).forEach((ripple) => ripple.destroy());
    this.foods.splice(0).forEach((food) => food.destroy());
    this.fish.splice(0).forEach((fish) => fish.destroy());
    this.bakedTextures.splice(0).forEach((texture) => texture.destroy(true));
    this.leaves.splice(0).forEach((leaf) => leaf.destroy());
    this.inletFlow.destroy();
    this.outletFlow.destroy();
    this.waterFlowLayer.destroy();
    this.baseLayer.destroy({ children: true });
    this.plantShadowLayer.destroy({ children: true });
    this.waterDecorLayer.destroy({ children: true });
    this.rimLayer.destroy({ children: true });
    this.baseWaterMask.destroy();
    this.waterMask.destroy();
    this.baseLayerMaskSprite?.destroy();
    this.waterLayerMaskSprite?.destroy();
    this.boundaryMaskSprite?.destroy();
    this.rippleMaskSprite?.destroy();
    this.boundary?.destroy();
    this.sunCausticMesh?.destroy();
    this.lightGobo.destroy();
    this.waterCausticLayer.destroy();
    this.currentLayer.destroy();
    this.waterSurface.destroy();
    this.waterRipples.destroy();
    this.app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
    this.container.replaceChildren();
  }

  private async init() {
    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      preference: "webgl",
      powerPreference: this.isMobile ? "low-power" : "high-performance",
      resolution: this.getRenderResolution(),
      resizeTo: this.container,
    });

    if (this.destroyed) {
      this.app.destroy({ removeView: true }, { children: true });
      return;
    }

    this.app.canvas.className = "block h-full w-full";
    this.app.canvas.style.imageRendering = "auto";
    this.container.replaceChildren(this.app.canvas);

    const fishAssets = this.getFishAssets();
    const [textures, boundary] = await Promise.all([
      this.loadPondTextures(fishAssets),
      this.loadBoundary(),
    ]);

    if (this.destroyed) {
      return;
    }

    this.boundary = boundary;
    this.waterRipples.setBoundary(boundary);
    this.background = new Sprite(textures.base);
    this.prepareVideoBase(textures.base);
    this.baseLayer.removeChildren();
    this.baseLayerSprites.splice(0).forEach((sprite) => sprite.destroy());
    if (this.base.mediaType === "image" && boundary) {
      const refractedBottom = new Sprite(textures.base);
      refractedBottom.eventMode = "none";
      this.baseLayerSprites.push(refractedBottom);
      this.baseLayer.addChild(refractedBottom);
    }
    for (const layer of textures.baseLayers) {
      const sprite = new Sprite(layer.texture);
      sprite.eventMode = "none";
      if (layer.src.includes("pond-water-depth")) {
        // Clean water-color cover: laid at full opacity over the base so it
        // fully HIDES the busy baked-in static caustic (the "static ripples"),
        // leaving smooth water. The only ripple/light is then the additive
        // dynamic caustic on top. (Partial alpha here mixes the bright baked
        // caustic through and reads as mud — so cover, don't blend.)
        sprite.alpha = 1;
      }
      this.baseLayerSprites.push(sprite);
      this.baseLayer.addChild(sprite);
    }
    this.sunCausticMesh?.destroy();
    // Procedural rolling caustics (no static image dependency).
    this.sunCausticMesh = new SunCausticMesh();
    this.baseLayerMaskSprite?.destroy();
    this.waterLayerMaskSprite?.destroy();
    this.boundaryMaskSprite?.destroy();
    this.rippleMaskSprite?.destroy();
    if (boundary) {
      this.baseLayerMaskSprite = new Sprite(boundary.maskTexture);
      this.baseLayerMaskSprite.eventMode = "none";
      this.baseLayerMaskSprite.renderable = false;
      this.waterLayerMaskSprite = null;
      this.boundaryMaskSprite = new Sprite(boundary.maskTexture);
      this.boundaryMaskSprite.eventMode = "none";
      this.boundaryMaskSprite.renderable = false;
      this.rippleMaskSprite = new Sprite(boundary.maskTexture);
      this.rippleMaskSprite.eventMode = "none";
      this.rippleMaskSprite.renderable = false;
    } else {
      this.baseLayerMaskSprite = null;
      this.boundaryMaskSprite = null;
      this.rippleMaskSprite = null;
      this.waterLayerMaskSprite = new Sprite(textures.base);
      this.waterLayerMaskSprite.eventMode = "none";
      this.waterLayerMaskSprite.renderable = false;
    }
    this.plantShadowLayer.removeChildren();
    this.plantShadowMeshes.splice(0).forEach((mesh) => mesh.destroy());
    this.waterDecorLayer.removeChildren();
    this.plantMeshes.splice(0).forEach((mesh) => mesh.destroy());
    for (const layer of textures.waterDecor) {
      const kind = this.getLayerKind(layer.src);
      if (!kind) {
        continue;
      }

      const mesh = new PondLayerMesh(layer.texture, kind, {
        amplitude: kind === "lotusLeaves" ? 0.72 : 0.46,
      });
      this.plantMeshes.push(mesh);
      this.waterDecorLayer.addChild(mesh.view);

      const shadow = new PondLayerMesh(layer.texture, kind, {
        alpha: kind === "lotusLeaves" ? 0.16 : 0.075,
        tint: 0x153739,
        offsetX: 4,
        offsetY: 7,
        amplitude: 0.24,
      });
      shadow.view.blendMode = "multiply";
      this.plantShadowMeshes.push(shadow);
      this.plantShadowLayer.addChild(shadow.view);
    }
    this.rimLayer.removeChildren();
    this.rimMeshes.splice(0).forEach((mesh) => mesh.destroy());
    for (const layer of textures.rim) {
      const kind = this.getLayerKind(layer.src);
      if (!kind) {
        continue;
      }

      const mesh = new PondLayerMesh(layer.texture, kind, {
        amplitude: 0.34,
      });
      this.rimMeshes.push(mesh);
      this.rimLayer.addChild(mesh.view);
    }
    this.leafTextures = {
      drifting: textures.wishLeaf,
      fulfilled: textures.wishLeafFulfilled,
    };
    this.inletFlow.setTextures({
      maskTexture: textures.flow.inletMask,
      flowTexture: textures.flow.flowNoise,
      streakTexture: textures.flow.flowStreak,
      displacementTexture: textures.flow.displacementNoise,
    });

    this.background.eventMode = "none";
    this.baseWaterMask.eventMode = "none";
    this.baseWaterMask.renderable = false;
    this.waterMask.eventMode = "none";
    this.waterMask.renderable = false;
    this.waterDecorLayer.eventMode = "none";
    this.rimLayer.eventMode = "none";
    this.waterEffectLayer.eventMode = "none";
    this.background.filters = [];
    if (this.base.mediaType === "video") {
      this.background.mask = this.baseWaterMask;
    }
    this.waterFlowLayer.eventMode = "none";
    this.waterFlowLayer.addChild(this.inletFlow.container, this.outletFlow.container);
    this.refractedBottomFilters[1].padding = 28;
    this.baseLayer.filters = this.refractedBottomFilters;
    this.baseLayer.mask = this.baseLayerMaskSprite;
    this.waterLayer.filters = null;
    this.waterEffectLayer.filters = this.waterFilters;
    // A filtered container is flattened then composited by the LAST filter's
    // blendMode (default "normal"), which throws away the children's additive
    // blend and leaves the caustics merely lerping the pond a few % toward white
    // — invisible over the bright baked base. Compositing the (displaced) water-
    // light buffer additively makes the cracked sunlight actually emit light:
    // transparent areas add nothing (no dirtying), crack lines add highlights,
    // and the displacement wobble + click ripples are preserved.
    this.waterRipples.filter.blendMode = "add";
    this.scene.addChild(this.waterSurface.displacement);
    this.scene.addChild(this.waterRipples.displacement);
    this.scene.addChild(this.background);
    if (this.baseLayerMaskSprite) {
      this.scene.addChild(this.baseLayerMaskSprite);
    }
    this.scene.addChild(this.baseLayer);
    if (this.base.mediaType === "video") {
      this.scene.addChild(this.baseWaterMask);
    }
    const activeWaterMask = this.getWaterLayerMask();
    this.waterLayer.mask = activeWaterMask;
    if (activeWaterMask) {
      this.scene.addChild(activeWaterMask);
    }
    if (this.rippleMaskSprite) {
      this.rippleLayer.mask = this.rippleMaskSprite;
      this.scene.addChild(this.rippleMaskSprite);
    }
    this.waterEffectLayer.addChild(this.waterCausticLayer.container);
    this.waterEffectLayer.addChild(this.currentLayer.view);
    if (this.sunCausticMesh) {
      this.waterEffectLayer.addChild(this.sunCausticMesh.view);
    }
    this.waterEffectLayer.addChild(this.waterSurface.caustics);
    // Inlet/outlet flow sits BELOW the caustic net.
    this.waterLayer.addChild(this.waterFlowLayer);
    // The caustics live inside waterLightLayer, which is masked by the gobo so
    // the moving sunlight only appears as dappled patches in the pond centre
    // (radial fade + drifting low-frequency holes) instead of a flat white
    // sheet that whitens the whole surface. Mask on the wrapper, filters on the
    // inner waterEffectLayer (separate nodes).
    this.waterLightLayer.addChild(this.waterEffectLayer);
    this.waterLightLayer.mask = this.lightGobo.sprite;
    this.waterLayer.addChild(this.waterLightLayer);
    this.scene.addChild(this.lightGobo.sprite);
    this.scene.addChild(this.waterLayer);
    this.scene.addChild(this.plantShadowLayer);
    this.scene.addChild(this.shadowLayer);
    this.scene.addChild(this.wishLeafLayer);
    // Lotus leaves/flowers sit below the koi so fish are never visually clipped
    // by a lily pad as they swim past it (matches the reference art where koi
    // glide over the pads). Rim stones/grass still draw on top; the containment
    // padding keeps koi off the stones so they never get covered by the rim.
    this.scene.addChild(this.waterDecorLayer);
    this.scene.addChild(this.fishLayer);
    this.scene.addChild(this.rimLayer);
    this.scene.addChild(this.foodLayer);
    this.scene.addChild(this.rippleLayer);
    this.app.stage.addChild(this.scene);

    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = new Rectangle(0, 0, this.app.screen.width, this.app.screen.height);
    this.app.stage.on("pointertap", this.handlePointerTap, this);

    this.resizeScene();
    this.currentLayer.reset(this.bounds);
    this.createFish(textures.fish);
    this.app.ticker.add(this.update, this);
  }

  private getFishAssets() {
    // Random, non-repeating subset so the pond shows a different cast each load.
    const count = this.isMobile ? 5 : 7;
    const entries = ASSETS.fish.map((src, index) => ({
      key: `fish.${index}`,
      label: `koi texture koi-${String(index + 1).padStart(2, "0")}`,
      src: this.isMobile ? MOBILE_ASSETS.fish[index] : src,
      fallbackSrc: this.isMobile ? src : undefined,
    }));

    return this.shuffle(entries).slice(0, count);
  }

  private getBaseAssetEntry(): PondAssetEntry {
    if (this.base.mediaType === "video") {
      return {
        key: "base",
        label: `pond video base ${this.base.texture}`,
        src: this.base.texture,
        fallbackSrc: this.base.fallbackTexture,
        parser: "video",
        fallbackParser: this.base.fallbackTexture?.endsWith(".mp4") ? "video" : undefined,
        data: {
          autoPlay: true,
          loop: true,
          muted: true,
          playsinline: true,
          preload: false,
          updateFPS: this.isMobile ? 24 : 30,
          mime: "video/mp4",
        },
      };
    }

    return {
      key: "base",
      label: `pond-bg/base ${this.base.texture}`,
      src: this.base.texture,
    };
  }

  private async loadPondTextures(fishAssets: PondAssetEntry[]): Promise<PondTextureBundle> {
    const baseAsset = this.getBaseAssetEntry();
    const baseLayerAssets = (this.base.baseLayers ?? []).map((src, index) => ({
      key: `baseLayer.${index}`,
      label: `pond base layer ${index + 1}`,
      src,
    }));
    const sunCausticAsset = this.base.sunCausticTexture
      ? {
          key: "sunCaustic",
          label: "sun caustic mesh layer",
          src: this.base.sunCausticTexture,
        }
      : null;
    const flowAssets = Object.entries(ASSETS.flow).map(([key, src]) => ({
      key: `flow.${key}`,
      label: `inlet flow asset ${key}`,
      src,
    }));
    const rimAssets = (this.base.rimLayers ?? []).map((src, index) => ({
      key: `rim.${index}`,
      label: `pond rim layer ${index + 1}`,
      src,
    }));
    const waterDecorAssets = (this.base.waterDecorLayers ?? []).map((src, index) => ({
      key: `waterDecor.${index}`,
      label: `pond water decor layer ${index + 1}`,
      src,
    }));
    const entries: PondAssetEntry[] = [
      baseAsset,
      ...baseLayerAssets,
      ...(sunCausticAsset ? [sunCausticAsset] : []),
      ...rimAssets,
      ...waterDecorAssets,
      ...fishAssets,
      ...flowAssets,
      { key: "wishLeaf", label: "wish-leaf", src: ASSETS.wishLeaf },
      { key: "wishLeafFulfilled", label: "wish-leaf-fulfilled", src: ASSETS.wishLeafFulfilled },
    ];

    this.assertNoLocalAssetUrls(entries);
    console.log("[KoiPond] Pixi asset origin", typeof window === "undefined" ? "server" : window.location.origin);
    for (const entry of entries) {
      console.log("[KoiPond] queue asset", {
        label: entry.label,
        src: entry.src,
        resolvedUrl: describeAssetUrl(entry.src),
        fallbackSrc: entry.fallbackSrc,
      });
    }

    const pairs = await Promise.all(
      entries.map(async (entry) => [entry.key, await this.loadTextureEntry(entry)] as const)
    );
    const textures = Object.fromEntries(pairs) as Record<string, Texture>;

    return {
      base: textures.base,
      baseLayers: baseLayerAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      rim: rimAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      waterDecor: waterDecorAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      sunCaustic: sunCausticAsset ? textures.sunCaustic : null,
      fish: fishAssets.map((asset) => textures[asset.key]),
      flow: {
        inletMask: textures["flow.inletMask"],
        flowNoise: textures["flow.flowNoise"],
        flowStreak: textures["flow.flowStreak"],
        displacementNoise: textures["flow.displacementNoise"],
      },
      wishLeaf: textures.wishLeaf,
      wishLeafFulfilled: textures.wishLeafFulfilled,
    };
  }

  private async loadBoundary() {
    if (!this.base.activityMask) {
      return null;
    }

    const entry = {
      key: "activityMask",
      label: "pond activity mask",
      src: this.base.activityMask,
    };
    this.assertNoLocalAssetUrls([entry]);
    console.log("[KoiPond] loading activity mask", {
      src: entry.src,
      resolvedUrl: describeAssetUrl(entry.src),
    });

    try {
      const boundary = await PondBoundary.fromUrl(entry.src);
      console.log("[KoiPond] loaded activity mask", {
        src: entry.src,
        cols: boundary.cols,
        rows: boundary.rows,
      });
      return boundary;
    } catch (error) {
      console.error("[KoiPond] activity mask failed; falling back to ellipse bounds", error);
      return null;
    }
  }

  private assertNoLocalAssetUrls(entries: PondAssetEntry[]) {
    const localAsset = entries.find(
      (entry) => LOCAL_ASSET_ORIGIN.test(entry.src) ||
        (entry.fallbackSrc ? LOCAL_ASSET_ORIGIN.test(entry.fallbackSrc) : false)
    );

    if (localAsset) {
      throw new Error(`Koi pond asset URL must not be hard-coded to localhost: ${localAsset.label} -> ${localAsset.src}`);
    }
  }

  private async loadTextureEntry(entry: PondAssetEntry): Promise<Texture> {
    try {
      return await this.loadTextureSource(entry, entry.src, "primary");
    } catch (error) {
      if (!entry.fallbackSrc) {
        throw error;
      }

      console.warn("[KoiPond] primary asset failed, trying fallback", {
        label: entry.label,
        src: entry.src,
        fallbackSrc: entry.fallbackSrc,
        error,
      });

      return this.loadTextureSource(entry, entry.fallbackSrc, "fallback");
    }
  }

  private async loadTextureSource(
    entry: PondAssetEntry,
    src: string,
    phase: "primary" | "fallback"
  ): Promise<Texture> {
    const startedAt = performance.now();
    const parser = phase === "fallback" ? entry.fallbackParser : entry.parser;
    const data = phase === "fallback" ? entry.fallbackData : entry.data;
    const assetSource = parser ? { src, parser, data } : src;

    console.log("[KoiPond] loading asset", {
      label: entry.label,
      phase,
      src,
      resolvedUrl: describeAssetUrl(src),
    });

    try {
      const texture = (await Assets.load(assetSource, {
        strategy: "retry",
        retryCount: 2,
        retryDelay: 300,
        onError: (error, url) => {
          const failedSrc = (typeof url === "string" ? url : url?.src) ?? src;
          console.error("[KoiPond] asset load retry/error", {
            label: entry.label,
            failedSrc,
            resolvedUrl: describeAssetUrl(failedSrc),
            error,
          });
        },
      })) as Texture;

      console.log("[KoiPond] loaded asset", {
        label: entry.label,
        phase,
        src,
        width: texture.width,
        height: texture.height,
        ms: Math.round(performance.now() - startedAt),
      });

      return texture;
    } catch (error) {
      throw new Error(`Koi pond asset failed to load: ${entry.label} (${src}) - ${formatAssetError(error)}`);
    }
  }

  private shuffle<T>(items: readonly T[]): T[] {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  private getWaterLayerMask() {
    if (this.boundaryMaskSprite) {
      return this.boundaryMaskSprite;
    }

    return this.base.mediaType === "video" ? this.waterMask : this.waterLayerMaskSprite;
  }

  private isPointInsidePond(point: Point, padding = 0) {
    return this.boundary
      ? this.boundary.contains(point, padding)
      : isInsideEllipse(point, this.bounds, padding);
  }

  private getLayerKind(src: string): PondLayerMeshKind | null {
    if (src.includes("lotus-leaves")) {
      return "lotusLeaves";
    }
    if (src.includes("lotus-flowers")) {
      return "lotusFlowers";
    }
    if (src.includes("rim-grass")) {
      return "rimGrass";
    }
    return null;
  }

  private getRenderResolution() {
    const deviceRatio = window.devicePixelRatio || 1;
    const minRatio = this.isMobile ? 1.35 : 2.75;
    const maxRatio = this.isMobile ? 1.75 : 3.25;

    return Math.min(Math.max(deviceRatio, minRatio), maxRatio);
  }

  private createFish(textures: Texture[]) {
    const lengths = getFishTargetLengths(this.isMobile);
    const speeds = this.isMobile
      ? [42, 35, 39, 33, 44]
      : [48, 38, 44, 34, 52, 42, 36, 46];
    const shadeCount = textures.length >= 6 ? 2 : 1;
    const shadeSeekers = new Set(this.shuffle(textures.map((_, index) => index)).slice(0, shadeCount));
    const spawnPoints: Point[] = [];

    textures.forEach((texture, index) => {
      // New koi art is head-up; bake it head-right so the body mesh maps correctly.
      const baked = this.bakeRotated(texture, 1);
      const targetLength = lengths[index % lengths.length];
      const spawnPoint = this.getDistributedFishSpawnPoint(index, textures.length, spawnPoints);
      spawnPoints.push(spawnPoint);
      const fish = new Fish(
        baked,
        this.bounds,
        this.boundary,
        targetLength / baked.width,
        speeds[index % speeds.length],
        {
          shadeSeeker: shadeSeekers.has(index),
          spawnPoint,
          spawnIndex: index,
          spawnCount: textures.length,
          onTailWake: (point, strength) => this.handleFishTailWake(point, strength),
        }
      );
      this.fish.push(fish);
      this.shadowLayer.addChild(fish.shadow);
      this.fishLayer.addChild(fish.view);
    });
  }

  private getDistributedFishSpawnPoint(index: number, count: number, existing: Point[]) {
    const angle = (index / Math.max(1, count)) * Math.PI * 2 + randomRange(-0.26, 0.26);
    const preferred = {
      x: this.bounds.cx + Math.cos(angle) * this.bounds.rx * randomRange(0.18, 0.62),
      y: this.bounds.cy + Math.sin(angle) * this.bounds.ry * randomRange(0.18, 0.62),
    };
    const minimumDistance = this.isMobile ? 82 : 112;

    for (let attempt = 0; attempt < 36; attempt += 1) {
      const candidate = attempt === 0
        ? preferred
        : this.boundary
          ? this.boundary.randomPoint(54)
          : {
              x: this.bounds.cx + Math.cos(angle + randomRange(-0.8, 0.8)) * this.bounds.rx * randomRange(0.18, 0.72),
              y: this.bounds.cy + Math.sin(angle + randomRange(-0.8, 0.8)) * this.bounds.ry * randomRange(0.18, 0.72),
            };
      const point = this.boundary ? this.boundary.clamp(candidate, 54) : candidate;
      if (existing.every((other) => distance(point, other) >= minimumDistance)) {
        return point;
      }
    }

    return this.boundary ? this.boundary.randomPoint(54) : preferred;
  }

  private prepareVideoBase(texture: Texture) {
    const resource = (texture.source as { resource?: unknown }).resource;

    if (typeof HTMLVideoElement === "undefined" || !(resource instanceof HTMLVideoElement)) {
      return;
    }

    this.videoElement = resource;
    resource.loop = true;
    resource.muted = true;
    resource.playsInline = true;
    resource.setAttribute("playsinline", "true");
    resource.setAttribute("muted", "true");

    const playPromise = resource.play();
    if (playPromise) {
      playPromise.catch((error: unknown) => {
        console.warn("[KoiPond] pond base video autoplay was deferred", error);
      });
    }
  }

  private bakeRotated(source: Texture, quarterTurns: number): Texture {
    const swap = quarterTurns % 2 === 1;
    const width = swap ? source.height : source.width;
    const height = swap ? source.width : source.height;
    const target = RenderTexture.create({ width, height });
    const sprite = new Sprite(source);
    sprite.anchor.set(0.5);
    sprite.rotation = (quarterTurns * Math.PI) / 2;
    sprite.position.set(width / 2, height / 2);
    this.app.renderer.render({ container: sprite, target });
    sprite.destroy();
    this.bakedTextures.push(target);

    return target;
  }

  private handlePointerTap(event: FederatedPointerEvent) {
    const point = event.global;
    const local = this.scene.toLocal(point);

    if (!this.isPointInsidePond(local, 16)) {
      return;
    }

    this.addRipple(local.x, local.y);
    this.currentLayer.pulseAt(local, this.bounds);
    this.waterRipples.injectAt(local.x, local.y, 5);
    this.inletFlow.pulse();
    this.outletFlow.pulse();

    this.onFeedRequest({ x: local.x, y: local.y });
  }

  private update(ticker: { deltaMS: number }) {
    if (this.destroyed) {
      return;
    }

    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.05);
    this.elapsed += deltaSeconds;
    this.resizeScene();

    this.currentLayer.update(deltaSeconds, this.elapsed, this.bounds, this.flowField);
    this.waterCausticLayer.update(deltaSeconds, this.elapsed);
    this.inletFlow.update(deltaSeconds, this.elapsed);
    this.outletFlow.update(deltaSeconds, this.elapsed);
    this.waterSurface.update(deltaSeconds);
    this.sunCausticMesh?.update(this.elapsed);
    this.lightGobo.update(deltaSeconds);

    for (let index = this.ripples.length - 1; index >= 0; index -= 1) {
      if (this.ripples[index].update(deltaSeconds)) {
        const [ripple] = this.ripples.splice(index, 1);
        ripple.destroy();
      }
    }

    for (let index = this.foods.length - 1; index >= 0; index -= 1) {
      if (this.foods[index].update(deltaSeconds, this.bounds, this.boundary)) {
        const [food] = this.foods.splice(index, 1);
        food.destroy();
      }
    }

    for (const fish of this.fish) {
      fish.update(
        deltaSeconds,
        this.elapsed,
        this.bounds,
        this.boundary,
        this.foods,
        this.flowField,
        this.fish,
        this.shadeAnchors
      );
    }
    this.updateLotusInteractions(deltaSeconds);
    this.waterRipples.update(deltaSeconds);
    this.updatePlantMeshes(this.elapsed, deltaSeconds);

    for (let index = this.leaves.length - 1; index >= 0; index -= 1) {
      const leaf = this.leaves[index];
      leaf.update(deltaSeconds, this.elapsed, this.bounds, this.flowField, this.leaves);
      if (leaf.isArchivedVisual) {
        const [removed] = this.leaves.splice(index, 1);
        removed.destroy();
      }
    }
  }

  private addRipple(x: number, y: number, maxRadius = 96, duration = 1.15) {
    const ripple = new Ripple(x, y, maxRadius, duration);
    this.ripples.push(ripple);
    this.rippleLayer.addChild(ripple.view);
  }

  private handleFishTailWake(point: Point, strength: number) {
    if (!this.isPointInsidePond(point, 10)) {
      return;
    }

    this.waterRipples.injectAt(point.x, point.y, 2.4 + strength * 3.4);
    this.addRipple(point.x, point.y, 30 + strength * 32, 0.72);
  }

  private updateLotusInteractions(deltaSeconds: number) {
    if (this.shadeAnchors.length === 0 || this.plantMeshes.length === 0) {
      return;
    }

    while (this.leafBumpCooldowns.length < this.shadeAnchors.length) {
      this.leafBumpCooldowns.push(0);
    }

    const influenceRadius = Math.max(58, Math.min(this.bounds.rx, this.bounds.ry) * 0.16);
    for (let index = 0; index < this.shadeAnchors.length; index += 1) {
      this.leafBumpCooldowns[index] = Math.max(0, this.leafBumpCooldowns[index] - deltaSeconds);
      if (this.leafBumpCooldowns[index] > 0) {
        continue;
      }

      const anchor = this.shadeAnchors[index];
      let bestStrength = 0;
      let bestPoint: Point | null = null;
      for (const koi of this.fish) {
        const d = distance(koi.position, anchor);
        if (d >= influenceRadius) {
          continue;
        }

        const speed = Math.hypot(koi.velocity.x, koi.velocity.y);
        const proximity = 1 - d / influenceRadius;
        const strength = proximity * Math.min(1, speed / 72);
        if (strength > bestStrength) {
          bestStrength = strength;
          bestPoint = koi.position;
        }
      }

      if (!bestPoint || bestStrength < 0.22) {
        continue;
      }

      this.bumpLotusAt(anchor, bestStrength);
      this.waterRipples.injectAt(bestPoint.x, bestPoint.y, 1.2 + bestStrength * 1.9);
      this.addRipple(bestPoint.x, bestPoint.y, 22 + bestStrength * 24, 0.82);
      this.leafBumpCooldowns[index] = 0.42 + bestStrength * 0.32;
    }
  }

  private bumpLotusAt(point: Point, strength: number) {
    const radius = Math.max(66, Math.min(this.bounds.rx, this.bounds.ry) * 0.18);
    for (const mesh of this.plantMeshes) {
      mesh.bumpAt(point, 0.72 + strength * 0.85, radius, 1.05);
    }
    for (const mesh of this.plantShadowMeshes) {
      mesh.bumpAt(point, 0.26 + strength * 0.35, radius, 1.05);
    }
  }

  private pauseWishLeaf(leaf: WishLeaf) {
    if (this.pausedWishLeaf && this.pausedWishLeaf !== leaf) {
      this.pausedWishLeaf.setPaused(false);
    }

    this.pausedWishLeaf = leaf;
    leaf.setPaused(true);
  }

  private resizeWaterFlowChannels() {
    const unit = Math.min(this.bounds.rx, this.bounds.ry);
    const inletDirection = this.flowField.getInletDirection(this.bounds);
    const outletDirection = this.flowField.getOutletDirection(this.bounds);

    const inletPath = [
      {
        x: this.flowField.inlet.x - inletDirection.x * unit * 0.08,
        y: this.flowField.inlet.y - inletDirection.y * unit * 0.08,
      },
      { x: this.flowField.inlet.x, y: this.flowField.inlet.y },
      {
        x: this.flowField.inlet.x + inletDirection.x * unit * 0.13,
        y: this.flowField.inlet.y + inletDirection.y * unit * 0.13,
      },
      {
        x: this.flowField.inlet.x + inletDirection.x * unit * 0.27,
        y: this.flowField.inlet.y + inletDirection.y * unit * 0.27,
      },
    ];

    const outletPath = [
      {
        x: this.bounds.cx + this.bounds.rx * 0.08,
        y: this.bounds.cy + this.bounds.ry * 0.4,
      },
      { x: this.flowField.outlet.x, y: this.flowField.outlet.y },
      {
        x: this.flowField.outlet.x + outletDirection.x * unit * 0.32,
        y: this.flowField.outlet.y + outletDirection.y * unit * 0.32,
      },
    ];

    this.inletFlow.setPath(inletPath, unit * (this.isMobile ? 0.11 : 0.125), this.isMobile ? 0.62 : 0.74);
    this.outletFlow.setPath(outletPath, unit * (this.isMobile ? 0.13 : 0.145), this.isMobile ? 0.54 : 0.62);
  }

  private resizeScene() {
    const screen = this.app.screen;
    this.app.stage.hitArea = new Rectangle(0, 0, screen.width, screen.height);
    this.waterFilterArea.x = 0;
    this.waterFilterArea.y = 0;
    this.waterFilterArea.width = screen.width;
    this.waterFilterArea.height = screen.height;
    this.baseLayer.filterArea = this.waterFilterArea;
    this.waterEffectLayer.filterArea = this.waterFilterArea;

    if (!this.background) {
      return;
    }

    const previousBounds = this.bounds;
    this.baseRect = this.fitPondRect(screen.width, screen.height);
    if (this.base.mediaType === "video") {
      this.fitCoverToRect(this.background, this.baseRect);
    } else {
      this.fitSpriteToRect(this.background, this.baseRect);
    }
    for (const sprite of this.baseLayerSprites) {
      this.fitSpriteToRect(sprite, this.baseRect);
    }
    if (this.baseLayerMaskSprite) {
      this.fitSpriteToRect(this.baseLayerMaskSprite, this.baseRect);
    }
    if (this.waterLayerMaskSprite) {
      this.fitSpriteToRect(this.waterLayerMaskSprite, this.baseRect);
    }
    if (this.boundaryMaskSprite) {
      this.fitSpriteToRect(this.boundaryMaskSprite, this.baseRect);
    }
    if (this.rippleMaskSprite) {
      this.fitSpriteToRect(this.rippleMaskSprite, this.baseRect);
    }
    this.sunCausticMesh?.resize(this.baseRect);
    for (const mesh of this.plantMeshes) {
      mesh.resize(this.baseRect);
    }
    for (const mesh of this.plantShadowMeshes) {
      mesh.resize(this.baseRect);
    }
    for (const mesh of this.rimMeshes) {
      mesh.resize(this.baseRect);
    }

    const rect = this.baseRect;
    const water = this.base.water;
    this.boundary?.setRect(rect);
    this.bounds = this.boundary?.getBounds() ?? {
      cx: rect.x + water.cx * rect.w,
      cy: rect.y + water.cy * rect.h,
      rx: rect.w * water.rx,
      ry: rect.h * water.ry,
    };
    this.flowField.setBounds(this.bounds);
    this.flowField.inlet.x = rect.x + this.base.inlet.x * rect.w;
    this.flowField.inlet.y = rect.y + this.base.inlet.y * rect.h;
    this.flowField.outlet.x = rect.x + this.base.outlet.x * rect.w;
    this.flowField.outlet.y = rect.y + this.base.outlet.y * rect.h;
    this.shadeAnchors = (this.base.shadeSpots ?? []).map((spot) => ({
      x: rect.x + spot.x * rect.w,
      y: rect.y + spot.y * rect.h,
    }));
    if (this.leafBumpCooldowns.length !== this.shadeAnchors.length) {
      this.leafBumpCooldowns = this.shadeAnchors.map(() => 0);
    }

    if (this.hasBoundsChanged(previousBounds, this.bounds)) {
      for (const leaf of this.leaves) {
        leaf.reflowBounds(previousBounds, this.bounds);
      }
    }

    this.waterSurface.resize(screen.width, screen.height, this.bounds, this.flowField);
    this.lightGobo.resize(this.bounds);
    this.waterRipples.resize(screen.width, screen.height);
    this.waterCausticLayer.resize(screen.width, screen.height, this.bounds, this.flowField);
    this.resizeWaterFlowChannels();
    this.updateWaterMask();
    this.updatePlantMeshes(this.elapsed, 0);
  }

  private updateWaterMask() {
    const padding = Math.max(6, Math.min(this.bounds.rx, this.bounds.ry) * 0.035);

    for (const mask of [this.waterMask, this.baseWaterMask]) {
      mask
        .clear()
        .ellipse(
          this.bounds.cx,
          this.bounds.cy,
          this.bounds.rx + padding,
          this.bounds.ry + padding
        )
        .fill({ color: 0xffffff, alpha: 1 });
    }
  }

  private hasBoundsChanged(previous: PondBounds, next: PondBounds) {
    return (
      Math.abs(previous.cx - next.cx) > 0.5 ||
      Math.abs(previous.cy - next.cy) > 0.5 ||
      Math.abs(previous.rx - next.rx) > 0.5 ||
      Math.abs(previous.ry - next.ry) > 0.5
    );
  }

  private fitPondRect(width: number, height: number) {
    const layout = this.base.layoutSize ?? {
      width: this.background?.texture.width || width,
      height: this.background?.texture.height || height,
    };
    const scale = Math.min(width / layout.width, height / layout.height);
    const w = layout.width * scale;
    const h = layout.height * scale;
    const x = (width - w) / 2;
    const y = (height - h) / 2;

    return { x, y, w, h };
  }

  private fitSpriteToRect(sprite: Sprite, rect: { x: number; y: number; w: number; h: number }) {
    const textureWidth = sprite.texture.width || rect.w;
    const textureHeight = sprite.texture.height || rect.h;

    sprite.scale.set(rect.w / textureWidth, rect.h / textureHeight);
    sprite.position.set(rect.x, rect.y);
  }

  private updatePlantMeshes(elapsed: number, deltaSeconds = 0) {
    for (const mesh of this.plantShadowMeshes) {
      mesh.update(elapsed, deltaSeconds);
    }
    for (const mesh of this.plantMeshes) {
      mesh.update(elapsed, deltaSeconds);
    }
    for (const mesh of this.rimMeshes) {
      mesh.update(elapsed, deltaSeconds);
    }
  }

  private fitCoverToRect(sprite: Sprite, rect: { x: number; y: number; w: number; h: number }) {
    const textureWidth = sprite.texture.width || rect.w;
    const textureHeight = sprite.texture.height || rect.h;
    const scale = Math.max(rect.w / textureWidth, rect.h / textureHeight);
    const w = textureWidth * scale;
    const h = textureHeight * scale;
    const x = rect.x + (rect.w - w) / 2;
    const y = rect.y + (rect.h - h) / 2;

    sprite.scale.set(scale);
    sprite.position.set(x, y);
  }
}

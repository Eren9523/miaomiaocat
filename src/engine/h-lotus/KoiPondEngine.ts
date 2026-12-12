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
import { FlowField } from "../accepted-h/FlowField";
import { FoodPellet } from "./FoodPellet";
import { pushGrainsFromMouth, resolveGrainCollisions } from "./foodPhysics";
import type { Point, PondBounds } from "../accepted-h/fishBehavior";
import { distance, isInsideEllipse, randomRange } from "../accepted-h/fishBehavior";
import { getFishTargetLengths } from "../accepted-h/fishGeometry";
import { KoiPigmentFilter, pondFishLength, selectKoi, isLayeredBed } from "./gardenPond";
import { InletFlowPatch } from "../accepted-h/InletFlowPatch";
import { LightGobo } from "../accepted-h/LightGobo";
import { PondBoundary } from "../accepted-h/PondBoundary";
import { PondLayerMesh, type PondLayerMeshKind } from "../accepted-h/PondLayerMesh";
import { resolvePondBase, type PondBaseConfig } from "../accepted-h/pondScene";
import { SunCausticMesh } from "../accepted-h/SunCausticMesh";
import { WaterCausticLayer } from "../accepted-h/WaterCausticLayer";
import { WaterCurrent } from "../accepted-h/WaterCurrent";
import { WaterFlowChannel } from "../accepted-h/WaterFlowChannel";
import { WaterRipples } from "./WaterRipples";
import { PondWaterDomain } from "./PondWaterDomain";
import { PondSunlight } from "./PondSunlight";
import { PondShadowMap } from "./PondShadowMap";
import { WaterGlaze } from "./WaterGlaze";
import { WaterfallPort } from "./WaterfallPort";
import { RimGrassLayer } from "./RimGrassLayer";
import { getPondRenderResolution } from "../pondRenderBudget";
import { LotusLayer } from "./LotusLayer";
import { LotusFlowerLayer } from "./LotusFlowerLayer";
import { attachLotusReview, type LotusReviewController } from "./lotusReview";
import { normalizeOptics, type WaterOptics } from "./waterOptics";
import { PondColorFilter } from "./PondColorFilter";
import { ShoreRefractionFilter } from "./ShoreRefractionFilter";
import { WaterSurface } from "../accepted-h/WaterSurface";
import { getVisibleWishLeafCount } from "../accepted-h/wishLeafFlow";
import { WishLeaf } from "../accepted-h/WishLeaf";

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

// Keep the original layer paths as identifiers and decode fallbacks.
const gardenTextures = new Map([
  ["/assets/pond-h/layered/v3/pond-base-green.png", "/assets/pond-lotus/rim-garden.webp"],
  ["/assets/pond-lotus/bed-diffuse-v1.png", "/assets/pond-lotus/bed-garden.webp"],
  ["/assets/pond-lotus/rim-grass-crisp-v1.png", "/assets/pond-lotus/grasses-garden.webp"],
  ["/assets/pond-h/layered/v3/lotus-flowers-clean.png", "/assets/pond-lotus/flowers-garden.webp"],
]);

type LoadedLayerTexture = {
  src: string;
  texture: Texture;
};

type PondTextureBundle = {
  base: Texture;
  diffuseBed: Texture | null;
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
  private visibility: IntersectionObserver | null = null;
  private readonly container: HTMLElement;
  private readonly onFeedRequest: (point: Point) => void;
  private readonly onWishLeafClick: (wish: PondWish) => void;
  private readonly scene = new Container();
  private readonly sceneColor = new PondColorFilter();
  private readonly waterColor = new PondColorFilter();
  private shoreRefraction: ShoreRefractionFilter | null = null;
  private readonly waterLayer = new Container();
  private readonly waterLightLayer = new Container();
  private readonly lightGobo = new LightGobo();
  private readonly waterEffectLayer = new Container();
  private readonly baseWaterMask = new Graphics();
  private readonly waterMask = new Graphics();
  private readonly waterCausticLayer = new WaterCausticLayer();
  private readonly currentLayer = new WaterCurrent();
  private readonly waterFlowLayer = new Container();
  private inletPulseCount = 0;
  private fishWakeCount = 0;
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
  private readonly inletPort = new WaterfallPort("in", false, this.waterRipples.displacement);
  private readonly outletPort = new WaterfallPort("out", false, this.waterRipples.displacement);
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
  private readonly fish: Fish[] = [];
  private readonly foods: FoodPellet[] = [];
  private foodSpawnCount = 0;
  private foodEatenCount = 0;
  private foodExpiredCount = 0;
  private foodContactCount = 0;
  private mouthContactCount = 0;
  private readonly leaves: WishLeaf[] = [];

  private background: Sprite | null = null;
  private baseLayerMaskSprite: Sprite | null = null;
  private waterLayerMaskSprite: Sprite | null = null;
  private boundaryMaskSprite: Sprite | null = null;
  private rippleMaskSprite: Sprite | null = null;
  private readonly baseLayerSprites: Sprite[] = [];
  private readonly rimMeshes: PondLayerMesh[] = [];
  private rimGrass: RimGrassLayer | null = null;
  private readonly plantMeshes: PondLayerMesh[] = [];
  private readonly plantShadowMeshes: PondLayerMesh[] = [];
  private boundary: PondBoundary | null = null;
  private waterDomain: PondWaterDomain | null = null;
  private sunCausticMesh: SunCausticMesh | PondSunlight | null = null;
  private waterGlaze: WaterGlaze | null = null;
  private pondShadowMap: PondShadowMap | null = null;
  private shadeAnchors: Point[] = [];
  private lotusLayer: LotusLayer | null = null;
  private flowerLayer: LotusFlowerLayer | null = null;
  private lotusReview: LotusReviewController | null = null;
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
  private readonly layeredBed = typeof window !== "undefined" && isLayeredBed(window.location.search);
  private baseRect = { x: 0, y: 0, w: 1, h: 1 };
  private viewportSize = { width: 0, height: 0 };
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
      if (this.layeredBed) leaf.view.hitArea = new Rectangle(-23, -23, 46, 46);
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
    this.waterRipples.injectAt(origin.x, origin.y, 2.7);
    const count = Math.floor(randomRange(5, 8));
    this.foodSpawnCount += count;

    for (let index = 0; index < count; index += 1) {
      const food = new FoodPellet(origin, this.bounds, this.boundary);
      this.foods.push(food);
      this.foodLayer.addChild(food.view);
    }

    for (const koi of this.fish) {
      koi.seekFoodAt(origin, this.foods, this.bounds, this.boundary);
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
    this.visibility?.disconnect();
    this.visibility = null;
    this.app.ticker.remove(this.update, this);
    this.lotusReview?.destroy();
    this.lotusReview = null;
    this.foods.splice(0).forEach((food) => food.destroy());
    this.fish.splice(0).forEach((fish) => fish.destroy());
    this.bakedTextures.splice(0).forEach((texture) => texture.destroy(true));
    this.leaves.splice(0).forEach((leaf) => leaf.destroy());
    this.inletFlow.destroy();
    this.outletFlow.destroy();
    this.inletPort.destroy();
    this.outletPort.destroy();
    this.waterFlowLayer.destroy();
    this.sunCausticMesh?.destroy();
    this.sunCausticMesh = null;
    this.waterGlaze?.destroy();
    this.waterGlaze = null;
    this.pondShadowMap?.destroy();
    this.pondShadowMap = null;
    this.baseLayer.destroy({ children: true });
    this.lotusLayer?.destroy();
    this.flowerLayer?.destroy();
    this.plantShadowLayer.destroy({ children: true });
    this.waterDecorLayer.destroy({ children: true });
    this.rimGrass?.destroy();
    this.rimLayer.destroy({ children: true });
    this.baseWaterMask.destroy();
    this.waterMask.destroy();
    this.baseLayerMaskSprite?.destroy();
    this.waterLayerMaskSprite?.destroy();
    this.boundaryMaskSprite?.destroy();
    this.rippleMaskSprite?.destroy();
    this.boundary?.destroy();
    this.waterDomain?.destroy();
    this.lightGobo.destroy();
    this.waterCausticLayer.destroy();
    this.currentLayer.destroy();
    this.waterSurface.destroy();
    this.waterRipples.destroy();
    this.sceneColor.destroy();
    this.waterColor.destroy();
    this.shoreRefraction?.destroy();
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

    if (this.layeredBed) {
      this.app.ticker.maxFPS = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 30 : 60;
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
    this.waterDomain = this.layeredBed && boundary ? new PondWaterDomain(boundary.maskTexture, textures.diffuseBed ?? textures.base) : null;
    if (this.waterDomain) this.shoreRefraction = new ShoreRefractionFilter(this.waterDomain.depthTexture, this.waterSurface.displacement, this.waterRipples.displacement);
    this.waterRipples.setBoundary(this.waterDomain ?? boundary);
    this.background = new Sprite(textures.base);
    this.prepareVideoBase(textures.base);
    this.baseLayer.removeChildren();
    this.baseLayerSprites.splice(0).forEach((sprite) => sprite.destroy());
    if (this.base.mediaType === "image" && boundary) {
      const refractedBottom = new Sprite(textures.diffuseBed ?? textures.base);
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
    if (this.waterDomain) this.pondShadowMap = new PondShadowMap(this.app.renderer, this.plantShadowLayer, this.shadowLayer);
    this.sunCausticMesh = this.layeredBed ? new PondSunlight(this.app.renderer, textures.diffuseBed ?? textures.base, this.waterDomain?.depthTexture ?? null, this.pondShadowMap?.texture) : new SunCausticMesh();
    if (this.waterDomain) this.waterGlaze = new WaterGlaze(this.waterDomain.maskTexture, this.waterSurface.displacement, this.waterRipples.displacement);
    if (this.sunCausticMesh instanceof PondSunlight) {
      this.baseLayerSprites.forEach(sprite => { sprite.visible = false; });
      this.baseLayer.addChild(this.sunCausticMesh.view);
    }
    this.baseLayerMaskSprite?.destroy();
    this.waterLayerMaskSprite?.destroy();
    this.boundaryMaskSprite?.destroy();
    this.rippleMaskSprite?.destroy();
    if (boundary) {
      const waterTexture = this.waterDomain?.maskTexture ?? boundary.maskTexture;
      this.baseLayerMaskSprite = new Sprite(waterTexture);
      this.baseLayerMaskSprite.eventMode = "none";
      this.baseLayerMaskSprite.renderable = false;
      this.waterLayerMaskSprite = null;
      this.boundaryMaskSprite = new Sprite(waterTexture);
      this.boundaryMaskSprite.eventMode = "none";
      this.boundaryMaskSprite.renderable = false;
      this.rippleMaskSprite = new Sprite(waterTexture);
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

      if (kind === "lotusLeaves") {
        this.lotusLayer = new LotusLayer(layer.texture, this.layeredBed);
        this.waterDecorLayer.addChild(this.lotusLayer.view);
        if (this.layeredBed) {
          this.plantShadowLayer.addChild(this.lotusLayer.shadows);
        }
        continue;
      }
      if (kind === "lotusFlowers") {
        this.flowerLayer = new LotusFlowerLayer(layer.texture, this.layeredBed);
        this.waterDecorLayer.addChild(this.flowerLayer.view);
        this.plantShadowLayer.addChild(this.flowerLayer.shadows);
        continue;
      }
      const mesh = new PondLayerMesh(layer.texture, kind, {
        amplitude: 0.46,
      });
      this.plantMeshes.push(mesh);
      this.waterDecorLayer.addChild(mesh.view);

      const shadow = new PondLayerMesh(layer.texture, kind, {
        alpha: 0.075,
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
      if (this.layeredBed) {
        this.rimGrass = new RimGrassLayer(layer.texture);
        this.rimLayer.addChild(this.rimGrass.view);
        continue;
      }
      const kind = this.getLayerKind(layer.src);
      if (!kind) {
        continue;
      }

      const mesh = new PondLayerMesh(layer.texture, kind, {
        amplitude: this.layeredBed ? 0.08 : 0.34,
      });
      this.rimMeshes.push(mesh);
      this.rimLayer.addChild(mesh.view);
    }
    this.leafTextures = {
      drifting: textures.wishLeaf,
      fulfilled: textures.wishLeafFulfilled,
    };
    if (this.layeredBed) {
      for (const texture of Object.values(this.leafTextures)) {
        texture.source.autoGenerateMipmaps = true;
        texture.source.style.mipmapFilter = "linear";
      }
    }
    if (!this.layeredBed) this.inletFlow.setTextures({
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
    if (this.waterDomain) {
      const portArtwork = textures.diffuseBed ?? textures.base;
      this.inletPort.setAppearance(portArtwork, this.waterDomain.maskTexture, 1.65);
      this.outletPort.setAppearance(portArtwork, this.waterDomain.maskTexture, 1.45);
      this.baseLayer.addChild(this.outletPort.waterLayer, this.outletPort.spillLayer, this.inletPort.spillLayer);
    } else {
      this.waterFlowLayer.addChild(this.inletFlow.container, this.outletFlow.container);
    }
    this.refractedBottomFilters[1].padding = 28;
    this.baseLayer.filters = [...(this.shoreRefraction ? [this.shoreRefraction] : this.refractedBottomFilters), this.waterColor];
    this.inletPort.waterLayer.filters = [this.waterColor];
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
    if (this.sunCausticMesh && !(this.sunCausticMesh instanceof PondSunlight)) {
      this.waterEffectLayer.addChild(this.sunCausticMesh.view);
    }
    this.waterEffectLayer.addChild(this.waterSurface.caustics);
    if (this.layeredBed) {
      this.waterCausticLayer.container.visible = false;
      this.currentLayer.view.visible = false;
      this.waterSurface.caustics.visible = false;
    }
    // Inlet/outlet flow sits BELOW the caustic net.
    this.waterLayer.addChild(this.waterFlowLayer);
    // The caustics live inside waterLightLayer, which is masked by the gobo so
    // the moving sunlight only appears as dappled patches in the pond centre
    // (radial fade + drifting low-frequency holes) instead of a flat white
    // sheet that whitens the whole surface. Mask on the wrapper, filters on the
    // inner waterEffectLayer (separate nodes).
    this.waterLightLayer.addChild(this.waterEffectLayer);
    this.waterLightLayer.mask = this.layeredBed ? null : this.lightGobo.sprite;
    this.waterLayer.addChild(this.waterLightLayer);
    this.scene.addChild(this.lightGobo.sprite);
    this.scene.addChild(this.waterLayer);
    if (this.waterDomain) this.scene.addChild(this.inletPort.waterLayer);
    if (!this.pondShadowMap) {
      this.scene.addChild(this.plantShadowLayer);
      this.scene.addChild(this.shadowLayer);
    }
    this.scene.addChild(this.fishLayer);
    if (this.waterGlaze) this.scene.addChild(this.waterGlaze.view);
    this.scene.addChild(this.rippleLayer);
    this.scene.addChild(this.waterDecorLayer);
    this.scene.addChild(this.wishLeafLayer);
    this.scene.addChild(this.rimLayer);
    this.scene.addChild(this.foodLayer);
    this.scene.filters = [this.sceneColor];
    this.app.stage.addChild(this.scene);

    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = new Rectangle(0, 0, this.app.screen.width, this.app.screen.height);
    this.app.stage.on("pointertap", this.handlePointerTap, this);

    this.resizeScene();
    this.currentLayer.reset(this.bounds);
    this.createFish(textures.fish);
    this.pondShadowMap?.update();
    this.app.ticker.add(this.update, this);
    if (this.layeredBed && typeof IntersectionObserver !== "undefined") {
      this.visibility = new IntersectionObserver(([entry]) => {
        if (!entry || this.destroyed) return;
        if (entry.isIntersecting) this.app.start();
        else this.app.stop();
      });
      this.visibility.observe(this.container);
    }
    this.container.dataset.lotusVersion = this.layeredBed ? "garden-21" : "H-lotus-20";
    this.setOptics(normalizeOptics({ depth: 1.15 }));
    this.container.dataset.lotusBed = this.layeredBed ? "layered" : "baked";
    if (this.lotusLayer) {
      this.lotusReview = attachLotusReview(this.container, this.lotusLayer, {
        ripple: point => this.disturbWaterAt(point, 5),
        feed: point => this.feedAt(point),
        foodCount: () => this.foods.filter(food => !food.eaten).length,
        foodState: () => ({
          spawned: this.foodSpawnCount,
          eaten: this.foodEatenCount + this.foods.filter(food => food.eaten).length,
          expired: this.foodExpiredCount,
          contacts: this.foodContactCount,
          mouthContacts: this.mouthContactCount,
          oldestSeconds: this.foods.reduce((age, food) => food.eaten ? age : Math.max(age, food.afloatSeconds), 0),
          grains: this.foods.filter(food => !food.eaten).slice(0, 16).map(food => ({ x: food.position.x, y: food.position.y, radius: food.collisionRadius })),
        }),
        flowerRipple: () => { if (this.flowerLayer) this.disturbWaterAt(this.flowerLayer.wavePoint(), 5); },
        flowerState: () => this.flowerLayer?.snapshot() ?? [],
        fishes: this.fish,
        layeredBed: this.layeredBed,
        setDepthEnabled: enabled => {
          if (this.sunCausticMesh instanceof PondSunlight) this.sunCausticMesh.setDepthEnabled(enabled);
          this.container.dataset.opticsMode = enabled ? "optical" : "original-color";
        },
        setOptics: value => this.setOptics(value),
        setSceneColor: value => { this.sceneColor.setColor(value); },
        setWaterColor: value => { this.waterColor.setColor(value); },
        inletRipple: () => this.disturbWaterAt(this.inletPort.landingPoint(), 5),
        outletFeed: () => this.feedAt(this.boundary?.clamp(this.flowField.outlet, 12) ?? this.flowField.outlet),
        setLightEnabled: enabled => {
          if (this.sunCausticMesh instanceof PondSunlight) this.sunCausticMesh.setCausticsEnabled(enabled);
          else this.waterLightLayer.visible = enabled;
        },
        setWeather: weather => {
          if (this.sunCausticMesh instanceof PondSunlight) this.sunCausticMesh.setWeather(weather);
          this.waterGlaze?.setWeather(weather);
        },
        outletRipple: () => this.disturbWaterAt(this.outletSamplePoint(), 4),
        waterState: () => ({
          inletPulses: this.inletPulseCount,
          inletHeight: this.waterRipples.sampleAt(this.inletPort.landingPoint()).height,
          fishWakes: this.fishWakeCount,
          outletHeight: this.waterRipples.sampleAt(this.outletSamplePoint()).height,
          outletInside: this.waterDomain?.contains(this.outletSamplePoint()) ?? false,
        }),
      });
    }
  }

  private setOptics(value: WaterOptics) {
    if (!(this.sunCausticMesh instanceof PondSunlight)) return;
    const optics = normalizeOptics(value);
    this.sunCausticMesh.setOptics(optics);
    this.container.dataset.opticalDepth = String(optics.depth);
    this.container.dataset.sunFocus = String(optics.focus);
  }

  private getFishAssets() {
    // Random, non-repeating subset so the pond shows a different cast each load.
    const count = this.isMobile ? 5 : 7;
    const entries = ASSETS.fish.map((src, index) => ({
      key: `fish.${index}`,
      label: `koi texture koi-${String(index + 1).padStart(2, "0")}`,
      src: this.isMobile || this.layeredBed ? MOBILE_ASSETS.fish[index] : src,
      fallbackSrc: this.isMobile || this.layeredBed ? src : undefined,
    }));

    const mixed = this.shuffle(entries);
    return this.layeredBed ? selectKoi(mixed, count) : mixed.slice(0, count);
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
    const flowAssets = this.layeredBed ? [] : Object.entries(ASSETS.flow).map(([key, src]) => ({
      key: `flow.${key}`,
      label: `inlet flow asset ${key}`,
      src,
    }));
    const rimSources = this.layeredBed ? ["/assets/pond-lotus/rim-grass-crisp-v1.png"] : (this.base.rimLayers ?? []);
    const rimAssets = rimSources.map((src, index) => ({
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
      ...(this.layeredBed ? [{ key: "diffuseBed", label: "unbaked diffuse pond bed", src: "/assets/pond-lotus/bed-diffuse-v1.png" }] : []),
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
      entries.map(async (entry) => {
        const optimized = this.layeredBed && gardenTextures.get(entry.src);
        const request = optimized ? { ...entry, src: optimized, fallbackSrc: entry.src } : entry;
        return [entry.key, await this.loadTextureEntry(request)] as const;
      })
    );
    const textures = Object.fromEntries(pairs) as Record<string, Texture>;

    return {
      base: textures.base,
      diffuseBed: textures.diffuseBed ?? null,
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
    if (this.layeredBed) return getPondRenderResolution(deviceRatio, this.isMobile);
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
      const targetLength = this.layeredBed
        ? pondFishLength(this.baseRect.w, index, this.isMobile)
        : lengths[index % lengths.length];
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
    const target = RenderTexture.create({ width, height, autoGenerateMipmaps: this.layeredBed });
    const sprite = new Sprite(source);
    sprite.anchor.set(0.5);
    sprite.rotation = (quarterTurns * Math.PI) / 2;
    sprite.position.set(width / 2, height / 2);
    const pigment = this.layeredBed ? new KoiPigmentFilter() : null;
    if (pigment) sprite.filters = [pigment];
    this.app.renderer.render({ container: sprite, target });
    if (pigment) {
      target.source.updateMipmaps();
      sprite.filters = null;
      pigment.destroy();
    }
    sprite.destroy();
    this.bakedTextures.push(target);

    return target;
  }

  private handlePointerTap(event: FederatedPointerEvent) {
    const point = event.global;
    const local = this.scene.toLocal(point);

    if (!(this.waterDomain?.contains(local) ?? this.isPointInsidePond(local, 16))) {
      return;
    }

    this.disturbWaterAt(local, 5);

    if (this.isPointInsidePond(local, 16)) this.onFeedRequest({ x: local.x, y: local.y });
  }

  private disturbWaterAt(point: Point, strength: number) {
    this.currentLayer.pulseAt(point, this.bounds);
    this.waterRipples.injectAt(point.x, point.y, strength);
    if (!this.layeredBed) {
      this.inletFlow.pulse();
      this.outletFlow.pulse();
    }
  }

  private update(ticker: { deltaMS: number }) {
    if (this.destroyed) {
      return;
    }

    this.resizeScene();
    if (this.lotusReview?.paused) {
      this.pondShadowMap?.update();
      return;
    }
    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.05);
    this.elapsed += deltaSeconds;

    if (!this.layeredBed) this.currentLayer.update(deltaSeconds, this.elapsed, this.bounds, this.flowField);
    if (this.waterDomain) {
      this.inletPort.update(deltaSeconds, this.elapsed, (point, strength) => {
        if (!this.waterDomain?.contains(point)) return;
        this.waterRipples.injectAt(point.x, point.y, strength);
        this.inletPulseCount++;
      });
      this.outletPort.update(deltaSeconds, this.elapsed, () => {});
    } else {
      this.waterCausticLayer.update(deltaSeconds, this.elapsed);
      this.inletFlow.update(deltaSeconds, this.elapsed);
      this.outletFlow.update(deltaSeconds, this.elapsed);
    }
    this.waterSurface.update(deltaSeconds);
    this.shoreRefraction?.update();
    this.lightGobo.update(deltaSeconds);

    for (let index = this.foods.length - 1; index >= 0; index -= 1) {
      const grain = this.foods[index];
      const drain = this.boundary?.clamp(this.flowField.outlet, grain.collisionRadius + 6) ?? this.flowField.outlet;
      if (distance(grain.position, drain) < Math.min(this.bounds.rx, this.bounds.ry) * 0.12) grain.retire();
      const wasFalling = grain.afloatSeconds < 0.32;
      if (grain.update(deltaSeconds, this.bounds, this.boundary, this.flowField.getVelocity(grain.position, this.bounds, this.elapsed), this.waterRipples.sampleAt(grain.position))) {
        const [food] = this.foods.splice(index, 1);
        if (food.eaten) this.foodEatenCount++;
        else this.foodExpiredCount++;
        food.destroy();
      } else if (wasFalling && grain.afloatSeconds >= 0.32) {
        this.waterRipples.injectAt(grain.position.x, grain.position.y, 0.65);
      }
    }
    for (let pass = 0; pass < 2; pass++) this.foodContactCount += resolveGrainCollisions(this.foods);
    for (const food of this.foods) food.constrainAndSync(this.bounds, this.boundary);

    const controlledFish = this.lotusReview?.beforeFishUpdate(deltaSeconds);
    for (const fish of this.fish) {
      if (fish === controlledFish) continue;
      const mouthBefore = fish.getMouthPosition();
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
      this.mouthContactCount += pushGrainsFromMouth(this.foods.filter(food => food.available && !fish.isDrawingFood(food)), mouthBefore, fish.getMouthPosition(), fish.getMouthRadius(), deltaSeconds);
    }
    for (let pass = 0; pass < 3; pass++) this.foodContactCount += resolveGrainCollisions(this.foods);
    for (const food of this.foods) food.constrainAndSync(this.bounds, this.boundary);
    this.waterRipples.update(deltaSeconds);
    this.waterGlaze?.update(this.elapsed);
    this.lotusLayer?.update(deltaSeconds, this.elapsed, this.fish, point => this.waterRipples.sampleAt(point));
    this.flowerLayer?.update(deltaSeconds, this.elapsed, point => this.waterRipples.sampleAt(point));
    this.rimGrass?.update(this.elapsed);
    this.updatePlantMeshes(this.elapsed, deltaSeconds);
    this.pondShadowMap?.update();
    this.sunCausticMesh?.update(this.elapsed);

    for (let index = this.leaves.length - 1; index >= 0; index -= 1) {
      const leaf = this.leaves[index];
      leaf.update(deltaSeconds, this.elapsed, this.bounds, this.flowField, this.leaves);
      if (leaf.isArchivedVisual) {
        const [removed] = this.leaves.splice(index, 1);
        removed.destroy();
      }
    }
    this.lotusReview?.afterUpdate(deltaSeconds);
  }

  private handleFishTailWake(point: Point, strength: number) {
    if (!(this.waterDomain ? this.waterDomain.contains(point) : this.isPointInsidePond(point, 10))) {
      return;
    }

    this.waterRipples.injectAt(point.x, point.y, strength * 1.05);
    this.fishWakeCount++;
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
    if (this.waterDomain) {
      this.inletPort.setGeometry({ x: this.baseRect.x + this.baseRect.w * 0.235, y: this.baseRect.y + this.baseRect.h * 0.14 }, { x: 0.36, y: 0.93 }, unit * 0.21, this.baseRect);
      this.outletPort.setGeometry(this.flowField.outlet, { x: 0.24, y: 0.97 }, unit * 0.23, this.baseRect);
      return;
    }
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
    if (screen.width === this.viewportSize.width && screen.height === this.viewportSize.height) return;
    this.viewportSize = { width: screen.width, height: screen.height };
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
    this.pondShadowMap?.resize(this.baseRect);
    this.waterGlaze?.resize(this.baseRect);
    this.lotusLayer?.resize(this.baseRect);
    this.flowerLayer?.resize(this.baseRect);
    this.rimGrass?.resize(this.baseRect);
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
    if (this.waterDomain) this.waterDomain.rect = rect;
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


    if (this.hasBoundsChanged(previousBounds, this.bounds)) {
      if (this.layeredBed) {
        this.fish.forEach((fish, index) => {
          fish.reflow(previousBounds, this.bounds, pondFishLength(rect.w, index, this.isMobile));
          this.lotusLayer?.resetFishContact(fish);
        });
      }
      for (const food of this.foods) {
        food.position.x = this.bounds.cx + (food.position.x - previousBounds.cx) * this.bounds.rx / Math.max(1, previousBounds.rx);
        food.position.y = this.bounds.cy + (food.position.y - previousBounds.cy) * this.bounds.ry / Math.max(1, previousBounds.ry);
        food.constrainAndSync(this.bounds, this.boundary);
        Object.assign(food.previousPosition, food.position);
      }
      for (const leaf of this.leaves) {
        leaf.reflowBounds(previousBounds, this.bounds);
      }
    }

    this.waterSurface.resize(screen.width, screen.height, this.bounds, this.flowField);
    this.lightGobo.resize(this.bounds);
    this.waterRipples.resize(screen.width, screen.height);
    this.shoreRefraction?.resize(this.baseRect);
    this.waterGlaze?.update(this.elapsed);
    this.pondShadowMap?.update();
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

  private outletSamplePoint() {
    return { x: this.baseRect.x + this.baseRect.w * 0.77, y: this.baseRect.y + this.baseRect.h * 0.92 };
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

import {
  Application,
  Assets,
  Container,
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
import { clampToEllipse, distance, isInsideEllipse, normalize, randomRange } from "./fishBehavior";
import { getFishTargetLengths } from "./fishGeometry";
import { LAYERED_KOI, type LayeredKoiConfig } from "./layeredFish";
import { LightGobo } from "./LightGobo";
import { PlantMotionField } from "./PlantMotionField";
import { PondBoundary } from "./PondBoundary";
import { PondLayerMesh, type PondLayerMeshKind } from "./PondLayerMesh";
import { resolvePondBase, type PondBaseConfig } from "./pondScene";
import { getPondRenderResolution } from "./pondRenderBudget";
import "pixi.js/unsafe-eval";

import {
  FishWake,
  LeafEntryRipple,
  LotusContactRipple,
  Ripple,
  type SurfaceDisturbance,
} from "./Ripple";
import { getSunCausticTextureSize, SunCausticMesh } from "./SunCausticMesh";
import { WaterCausticLayer } from "./WaterCausticLayer";
import { WaterCurrent } from "./WaterCurrent";
import { WaterfallPort } from "./WaterfallPort";
import { WaterRipples } from "./WaterRipples";
import { WaterSurface } from "./WaterSurface";
import { WaterArtworkMesh } from "./WaterArtworkMesh";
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

type LoadedLayeredKoi = {
  config: LayeredKoiConfig;
  body: Texture;
  pecL: Texture;
  pecR: Texture;
};

type PondTextureBundle = {
  base: Texture;
  bottom: Texture | null;
  baseLayers: LoadedLayerTexture[];
  rim: LoadedLayerTexture[];
  waterDecor: LoadedLayerTexture[];
  sunCaustic: Texture | null;
  flow: Record<keyof typeof ASSETS.flow, Texture>;
  wishLeaf: Texture;
  wishLeafFulfilled: Texture;
};

const LOCAL_ASSET_ORIGIN = /^(https?:)?\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i;

const ASSETS = {
  flow: {
    inletMask: "/assets/koi-pond/flow/inlet-mask.webp",
    flowNoise: "/assets/koi-pond/flow/flow-noise.webp",
    flowStreak: "/assets/koi-pond/flow/flow-streak.webp",
    displacementNoise: "/assets/koi-pond/flow/displacement-noise.webp",
  },
  wishLeaf: "/assets/koi-pond/wish-leaf.webp",
  wishLeafFulfilled: "/assets/koi-pond/wish-leaf-fulfilled.webp",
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
  private readonly refractionWaterMask = new Graphics();
  private readonly waterCausticLayer = new WaterCausticLayer();
  private readonly currentLayer = new WaterCurrent();
  private readonly waterFlowLayer = new Container();
  private readonly portSpillLayer = new Container();
  private readonly portWaterLayer = new Container();
  private readonly inPort: WaterfallPort;
  private readonly outPort: WaterfallPort;
  private readonly waterSurface = new WaterSurface();
  private readonly waterRipples = new WaterRipples();
  private readonly waterFilters = [this.waterSurface.filter, this.waterRipples.filter];
  private readonly refractionFilters = [
    this.waterSurface.refractionFilter,
    this.waterRipples.refractionFilter,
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
  private readonly ripples: SurfaceDisturbance[] = [];
  private readonly fish: Fish[] = [];
  private readonly foods: FoodPellet[] = [];
  private readonly leaves: WishLeaf[] = [];
  private readonly plantMotionField = new PlantMotionField();

  private background: Sprite | null = null;
  private refractedWaterBase: Sprite | WaterArtworkMesh["view"] | null = null;
  private waterArtwork: WaterArtworkMesh | null = null;
  private bottomArtwork: WaterArtworkMesh | null = null;
  private portSpillMask: Sprite | null = null;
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
  private layoutSize = { width: 0, height: 0 };
  private layoutUpdates = 0;
  private readonly bakedTextures: Texture[] = [];

  private constructor(options: KoiPondEngineOptions) {
    this.container = options.container;
    this.onFeedRequest = options.onFeedRequest;
    this.onWishLeafClick = options.onWishLeafClick;
    this.inPort = new WaterfallPort("in", this.isMobile);
    this.outPort = new WaterfallPort("out", this.isMobile);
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
        this.flowField,
        (point, direction, strength) => this.handleWishLeafEntry(point, direction, strength)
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
    this.app.stop();
    this.videoElement?.pause();
    this.videoElement = null;
    this.app.ticker.remove(this.update, this);
    this.ripples.splice(0).forEach((ripple) => ripple.destroy());
    this.foods.splice(0).forEach((food) => food.destroy());
    this.fish.splice(0).forEach((fish) => fish.destroy());
    this.bakedTextures.splice(0).forEach((texture) => texture.destroy(true));
    this.leaves.splice(0).forEach((leaf) => leaf.destroy());
    this.inPort.destroy();
    this.outPort.destroy();
    this.portWaterLayer.destroy();
    this.waterFlowLayer.destroy();
    this.portSpillLayer.destroy();
    this.baseLayer.destroy({ children: true });
    this.plantShadowLayer.destroy({ children: true });
    this.waterDecorLayer.destroy({ children: true });
    this.rimLayer.destroy({ children: true });
    this.baseWaterMask.destroy();
    this.waterMask.destroy();
    this.refractionWaterMask.destroy();
    if (this.waterArtwork) this.waterArtwork.destroy();
    else this.refractedWaterBase?.destroy();
    this.bottomArtwork?.destroy();
    if (this.bottomArtwork) this.background?.destroy();
    this.portSpillMask?.destroy();
    this.baseLayerMaskSprite?.destroy();
    this.waterLayerMaskSprite?.destroy();
    this.boundaryMaskSprite?.destroy();
    this.rippleMaskSprite?.destroy();
    this.sunCausticMesh?.destroy();
    this.lightGobo.destroy();
    this.waterCausticLayer.destroy();
    this.currentLayer.destroy();
    this.waterSurface.destroy();
    this.waterRipples.destroy();
    this.app.destroy(
      { removeView: true, releaseGlobalResources: true },
      { children: true, texture: false, textureSource: false }
    );
    // The alpha-mask texture must outlive every sprite that references it.
    // Destroying it before app/scene teardown can leave AlphaMaskPipe holding a
    // null resource during React fast refresh.
    this.boundary?.destroy();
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
    // Water and fish motion are time-based, so high-refresh displays do not
    // gain fidelity from running the full simulation at 120–240 updates/sec.
    // Cap work at 60 FPS to protect battery and thermals while preserving the
    // intended motion speed through ticker.deltaMS.
    this.app.ticker.maxFPS = 60;
    this.app.canvas.dataset.koiTickerMaxFps = String(this.app.ticker.maxFPS);

    if (this.destroyed) {
      this.app.destroy({ removeView: true }, { children: true });
      return;
    }

    this.app.canvas.className = "block h-full w-full";
    this.app.canvas.style.imageRendering = "auto";
    this.container.replaceChildren(this.app.canvas);

    const [textures, boundary, layeredFish] = await Promise.all([
      this.loadPondTextures(),
      this.loadBoundary(),
      this.loadLayeredFishTextures(),
    ]);

    if (this.destroyed) {
      return;
    }

    this.boundary = boundary;
    this.waterRipples.setBoundary(boundary);
    this.background = new Sprite(textures.base);
    const waterTexture = textures.bottom ?? textures.base;
    this.bottomArtwork = textures.bottom && boundary
      ? new WaterArtworkMesh(textures.bottom, boundary.maskTexture, 0, textures.base)
      : null;
    const softenArtwork = boundary && this.base.layoutSize && this.base.mediaType !== "video"
      && new URLSearchParams(window.location.search).get("water") !== "original";
    this.waterArtwork = softenArtwork
      ? new WaterArtworkMesh(waterTexture, boundary.maskTexture, this.base.waterDetailStrength)
      : null;
    this.refractedWaterBase = this.waterArtwork?.view ?? new Sprite(waterTexture);
    this.refractedWaterBase.eventMode = "none";
    this.refractedWaterBase.filters = this.refractionFilters;
    this.prepareVideoBase(textures.base);
    this.baseLayer.removeChildren();
    this.baseLayerSprites.splice(0).forEach((sprite) => sprite.destroy());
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
    const sunCausticTextureSize = getSunCausticTextureSize(this.isMobile);
    this.sunCausticMesh = new SunCausticMesh(sunCausticTextureSize, this.base.sunCausticStrength);
    this.app.canvas.dataset.koiSunCausticTextureSize = String(sunCausticTextureSize);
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
        source: layer.src,
      });
      this.plantMeshes.push(mesh);
      this.waterDecorLayer.addChild(mesh.view);

      const shadow = new PondLayerMesh(layer.texture, kind, {
        alpha: kind === "lotusLeaves" ? 0.16 : 0.075,
        tint: 0x153739,
        offsetX: 4,
        offsetY: 7,
        amplitude: 0.24,
        source: layer.src,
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
        source: layer.src,
      });
      this.rimMeshes.push(mesh);
      this.rimLayer.addChild(mesh.view);
    }
    this.leafTextures = {
      drifting: textures.wishLeaf,
      fulfilled: textures.wishLeafFulfilled,
    };
    this.background.eventMode = "none";
    this.refractionWaterMask.eventMode = "none";
    // Pixi excludes assigned masks from the normal scene automatically. A
    // non-renderable Graphics mask produces an empty stencil in Pixi v8.
    this.refractionWaterMask.renderable = true;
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
    // Use a stencil Graphics mask for the refracted copy. The exact alpha mask
    // is still used for interaction/ripples, while the slightly inset ellipse
    // stays under the stone rim and avoids a second AlphaMaskPipe pass.
    this.refractedWaterBase.mask = this.refractionWaterMask;
    this.waterFlowLayer.eventMode = "none";
    this.portSpillLayer.eventMode = "none";
    // Refract the painted channel below the fish. Each material samples the
    // water mask itself, leaving the stone lips still and in front of the flow.
    this.portWaterLayer.eventMode = "none";
    this.inPort.setAppearance(waterTexture, boundary?.maskTexture ?? Texture.WHITE);
    this.outPort.setAppearance(waterTexture, boundary?.maskTexture ?? Texture.WHITE);
    this.portWaterLayer.addChild(this.inPort.waterLayer, this.outPort.waterLayer);
    this.portSpillLayer.addChild(this.inPort.spillLayer, this.outPort.spillLayer);
    if (boundary) {
      this.portSpillMask = new Sprite(boundary.maskTexture);
      this.portSpillMask.eventMode = "none";
      this.portSpillLayer.mask = this.portSpillMask;
    }
    this.baseLayer.filters = null;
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
    this.scene.addChild(this.bottomArtwork?.view ?? this.background);
    this.scene.addChild(this.refractionWaterMask);
    this.scene.addChild(this.refractedWaterBase);
    if (this.baseLayerMaskSprite) {
      this.scene.addChild(this.baseLayerMaskSprite);
    }
    this.scene.addChild(this.baseLayer);
    this.scene.addChild(this.portWaterLayer);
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
    this.scene.addChild(this.shadowLayer);
    // Bottom shadows and fish are submerged. Surface light crosses the whole
    // body and fins; floating plants shade them instead of sitting below them.
    this.scene.addChild(this.fishLayer);
    this.scene.addChild(this.waterLayer);
    this.scene.addChild(this.plantShadowLayer);
    // Wishes float on the surface and must occlude fish passing underneath.
    this.scene.addChild(this.wishLeafLayer);
    this.scene.addChild(this.waterDecorLayer);
    this.scene.addChild(this.rimLayer);
    this.scene.addChild(this.portSpillLayer);
    if (this.portSpillMask) this.scene.addChild(this.portSpillMask);
    this.scene.addChild(this.foodLayer);
    this.scene.addChild(this.rippleLayer);
    this.app.stage.addChild(this.scene);

    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = new Rectangle(0, 0, this.app.screen.width, this.app.screen.height);
    this.app.stage.on("pointertap", this.handlePointerTap, this);

    this.resizeScene();
    this.currentLayer.reset(this.bounds);
    this.setupLayeredFish(layeredFish);
    this.app.ticker.add(this.update, this);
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

    const texture = this.isMobile && this.base.mobileTexture
      ? this.base.mobileTexture
      : this.base.texture;

    return {
      key: "base",
      label: `pond-bg/base ${texture}`,
      src: texture,
    };
  }

  private async loadPondTextures(): Promise<PondTextureBundle> {
    const baseAsset = this.getBaseAssetEntry();
    const bottomSource = this.isMobile && this.base.mobileBottomTexture
      ? this.base.mobileBottomTexture : this.base.bottomTexture;
    const bottomAsset = bottomSource
      ? { key: "bottom", label: "registered sunny pond bottom", src: bottomSource }
      : null;
    const baseLayerSources = this.isMobile && this.base.mobileBaseLayers
      ? this.base.mobileBaseLayers
      : this.base.baseLayers ?? [];
    const rimSources = this.isMobile && this.base.mobileRimLayers
      ? this.base.mobileRimLayers
      : this.base.rimLayers ?? [];
    const waterDecorSources = this.isMobile && this.base.mobileWaterDecorLayers
      ? this.base.mobileWaterDecorLayers
      : this.base.waterDecorLayers ?? [];
    const baseLayerAssets = baseLayerSources.map((src, index) => ({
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
    const rimAssets = rimSources.map((src, index) => ({
      key: `rim.${index}`,
      label: `pond rim layer ${index + 1}`,
      src,
    }));
    const waterDecorAssets = waterDecorSources.map((src, index) => ({
      key: `waterDecor.${index}`,
      label: `pond water decor layer ${index + 1}`,
      src,
    }));
    const entries: PondAssetEntry[] = [
      baseAsset,
      ...(bottomAsset ? [bottomAsset] : []),
      ...baseLayerAssets,
      ...(sunCausticAsset ? [sunCausticAsset] : []),
      ...rimAssets,
      ...waterDecorAssets,
      ...flowAssets,
      { key: "wishLeaf", label: "wish-leaf", src: ASSETS.wishLeaf },
      { key: "wishLeafFulfilled", label: "wish-leaf-fulfilled", src: ASSETS.wishLeafFulfilled },
    ];

    this.assertNoLocalAssetUrls(entries);
    const pairs = await Promise.all(
      entries.map(async (entry) => [entry.key, await this.loadTextureEntry(entry)] as const)
    );
    const textures = Object.fromEntries(pairs) as Record<string, Texture>;

    return {
      base: textures.base,
      bottom: bottomAsset ? textures.bottom : null,
      baseLayers: baseLayerAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      rim: rimAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      waterDecor: waterDecorAssets.map((asset) => ({ src: asset.src, texture: textures[asset.key] })),
      sunCaustic: sunCausticAsset ? textures.sunCaustic : null,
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
    try {
      return await PondBoundary.fromUrl(entry.src);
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
    const parser = phase === "fallback" ? entry.fallbackParser : entry.parser;
    const data = phase === "fallback" ? entry.fallbackData : entry.data;
    const assetSource = parser ? { src, parser, data } : src;

    try {
      return (await Assets.load(assetSource, {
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
    } catch (error) {
      throw new Error(`Koi pond asset failed to load: ${entry.label} (${src}) - ${formatAssetError(error)}`);
    }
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
    return getPondRenderResolution(window.devicePixelRatio, this.isMobile);
  }

  private async loadLayeredFishTextures(): Promise<LoadedLayeredKoi[]> {
    const loaded = await Promise.all(
      LAYERED_KOI.map(async (config) => {
        try {
          const [body, pecL, pecR] = (await Promise.all([
            Assets.load(config.body),
            Assets.load(config.pecL),
            Assets.load(config.pecR),
          ])) as [Texture, Texture, Texture];
          return { config, body, pecL, pecR };
        } catch (error) {
          console.error("[KoiPond] layered koi failed to load", config.body, error);
          return null;
        }
      }),
    );

    return loaded.filter((fish): fish is LoadedLayeredKoi => fish !== null);
  }

  private setupLayeredFish(layeredFish: LoadedLayeredKoi[]) {
    const lengths = getFishTargetLengths(this.isMobile);
    const speeds = this.isMobile ? [42, 35, 39] : [44, 38, 48];
    const spawnPoints: Point[] = [];

    for (let index = 0; index < layeredFish.length; index += 1) {
      const { config, body, pecL, pecR } = layeredFish[index];
      const baked = this.bakeRotated(body, 1);
      const targetLength = lengths[index % lengths.length];
      const spawnPoint = this.getDistributedFishSpawnPoint(
        index,
        layeredFish.length,
        spawnPoints,
      );
      spawnPoints.push(spawnPoint);
      const fish = new Fish(
        baked,
        this.bounds,
        this.boundary,
        targetLength / baked.width,
        speeds[index % speeds.length],
        {
          spawnPoint,
          spawnIndex: index,
          spawnCount: layeredFish.length,
          onTailWake: (point, direction, strength) =>
            this.handleFishTailWake(point, direction, strength),
          fins: { textures: { pecL, pecR }, config },
        }
      );
      this.fish.push(fish);
      this.shadowLayer.addChild(fish.shadow);
      this.fishLayer.addChild(fish.view);
    }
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
    this.inPort.update(deltaSeconds, this.elapsed, this.injectPortRipple);
    this.outPort.update(deltaSeconds, this.elapsed, this.injectPortRipple);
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
    this.addSurfaceDisturbance(new Ripple(x, y, maxRadius, duration));
  }

  private addSurfaceDisturbance(disturbance: SurfaceDisturbance) {
    this.ripples.push(disturbance);
    this.rippleLayer.addChild(disturbance.view);
  }

  private handleFishTailWake(point: Point, direction: Point, strength: number) {
    if (!this.isPointInsidePond(point, 10)) {
      return;
    }

    this.waterRipples.injectWakeAt(point.x, point.y, direction, 1.15 + strength * 1.85);
    this.addSurfaceDisturbance(new FishWake(point, direction, strength));
  }

  private handleWishLeafEntry(point: Point, direction: Point, strength: number) {
    // A leaf gets only one entry callback. Its generic flow threshold can cross
    // just outside an irregular activity-mask cell, especially in the wider
    // desktop layout, so project that one-shot contact to the nearest wet point
    // instead of silently losing the effect forever.
    const entryPoint = this.isPointInsidePond(point, 3)
      ? point
      : this.boundary?.clamp(point, 3) ?? clampToEllipse(point, this.bounds, 3);

    this.waterRipples.injectLeafEntryAt(
      entryPoint.x,
      entryPoint.y,
      direction,
      1 + strength * 1.35
    );
    this.addSurfaceDisturbance(new LeafEntryRipple(entryPoint, direction, strength));
  }

  /** Feed a waterfall-port disturbance into the shared height-field ripple sim
   *  so real waves spread from the inlet/outlet mouth. */
  private injectPortRipple = (point: Point, strength: number) => {
    this.waterRipples.injectAt(point.x, point.y, strength);
  };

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

      this.bumpLotusAt(anchor, bestStrength, bestPoint);
      const outwardNormal = normalize({
        x: bestPoint.x - anchor.x,
        y: bestPoint.y - anchor.y,
      });
      const contactDistance = Math.min(
        influenceRadius * 0.42,
        Math.max(12, distance(bestPoint, anchor) * 0.52)
      );
      const contactPoint = {
        x: anchor.x + outwardNormal.x * contactDistance,
        y: anchor.y + outwardNormal.y * contactDistance,
      };
      if (this.isPointInsidePond(contactPoint, 4)) {
        this.waterRipples.injectContactAt(
          contactPoint.x,
          contactPoint.y,
          outwardNormal,
          0.82 + bestStrength * 1.3
        );
        this.addSurfaceDisturbance(
          new LotusContactRipple(contactPoint, outwardNormal, bestStrength)
        );
      }
      this.leafBumpCooldowns[index] = 0.42 + bestStrength * 0.32;
    }
  }

  private bumpLotusAt(point: Point, strength: number, sourcePoint: Point) {
    const radius = Math.max(66, Math.min(this.bounds.rx, this.bounds.ry) * 0.18);
    for (const mesh of this.plantMeshes) {
      mesh.bumpAt(point, 0.72 + strength * 0.85, radius, 1.2, sourcePoint);
    }
    for (const mesh of this.plantShadowMeshes) {
      mesh.bumpAt(point, 0.26 + strength * 0.35, radius, 1.2, sourcePoint);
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
    // Prefer art-aligned flow directions from the base config; fall back to the
    // center-relative default. (Inlet pours into the pond, outlet down the spout.)
    const norm = (v: { x: number; y: number }) => {
      const len = Math.max(0.0001, Math.hypot(v.x, v.y));
      return { x: v.x / len, y: v.y / len };
    };
    const inletDir = this.base.inletDir ? norm(this.base.inletDir) : this.flowField.getInletDirection(this.bounds);
    const outletDir = this.base.outletDir ? norm(this.base.outletDir) : this.flowField.getOutletDirection(this.bounds);

    // The pour emerges from the stone spillway gap (`inletMouth`), which may sit
    // apart from the flow-field inlet that seeds currents / leaf drift.
    const mouthFrac = this.base.inletMouth ?? this.base.inlet;
    const mouth = {
      x: this.baseRect.x + mouthFrac.x * this.baseRect.w,
      y: this.baseRect.y + mouthFrac.y * this.baseRect.h,
    };
    const inletWidth = unit * 0.21;
    this.inPort.setGeometry(mouth, inletDir, inletWidth, this.baseRect);
    this.outPort.setGeometry(
      { x: this.flowField.outlet.x, y: this.flowField.outlet.y },
      outletDir,
      unit * 0.18,
      this.baseRect
    );
  }

  private resizeScene() {
    const screen = this.app.screen;
    // Animation does not change the artboard. Rebuilding every mask and
    // updating every plant twice per frame wastes work and invalidates buffers.
    if (screen.width === this.layoutSize.width && screen.height === this.layoutSize.height) {
      return;
    }
    this.app.stage.hitArea = new Rectangle(0, 0, screen.width, screen.height);
    this.waterFilterArea.x = 0;
    this.waterFilterArea.y = 0;
    this.waterFilterArea.width = screen.width;
    this.waterFilterArea.height = screen.height;
    this.baseLayer.filterArea = this.waterFilterArea;
    this.waterEffectLayer.filterArea = this.waterFilterArea;
    if (this.refractedWaterBase) {
      this.refractedWaterBase.filterArea = this.waterFilterArea;
    }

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
    this.bottomArtwork?.setRect(this.baseRect);
    if (this.refractedWaterBase) {
      if (this.waterArtwork) this.waterArtwork.setRect(this.baseRect);
      else this.fitSpriteToRect(this.refractedWaterBase as Sprite, this.baseRect);
    }
    if (this.portSpillMask) this.fitSpriteToRect(this.portSpillMask, this.baseRect);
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
    this.layoutSize = { width: screen.width, height: screen.height };
    this.app.canvas.dataset.koiLayoutUpdates = String(++this.layoutUpdates);
  }

  private updateWaterMask() {
    const padding = Math.max(6, Math.min(this.bounds.rx, this.bounds.ry) * 0.035);

    for (const mask of [this.waterMask, this.baseWaterMask, this.refractionWaterMask]) {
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
      mesh.update(elapsed, deltaSeconds, this.plantMotionField);
    }
    for (const mesh of this.plantMeshes) {
      mesh.update(elapsed, deltaSeconds, this.plantMotionField);
    }
    for (const mesh of this.rimMeshes) {
      mesh.update(elapsed, deltaSeconds, this.plantMotionField);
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

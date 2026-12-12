import * as THREE from "three";
import { GPUComputationRenderer, type Variable } from "three/addons/misc/GPUComputationRenderer.js";
import { PondFrameClock } from "../PondFrameClock";
import { createCausticPondBoundary, type CausticPondBoundary } from "./CausticPondBoundary";
import { causticShaders } from "./CausticShaders";
import { createCausticWaves, HALF_DEPTH, HALF_WIDTH } from "./CausticWaves";
import { CAUSTIC_DEFAULTS, createCausticTerrain, type CausticTerrain } from "./CausticTerrain";
import { createCausticBanks } from "./CausticBanks";
import { CausticInteractions, INTERACTION_DEFAULTS, MAX_PELLETS, pelletPose, RIPPLE_STEP } from "./CausticInteractions";

export type CausticStats = { fps: number; calls: number; frames: number; low: boolean; pellets: number };
type Options = { signal: AbortSignal; onError: (message: string) => void; onStats: (stats: CausticStats) => void };
const INITIAL_DEPTH = CAUSTIC_DEFAULTS.depth;
const MASK_SOURCE = "/assets/koi-pond/layered/v3/activity-mask.webp";

/** Uses the upstream Lite wave-equation and area-ratio
 * photon splats, with an irregular opaque pond in place of its glass tank.
 * No pond base, painted caustic, CDN or fish/wish store is loaded here. */
export class CausticPondEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly photons = new THREE.Scene();
  private readonly flatCamera = new THREE.Camera();
  private readonly camera = new THREE.OrthographicCamera(-2.3, 2.3, 1.75, -1.75, 0.01, 20);
  private readonly clock = new PondFrameClock();
  private readonly waves = createCausticWaves();
  private readonly interactions = new CausticInteractions((positionX, positionZ) => this.boundary?.contains(positionX, positionZ) ?? false);
  private readonly dropUniform = new Float32Array(32);
  private readonly dropPrevious = new Float32Array(8);
  private readonly observer: ResizeObserver;
  private readonly low: boolean;
  private readonly raycaster = new THREE.Raycaster();
  private readonly geometryResources = new Set<THREE.BufferGeometry>();
  private readonly materialResources = new Set<THREE.Material>();
  private gpu: GPUComputationRenderer | null = null;
  private simulation: Variable | null = null;
  private surfaceTarget: THREE.WebGLRenderTarget | null = null;
  private causticTarget: THREE.WebGLRenderTarget | null = null;
  private surfaceMaterial: THREE.ShaderMaterial | null = null;
  private boundary: CausticPondBoundary | null = null;
  private maskTexture: THREE.DataTexture | null = null;
  private terrainTexture: THREE.DataTexture | null = null;
  private terrain: CausticTerrain | null = null;
  private bank: THREE.Group | null = null;
  private foodMesh: THREE.InstancedMesh | null = null;
  private readonly foodTransform = new THREE.Object3D();
  private frame = 0;
  private frames = 0;
  private sampleFrames = 0;
  private sampleTime = 0;
  private time = 0;
  private simAccumulator = 0;
  private paused = false;
  private slowMotion = false;
  private interactionTime = 0;
  private pendingDraw = true;
  private disposed = false;
  private lightSpeed: number = INTERACTION_DEFAULTS.lightSpeed;
  private rippleStrength: number = INTERACTION_DEFAULTS.rippleStrength;
  private surfaceEnabled = true;
  private pointerMode: "ripple" | "food" = "ripple";
  private pointerStart: { x: number; y: number; t: number } | null = null;
  private readonly uniforms = {
    uTime: { value: 0 }, uW: { value: this.waves.directions }, uA: { value: this.waves.amplitudes },
    uSim: { value: null as THREE.Texture | null }, uSurf: { value: null as THREE.Texture | null },
    uCaus: { value: null as THREE.Texture | null }, uMask: { value: null as THREE.Texture | null },
    uTerrain: { value: null as THREE.Texture | null },
    uRefractionCheck: { value: 0 },
    uDepth: { value: INITIAL_DEPTH as number }, uCausticOn: { value: 1 }, uWaterVisible: { value: 1 },
    uCausticStrength: { value: INTERACTION_DEFAULTS.lightStrength as number },
    uRippleStrength: { value: INTERACTION_DEFAULTS.rippleStrength as number },
    uLight: { value: new THREE.Vector3() }, uLightCol: { value: new THREE.Vector3(3.2, 3.1, 2.85) },
    uAmb: { value: new THREE.Vector3(0.65, 0.77, 0.86) }, uGlow: { value: new THREE.Vector3(0.035, 0.14, 0.16) },
  };

  static async create(container: HTMLElement, options: Options) {
    const engine = new CausticPondEngine(container, options);
    try {
      await engine.initialize(options.signal);
      if (options.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      engine.resize(); engine.draw(0);
      engine.renderer.domElement.dataset.causticReady = "true";
      engine.clock.reset(performance.now()); engine.sampleTime = performance.now();
      engine.frame = requestAnimationFrame(engine.animate);
      return engine;
    } catch (error) { engine.destroy(); throw error; }
  }

  private constructor(private readonly container: HTMLElement, private readonly options: Options) {
    this.low = window.matchMedia("(max-width: 700px)").matches;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0xf7f6ee, 1);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1.25 : 1.75));
    this.renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      console.error("Caustic pond shader", gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
      throw new Error("水体着色器编译失败，请重新加载。");
    };
    const canvas = this.renderer.domElement;
    canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "无底图动态水池：轻触水面产生波纹");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";
    canvas.dataset.causticPipeline = "ScottieFox-lite-photon-splat";
    container.appendChild(canvas);
    this.camera.position.set(0, 6, 0.001); this.camera.up.set(0, 0, -1); this.camera.lookAt(0, 0, 0);
    this.setSunDirection(CAUSTIC_DEFAULTS.sun);
    canvas.addEventListener("pointerdown", this.pointerDown);
    canvas.addEventListener("pointerup", this.pointerUp);
    canvas.addEventListener("pointercancel", this.pointerCancel);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container);
    document.addEventListener("visibilitychange", this.visibility);
  }

  private async initialize(signal: AbortSignal) {
    if (!this.renderer.extensions.has("EXT_color_buffer_float")) {
      throw new Error("当前浏览器无法绘制浮点水体，请返回原水池或换用支持 WebGL 2 的浏览器。");
    }
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      const abort = () => { image.src = ""; cleanup(); reject(new DOMException("Cancelled", "AbortError")); };
      const cleanup = () => { signal.removeEventListener("abort", abort); window.clearTimeout(timeout); };
      const timeout = window.setTimeout(() => { cleanup(); reject(new Error("水域轮廓加载超时。")); }, 15000);
      image.onload = () => { cleanup(); resolve(); };
      image.onerror = () => { cleanup(); reject(new Error("水域轮廓加载失败。")); };
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort(); else image.src = MASK_SOURCE;
    });
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 768;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("无法读取水域轮廓。");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    this.boundary = createCausticPondBoundary(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    this.boundary.inside.forEach((inside, i) => { pixels[i * 4] = inside * 255; pixels[i * 4 + 3] = 255; });
    this.maskTexture = new THREE.DataTexture(pixels, canvas.width, canvas.height, THREE.RGBAFormat);
    this.maskTexture.minFilter = this.maskTexture.magFilter = THREE.NearestFilter; this.maskTexture.needsUpdate = true;
    this.uniforms.uMask.value = this.maskTexture;
    this.terrain = createCausticTerrain(this.boundary);
    const terrainPixels = new Uint16Array(this.terrain.data.length);
    for (let i = 0; i < terrainPixels.length; i++) terrainPixels[i] = THREE.DataUtils.toHalfFloat(this.terrain.data[i]);
    this.terrainTexture = new THREE.DataTexture(terrainPixels, canvas.width, canvas.height, THREE.RGBAFormat, THREE.HalfFloatType);
    this.terrainTexture.minFilter = this.terrainTexture.magFilter = THREE.LinearFilter;
    this.terrainTexture.needsUpdate = true; this.uniforms.uTerrain.value = this.terrainTexture;

    const simWidth = this.low ? 256 : 384, simHeight = this.low ? 192 : 288;
    const causWidth = this.low ? 512 : 1024, causHeight = this.low ? 384 : 768;
    const shaders = causticShaders(simWidth, simHeight, causWidth, causHeight);
    this.renderer.domElement.dataset.causticResolution = `${causWidth}×${causHeight}`;
    const gpu = this.gpu = new GPUComputationRenderer(simWidth, simHeight, this.renderer);
    gpu.setDataType(THREE.HalfFloatType);
    const simulation = this.simulation = gpu.addVariable("heightmap", shaders.ripple, gpu.createTexture());
    gpu.setVariableDependencies(simulation, [simulation]);
    simulation.minFilter = simulation.magFilter = THREE.LinearFilter;
    Object.assign(simulation.material.uniforms, { uDrops: { value: this.dropUniform },
      uDropPrevious: { value: this.dropPrevious }, uMask: this.uniforms.uMask });
    const error = gpu.init(); if (error) throw new Error(error);
    this.surfaceTarget = gpu.createRenderTarget(simWidth, simHeight, THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter);
    this.surfaceMaterial = gpu.createShaderMaterial(shaders.surface, this.uniforms);
    this.materialResources.add(this.surfaceMaterial);
    this.causticTarget = new THREE.WebGLRenderTarget(causWidth, causHeight, {
      type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      samples: this.low ? 0 : 4,
    });
    const grid = new THREE.PlaneGeometry(2 * HALF_WIDTH, 2 * HALF_DEPTH, simWidth, simHeight).rotateX(-Math.PI / 2);
    this.geometryResources.add(grid);
    const photonMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms,
      vertexShader: shaders.photonVertex, fragmentShader: shaders.photonFragment,
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.materialResources.add(photonMaterial);
    const photonMesh = new THREE.Mesh(grid, photonMaterial); photonMesh.frustumCulled = false; this.photons.add(photonMesh);
    const waterMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms,
      vertexShader: shaders.waterVertex, fragmentShader: shaders.waterFragment, side: THREE.DoubleSide,
      transparent: true, depthWrite: false });
    this.materialResources.add(waterMaterial);
    const water = new THREE.Mesh(grid, waterMaterial); water.frustumCulled = false; this.scene.add(water);
    this.createBank();
    const foodGeometry = new THREE.SphereGeometry(0.011, 8, 6);
    const foodMaterial = new THREE.MeshStandardMaterial({ color: 0xb88542, roughness: 0.86, transparent: true });
    this.geometryResources.add(foodGeometry); this.materialResources.add(foodMaterial);
    this.foodMesh = new THREE.InstancedMesh(foodGeometry, foodMaterial, MAX_PELLETS);
    this.foodMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foodMesh.frustumCulled = false; this.foodMesh.renderOrder = 2; this.foodMesh.count = 0; this.scene.add(this.foodMesh);
    this.scene.add(new THREE.HemisphereLight(0xf9f4dd, 0x6c8974, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1d0, 2.5);
    sun.castShadow = true; sun.shadow.mapSize.set(this.low ? 512 : 1024, this.low ? 512 : 1024);
    Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2, bottom: -2, near: 0.1, far: 20 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.006;
    sun.position.copy(this.uniforms.uLight.value).multiplyScalar(10); this.scene.add(sun);
  }

  private createBank() {
    const bank = createCausticBanks(this.terrain!, this.terrainTexture!, INITIAL_DEPTH);
    bank.geometries.forEach(geometry => this.geometryResources.add(geometry));
    bank.materials.forEach(material => this.materialResources.add(material));
    this.bank = bank.group; this.scene.add(this.bank);
  }
  setPaused(value: boolean) { this.paused = value; this.pendingDraw = true; this.resetTiming(); }
  setSlowMotion(value: boolean) { this.slowMotion = value; this.resetTiming(); }
  setInletEnabled(value: boolean) { this.interactions.setInletEnabled(value); }
  setRefractionCheck(value: boolean) { this.uniforms.uRefractionCheck.value = value ? 1 : 0; this.pendingDraw = true; }
  stepFrame() { if (this.paused) this.draw(RIPPLE_STEP); }
  singleDrop() {
    this.clearSurface(); this.interactions.impact(0, 0);
    if (this.paused) this.stepFrame();
  }
  setLightStrength(value: number) { this.uniforms.uCausticStrength.value = Math.max(0, Math.min(1, value)); this.pendingDraw = true; }
  setLightSpeed(value: number) { this.lightSpeed = Math.max(0, Math.min(1.5, value)); this.pendingDraw = true; }
  setRippleStrength(value: number) {
    this.rippleStrength = Math.max(0, Math.min(1.8, value));
    this.uniforms.uRippleStrength.value = this.surfaceEnabled ? this.rippleStrength : 0; this.pendingDraw = true;
  }
  setSurfaceEnabled(value: boolean) {
    this.surfaceEnabled = value; this.interactions.setEnabled(value);
    this.uniforms.uRippleStrength.value = value ? this.rippleStrength : 0;
    if (!value) this.clearSurface();
    this.pendingDraw = true;
  }
  setRain(value: number) { this.interactions.setRain(value); this.renderer.domElement.dataset.rainAmount = String(value); }
  setPointerMode(value: "ripple" | "food") { this.pointerMode = value; }
  clearSurface() {
    this.interactions.clear(); this.simAccumulator = 0; this.interactionTime = 0;
    this.dropUniform.fill(0); this.dropPrevious.fill(0);
    if (this.gpu && this.simulation) for (const target of this.simulation.renderTargets)
      this.gpu.renderTexture(this.simulation.initialValueTexture, target);
    this.pendingDraw = true;
  }
  setDepth(value: number) {
    this.uniforms.uDepth.value = value;
    if (this.bank) this.bank.position.y = value - INITIAL_DEPTH;
    this.renderer.shadowMap.needsUpdate = true;
    this.pendingDraw = true;
  }
  setCaustics(value: boolean) { this.uniforms.uCausticOn.value = value ? 1 : 0; this.pendingDraw = true; }
  setWater(value: boolean) { this.uniforms.uWaterVisible.value = value ? 1 : 0; this.pendingDraw = true; }
  setSunDirection(degrees: number) {
    const elevation = 64 * Math.PI / 180, angle = degrees * Math.PI / 180;
    this.uniforms.uLight.value.set(Math.cos(elevation) * Math.cos(angle), Math.sin(elevation), Math.cos(elevation) * Math.sin(angle));
    for (const object of this.scene.children) if (object instanceof THREE.DirectionalLight) object.position.copy(this.uniforms.uLight.value).multiplyScalar(10);
    this.renderer.shadowMap.needsUpdate = true;
    this.pendingDraw = true;
  }
  disturb() { if (!this.paused) this.interactions.impact(0, 0); }
  feed() { if (!this.paused) this.interactions.feed(0, 0); }
  private pointerDown = (event: PointerEvent) => { this.pointerStart = { x: event.clientX, y: event.clientY, t: performance.now() }; };
  private pointerCancel = () => { this.pointerStart = null; };
  private pointerUp = (event: PointerEvent) => {
    const start = this.pointerStart; this.pointerStart = null;
    if (this.paused || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8 || performance.now() - start.t > 600) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2), this.camera);
    const point = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.uniforms.uDepth.value), new THREE.Vector3());
    if (point) {
      if (this.pointerMode === "food") this.interactions.feed(point.x, point.z);
      else this.interactions.impact(point.x, point.z);
    }
  };
  private resetTiming() {
    const now = performance.now();
    this.clock.reset(now); this.sampleTime = now; this.sampleFrames = 0;
  }
  private visibility = () => { this.resetTiming(); this.pendingDraw = true; };
  private resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    const aspect = width / height, h = Math.max(3.55, 4.55 / aspect);
    this.camera.left = -h * aspect / 2; this.camera.right = h * aspect / 2;
    this.camera.top = h / 2; this.camera.bottom = -h / 2; this.camera.updateProjectionMatrix();
    this.pendingDraw = true;
  }
  private animate = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    if (document.hidden || (this.paused && !this.pendingDraw)) return;
    const interval = this.clock.tick(now, this.low ? 30 : 60, this.pendingDraw);
    if (interval === null) return;
    try {
      this.draw(this.paused ? 0 : Math.min(0.1, interval / 1000) * (this.slowMotion ? 0.25 : 1)); this.pendingDraw = false;
      this.sampleFrames++;
      if (now - this.sampleTime >= 1200) {
        this.options.onStats({ fps: this.sampleFrames * 1000 / (now - this.sampleTime),
          calls: this.renderer.info.render.calls, frames: this.frames, low: this.low, pellets: this.interactions.pellets.length });
        this.sampleFrames = 0; this.sampleTime = now;
      }
    } catch (error) {
      this.options.onError(error instanceof Error ? error.message : "水体绘制失败。"); this.destroy();
    }
  };
  private draw(dt: number) {
    if (!this.gpu || !this.simulation || !this.surfaceTarget || !this.surfaceMaterial || !this.causticTarget) return;
    const started = performance.now();
    this.renderer.info.reset();
    this.time += dt * this.lightSpeed; this.waves.update(this.time, CAUSTIC_DEFAULTS.wind, 0.35);
    this.simAccumulator = Math.min(this.simAccumulator + dt, 0.1);
    for (; this.simAccumulator + 1e-9 >= RIPPLE_STEP; this.simAccumulator = Math.max(0, this.simAccumulator - RIPPLE_STEP)) {
      this.interactions.advance(RIPPLE_STEP); this.interactionTime += RIPPLE_STEP;
      for (let index = 0; index < 8; index++) {
        const impact = this.interactions.take();
        this.dropUniform.set(impact ? [impact.x, impact.z, impact.radius, impact.strength] : [0, 0, 1, 0], index * 4);
        this.dropPrevious[index] = impact?.previousRatio ?? 1;
      }
      this.gpu.compute();
    }
    if (this.foodMesh) {
      this.foodMesh.visible = this.uniforms.uWaterVisible.value === 1;
      this.foodMesh.count = this.interactions.pellets.length;
      this.interactions.pellets.forEach((pellet, index) => {
        const pose = pelletPose(pellet);
        this.foodTransform.position.set(pellet.x, this.uniforms.uDepth.value + pose.height, pellet.z);
        this.foodTransform.scale.set(pose.scale, pose.scale * 0.7, pose.scale);
        this.foodTransform.updateMatrix(); this.foodMesh!.setMatrixAt(index, this.foodTransform.matrix);
      });
      this.foodMesh.instanceMatrix.needsUpdate = true;
    }
    this.uniforms.uTime.value = this.time;
    this.uniforms.uSim.value = this.gpu.getCurrentRenderTarget(this.simulation).texture;
    this.gpu.doRenderTarget(this.surfaceMaterial, this.surfaceTarget); this.uniforms.uSurf.value = this.surfaceTarget.texture;
    this.uniforms.uCaus.value = null;
    this.renderer.setRenderTarget(this.causticTarget); this.renderer.setClearColor(0, 0); this.renderer.clear();
    this.renderer.render(this.photons, this.flatCamera);
    this.renderer.setRenderTarget(null); this.uniforms.uCaus.value = this.causticTarget.texture;
    this.renderer.setClearColor(0xf7f6ee, 1); this.renderer.render(this.scene, this.camera);
    this.renderer.domElement.dataset.causticFrames = String(++this.frames);
    const diagnostics = this.renderer.domElement.dataset;
    diagnostics.lightTime = this.time.toFixed(3);
    diagnostics.interactionTime = this.interactionTime.toFixed(3);
    diagnostics.slowMotion = String(this.slowMotion);
    diagnostics.rippleModel = "signed-depression-nine-point-no-sheen";
    diagnostics.surfaceEnabled = String(this.surfaceEnabled);
    diagnostics.rippleStrength = String(this.uniforms.uRippleStrength.value);
    diagnostics.lightStrength = String(this.uniforms.uCausticStrength.value);
    diagnostics.activePellets = String(this.interactions.pellets.length);
    for (const kind of ["click", "food", "rain", "inlet"] as const)
      diagnostics[`${kind}Impacts`] = String(this.interactions.counts[kind]);
    // Submission timing distinguishes CPU work from browser rAF throttling;
    // it is not a GPU timer and must never be advertised as GPU frame time.
    this.renderer.domElement.dataset.causticSubmitMs = (performance.now() - started).toFixed(2);
  }

  destroy() {
    if (this.disposed) return; this.disposed = true;
    cancelAnimationFrame(this.frame); this.observer.disconnect();
    document.removeEventListener("visibilitychange", this.visibility);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.pointerDown); canvas.removeEventListener("pointerup", this.pointerUp);
    canvas.removeEventListener("pointercancel", this.pointerCancel);
    this.gpu?.dispose(); this.surfaceTarget?.dispose(); this.causticTarget?.dispose(); this.maskTexture?.dispose(); this.terrainTexture?.dispose();
    for (const object of this.scene.children) if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
    for (const geometry of this.geometryResources) geometry.dispose();
    for (const material of this.materialResources) material.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); canvas.remove();
  }
}

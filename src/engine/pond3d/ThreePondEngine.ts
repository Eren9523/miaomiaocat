import * as THREE from "three";
import { PondFrameClock } from "./PondFrameClock";
import { PondSimulation, isPondWater, POND_WIDTH, POND_DEPTH } from "./PondSimulation";
import { bedMaterial, shadowTexture, streamFragment, streamVertex, waterFragment, waterVertex } from "./PondMaterials";
import { bankPoint, pondGrid, streamGeometry } from "./PondGeometry";

import { artGeometry, paintedMaterial, paintedStoneMaterial, STONES, type ArtRegion } from "./PondArtwork";

export type PondStats = { fps: number; frameMs: number; drawCalls: number; triangles: number };
type Options = { onStats?: (stats: PondStats) => void; onError?: (message: string) => void; signal?: AbortSignal };
type Leaf = { mesh: THREE.Mesh; anchor: THREE.Vector3; radius: number; vy: number; shadow: THREE.Mesh; yaw: THREE.Quaternion };
type Fish = { group: THREE.Group; body: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; rest: Float32Array; fins: THREE.Mesh[]; shadow: THREE.Mesh; phase: number; heading: number };
type Pellet = { mesh: THREE.Mesh; age: number; x: number; z: number };

/** Isolated, fixed-camera pond prototype. No account, wish or food-store writes.
 * The old Pixi route stays available until visual and device acceptance. */
export class ThreePondEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-7, 7, 5.5, -5.5, .1, 50);
  private readonly simulation = new PondSimulation();
  private readonly field: THREE.DataTexture;
  private readonly fieldData: Float32Array;
  private readonly underwaterTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  private readonly surfaceGroup = new THREE.Group();
  private readonly portGroup = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly textures = new Set<THREE.Texture>();
  private readonly leaves: Leaf[] = [];
  private readonly fish: Fish[] = [];
  private readonly pellets: Pellet[] = [];
  private readonly grasses: THREE.Mesh[] = [];
  private readonly spray: THREE.Mesh[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly resizeObserver: ResizeObserver;
  private readonly shadowMap: THREE.Texture;
  private readonly pelletGeometry = new THREE.SphereGeometry(.028, 6, 4);
  private readonly pelletMaterial = new THREE.MeshStandardMaterial({ color: "#a16c38", roughness: .9 });
  private stoneMaterial!: THREE.MeshBasicMaterial;
  private flower: THREE.Group | null = null;
  private frame = 0;
  private readonly clock = new PondFrameClock();
  private statsTime = 0;
  private frameTimes: number[] = [];
  private inletTimer = 0;
  private wakeTimer = 0;
  private disposed = false;
  private paused = false;
  private flowEnabled = true;
  private quality: "high" | "low" = "high";
  private pendingDraw = true;
  private pointerStart: { x: number; y: number } | null = null;
  private lastTouchTime = -1;

  static async create(container: HTMLElement, options: Options = {}) {
    if (options.signal?.aborted) throw new DOMException("Pond creation cancelled", "AbortError");
    const engine = new ThreePondEngine(container, options);
    let cancel: () => void = () => undefined;
    let timeout = 0;
    try {
      const cancellation = new Promise<never>((_, reject) => {
        cancel = () => { engine.destroy(); reject(new DOMException("Pond creation cancelled", "AbortError")); };
        options.signal?.addEventListener("abort", cancel, { once: true });
        timeout = window.setTimeout(() => { engine.destroy(); reject(new Error("素材加载超过 25 秒，请重新加载水境。")); }, 25000);
      });
      await Promise.race([Promise.all([engine.loadFish(), engine.loadArtwork()]), cancellation]);
      engine.resize();
      engine.clock.reset(performance.now()); engine.statsTime = performance.now();
      engine.render();
      engine.frame = requestAnimationFrame(engine.animate);
      return engine;
    } catch (error) {
      engine.destroy();
      throw error;
    } finally {
      options.signal?.removeEventListener("abort", cancel); window.clearTimeout(timeout);
    }
  }

  private constructor(private readonly container: HTMLElement, private readonly options: Options) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    try {
    this.renderer.debug.onShaderError = (gl, program, _vertex, fragment) => {
      console.error("Pond shader compilation failed", gl.getProgramInfoLog(program), gl.getShaderInfoLog(fragment));
      throw new Error("水面材质编译失败，请重试或返回原池塘。");
    };
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor("#f6f5ef", 1);
    this.renderer.domElement.setAttribute("aria-label", "动态锦鲤池：轻触水面泛起涟漪。也可使用旁边的一圈涟漪和试投鱼粮按钮。");
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";
    this.container.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 13, 6.5);
    this.camera.lookAt(0, -.05, 0);
    this.camera.updateMatrixWorld();
    this.underwaterTarget.depthTexture = new THREE.DepthTexture(1, 1);
    this.fieldData = new Float32Array(this.simulation.cols * this.simulation.rows * 4);
    for (let j = 0; j < this.simulation.rows; j++) for (let i = 0; i < this.simulation.cols; i++) {
      const x = (i / (this.simulation.cols - 1) - .5) * POND_WIDTH;
      const z = (j / (this.simulation.rows - 1) - .5) * POND_DEPTH;
      const index = (j * this.simulation.cols + i) * 4;
      this.fieldData[index + 1] = this.simulation.depthAt(x, z);
      this.fieldData[index + 2] = isPondWater(x, z) ? 1 : 0;
      this.fieldData[index + 3] = 1;
    }
    this.field = new THREE.DataTexture(this.fieldData, this.simulation.cols, this.simulation.rows, THREE.RGBAFormat, THREE.FloatType);
    // NEAREST works on WebGL2 without the optional float-linear extension.
    // The vertex grid is the simulation grid; fragment normal interpolation is
    // explicitly handled by the shader rather than requiring that extension.
    this.field.magFilter = this.field.minFilter = THREE.NearestFilter;
    this.field.needsUpdate = true;
    this.textures.add(this.field);
    this.shadowMap = shadowTexture(); this.textures.add(this.shadowMap);
    this.scene.add(new THREE.HemisphereLight("#f5f6e7", "#84947c", 1.7));
    const sun = new THREE.DirectionalLight("#fff0d3", 2.1);
    sun.position.set(-4, 9, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: .5, far: 25 });
    sun.shadow.normalBias = .035; sun.shadow.bias = -.0002;
    this.scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: .045 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.85; ground.receiveShadow = true; this.scene.add(ground);
    const bed = new THREE.Mesh(pondGrid(this.simulation, true), bedMaterial(this.field, this.time));
    this.scene.add(bed);
    this.water = new THREE.Mesh(pondGrid(this.simulation), new THREE.ShaderMaterial({
      uniforms: {
        uField: { value: this.field }, uUnderwater: { value: this.underwaterTarget.texture },
        uDepth: { value: this.underwaterTarget.depthTexture }, uResolution: { value: new THREE.Vector2(1, 1) },
        uTexel: { value: new THREE.Vector2(1 / this.simulation.cols, 1 / this.simulation.rows) },
        uInverseProjection: { value: this.camera.projectionMatrixInverse }, uCameraWorld: { value: this.camera.matrixWorld },
        uTime: this.time, uInspect: { value: 0 },
      }, vertexShader: waterVertex, fragmentShader: waterFragment,
    }));
    this.water.renderOrder = 1;
    this.scene.add(this.water, this.surfaceGroup, this.portGroup);

    this.quality = window.matchMedia("(max-width: 700px), (pointer: coarse)").matches ? "low" : "high";
    this.paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
    document.addEventListener("visibilitychange", this.onVisibility);
    } catch (error) { this.destroy(); throw error; }
  }

  private async loadArtwork() {
    const loader = new THREE.TextureLoader();
    const paths = [
      "/assets/koi-pond/layered/v3/pond-base-green.webp",
      "/assets/koi-pond/layered/v3/lotus-leaves-aligned.webp",
      "/assets/koi-pond/layered/v3/lotus-flowers-aligned.webp",
      "/assets/koi-pond/layered/v3/grass-clumps/rim-grass-clump-01.webp",
    ];
    const maps = await Promise.all(paths.map(async path => {
      const map = await loader.loadAsync(path);
      if (this.disposed) { map.dispose(); throw new DOMException("Pond creation cancelled", "AbortError"); }
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.textures.add(map); return map;
    }));
    this.stoneMaterial = paintedStoneMaterial(maps[0]);
    this.buildBank(); this.buildPlants(maps[1], maps[2], maps[3]); this.buildPorts();
  }

  private stone(index: number, width: number, depth: number) {
    return new THREE.Mesh(artGeometry(STONES[index % STONES.length], width, depth, .055), this.stoneMaterial);
  }

  private buildBank() {
    const perimeter = Array.from({ length: 513 }, (_, i) => bankPoint(i / 512 * Math.PI * 2, .04));
    const lengths = [0];
    for (let i = 1; i < perimeter.length; i++) lengths.push(lengths[i-1] + perimeter[i].distanceTo(perimeter[i-1]));
    for (let i = 0; i < 37; i++) {
      const distance = i / 37 * lengths[512];
      const segment = Math.max(1, lengths.findIndex(length => length >= distance));
      const fraction = (distance-lengths[segment-1])/(lengths[segment]-lengths[segment-1]);
      const p = perimeter[segment-1].clone().lerp(perimeter[segment],fraction);
      if (p.distanceTo(new THREE.Vector3(-3.65, 0, -2.65)) < .55 || p.distanceTo(new THREE.Vector3(3.95, 0, 2.12)) < .55) continue;
      const size = .9 + .13 * Math.sin(i * 18.3);
      const stone = this.stone(i, 1.08 * size, 1.02 * size);
      stone.position.copy(p); stone.position.y = .045 + i * .0001;
      stone.rotation.y = .2 * Math.sin(i * 3.1);
      this.scene.add(stone);
    }
  }

  private makeShadow(width: number, length: number, opacity: number) {
    const geometry = new THREE.PlaneGeometry(width, length, 12, 16); geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map: this.shadowMap, transparent: true, opacity, depthWrite: false,
    }));
    this.scene.add(mesh); return mesh;
  }

  private projectShadow(mesh: THREE.Mesh, x: number, z: number, heading = 0) {
    mesh.position.set(x, 0, z); mesh.rotation.y = heading;
    const p = mesh.geometry.attributes.position, c = Math.cos(heading), s = Math.sin(heading);
    for (let i = 0; i < p.count; i++) {
      const wx = x + p.getX(i) * c + p.getZ(i) * s;
      const wz = z - p.getX(i) * s + p.getZ(i) * c;
      p.setY(i, -this.simulation.depthAt(wx, wz) + .024);
    }
    p.needsUpdate = true;
  }

  private buildPlants(leaves: THREE.Texture, flowers: THREE.Texture, grassMap: THREE.Texture) {
    const material = paintedMaterial(leaves);
    const regions: ArtRegion[] = [[1083,229,139,126], [1130,551,132,121], [1207,409,114,106], [807,211,97,85], [898,604,93,84]];
    [[1.7,-.85,.65], [2.75,-.28,.52], [2.17,.58,.42], [3.05,-1.35,.35], [1.13,-1.53,.30]].forEach(([x,z,radius],i) => {
      const mesh = new THREE.Mesh(artGeometry(regions[i], radius*2, radius*2, .022), material);
      mesh.position.set(x,.035,z); mesh.rotation.y = i*.8;
      mesh.renderOrder = 2; this.surfaceGroup.add(mesh);
      const shadow = this.makeShadow(radius*2.5,radius*2.5,.47);
      this.projectShadow(shadow,x+.12,z-.1);
      this.leaves.push({mesh,anchor:new THREE.Vector3(x,0,z),radius,vy:0,shadow,yaw:mesh.quaternion.clone()});
    });
    const grassMat = paintedMaterial(grassMap);
    [-2.84,-2.13,-.83,.39,.62,2.5].forEach((a,i) => {
      const grass = new THREE.Mesh(artGeometry([488,34,202,112],.8,.58),grassMat);
      grass.position.copy(bankPoint(a,.16)); grass.position.y=.18;
      grass.rotation.y=i*.23; this.grasses.push(grass); this.scene.add(grass);
    });
    const flower = new THREE.Group(); flower.position.set(2.63,.12,-1.22);
    flower.add(new THREE.Mesh(artGeometry([1093,289,139,123],.69,.65,.055),paintedMaterial(flowers)));
    this.flower=flower; this.surfaceGroup.add(flower);
  }

  private buildPorts() {
    const paths = [
      [new THREE.Vector3(-3.96, .35, -2.97), new THREE.Vector3(-3.65, .35, -2.67), new THREE.Vector3(-3.5, .24, -2.5), new THREE.Vector3(-3.3, .009, -2.3)],
      [new THREE.Vector3(3.38, .01, 1.8), new THREE.Vector3(3.7, .007, 1.98), new THREE.Vector3(3.92, -.05, 2.13), new THREE.Vector3(4.15, -.14, 2.27)],
    ];
    paths.forEach((points, i) => {
      const geometry = streamGeometry(points, i ? .25 : .26, i === 1);
      const stream = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms: { uTime: this.time, uOutlet: { value: i } }, vertexShader: streamVertex, fragmentShader: streamFragment,
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }));
      stream.renderOrder = 3; this.portGroup.add(stream);
      // Only the upstream bed / downstream throat is solid. No painted strip
      // beneath the falling sheet or across the open surface of the pond.
      const channelPoints = i ? points.slice(2) : points.slice(0, 2);
      const channel = new THREE.Mesh(streamGeometry(channelPoints, .29), new THREE.MeshStandardMaterial({ color: "#697461", roughness: .94, side: THREE.DoubleSide }));
      channel.position.y = -.027; this.scene.add(channel);
      const center = i ? new THREE.Vector3(3.98, -.04, 2.18) : new THREE.Vector3(-3.85, .12, -2.85);
      const dir = new THREE.Vector3(.76, 0, .65).normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      for (const sign of [-1, 1]) {
        const bank = this.stone(i + (sign > 0 ? 1 : 2), .43, .70);
        bank.position.copy(center).addScaledVector(side, sign * .25);
        bank.position.y += .08; bank.rotation.y = Math.atan2(dir.x, dir.z);
        this.scene.add(bank);
      }
      if (i === 0) {
        const lip = this.stone(4, .62, .44);
        lip.position.set(-3.71, .17, -2.73);
        lip.rotation.y = -.75; this.scene.add(lip);
      }
    });
    const sprayGeometry = new THREE.SphereGeometry(.017, 6, 4);
    const sprayMaterial = new THREE.MeshBasicMaterial({ color: "#e5e9d7", transparent: true, opacity: .57, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const droplet = new THREE.Mesh(sprayGeometry, sprayMaterial); this.spray.push(droplet); this.portGroup.add(droplet);
    }
  }

  private async loadFish() {
    const loader = new THREE.TextureLoader();
    // Existing watercolor bodies and independent fins survive the migration.
    const load = async (name: string) => {
      const texture = await loader.loadAsync(`/assets/koi-pond/layered-fish/${name}.webp`);
      if (this.disposed) { texture.dispose(); throw new DOMException("Pond creation cancelled", "AbortError"); }
      texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.textures.add(texture); return texture;
    };
    const maps = await Promise.all(["koiA", "koiB"].map(async (name) => Promise.all([load(`${name}_body`), load(`${name}_pecL`), load(`${name}_pecR`)])));
    maps.forEach(([bodyMap, left, right], index) => {
      const group = new THREE.Group();
      const geometry = new THREE.PlaneGeometry(1.25, 1.9, 12, 40);
      geometry.rotateX(-Math.PI / 2);
      const rest = new Float32Array(geometry.attributes.position.array);
      const body = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: bodyMap, alphaTest: .1, side: THREE.DoubleSide }));
      group.add(body);
      const fins: THREE.Mesh[] = [];
      [left, right].forEach((map, i) => {
        const finGeometry = new THREE.PlaneGeometry(.30, .23, 6, 4); finGeometry.translate(.15, 0, 0); finGeometry.rotateX(-Math.PI / 2);
        const fin = new THREE.Mesh(finGeometry, new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .04, depthWrite: false, side: THREE.DoubleSide }));
        fin.position.set(i ? -.11 : .11, -.012, -.3); fin.rotation.y = i ? Math.PI : 0;
        fins.push(fin); group.add(fin);
      });
      group.position.set(index ? 1.55 : -1.35, -.25 - index * .05, index ? -.7 : .3);
      group.scale.setScalar(index ? .92 : 1);
      this.scene.add(group);
      const shadow = this.makeShadow(.8, 1.8, .5);
      this.fish.push({ group, body, rest, fins, shadow, phase: index * 2.8, heading: 0 });
    });
  }

  disturbCenter() {
    if (this.disposed || this.paused) return;
    this.simulation.disturb(.8, .45, .06, .32);
    this.pendingDraw = true;
  }

  feed() {
    if (this.disposed || this.paused) return;
    const x = -.65, z = .38;
    this.simulation.disturb(x, z, .045, .22);
    // Bounded local experiment: never consume the user's real fish-food stock.
    for (let i = 0; i < 6 && this.pellets.length < 36; i++) {
      const a = i * 2.399 + this.time.value;
      const mesh = new THREE.Mesh(this.pelletGeometry, this.pelletMaterial);
      const px = x + Math.cos(a) * .3, pz = z + Math.sin(a) * .3;
      mesh.position.set(px, .024, pz); this.surfaceGroup.add(mesh);
      this.pellets.push({ mesh, age: 0, x: px, z: pz });
    }
    this.pendingDraw = true;
  }

  setPaused(value: boolean) { this.paused = value; this.clock.reset(performance.now()); this.statsTime = performance.now(); this.frameTimes.length = 0; this.pendingDraw = true; }
  setFlow(value: boolean) { this.flowEnabled = value; this.portGroup.visible = value; this.pendingDraw = true; }
  setQuality(value: "high" | "low") { this.quality = value; this.clock.reset(performance.now()); this.statsTime = performance.now(); this.frameTimes.length = 0; this.resize(); }
  setInspection(value: "beauty" | "normals") { this.water.material.uniforms.uInspect.value = value === "normals" ? 1 : 0; this.pendingDraw = true; }

  private resize = () => {
    if (this.disposed) return;
    const { width, height } = this.container.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === "high" ? 1.75 : 1.15);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(width, height, false);
    this.underwaterTarget.setSize(Math.round(width * dpr), Math.round(height * dpr));
    this.water.material.uniforms.uResolution.value.set(Math.round(width * dpr), Math.round(height * dpr));
    const aspect = width / height, viewHeight = Math.max(8.5, 12.8 / aspect);
    this.camera.left = -viewHeight * aspect / 2; this.camera.right = viewHeight * aspect / 2;
    this.camera.top = viewHeight / 2; this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.enabled = this.quality === "high";
    this.pendingDraw = true;
  };

  private update(dt: number) {
    this.time.value += dt;
    const t = this.time.value;
    this.inletTimer += dt; this.wakeTimer += dt;
    if (this.flowEnabled && this.inletTimer >= .29) {
      this.inletTimer %= .29;
      this.simulation.disturb(-3.3, -2.3, .019, .15);
    }
    this.simulation.step(dt);
    for (let i = 0; i < this.simulation.heights.length; i++) this.fieldData[i * 4] = this.simulation.heights[i];
    this.field.needsUpdate = true;
    this.leaves.forEach((leaf) => {
      const { x, z } = leaf.anchor, r = leaf.radius * .62;
      const targetY = this.simulation.sample(x, z) + .018;
      const error = targetY - leaf.mesh.position.y;
      leaf.vy += (error * 48 - leaf.vy * 12) * dt;
      leaf.mesh.position.y += leaf.vy * dt;
      const nx = (this.simulation.sample(x - r, z) - this.simulation.sample(x + r, z)) / (2 * r);
      const nz = (this.simulation.sample(x, z - r) - this.simulation.sample(x, z + r)) / (2 * r);
      const smooth = 1 - Math.exp(-dt * 7);
      const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 1, nz).normalize());
      leaf.mesh.quaternion.slerp(tilt.multiply(leaf.yaw), smooth);
      const flow = this.flowEnabled ? this.simulation.flowAt(x, z) : { x: 0, z: 0 };
      leaf.mesh.position.x = x + flow.x * .08;
      leaf.mesh.position.z = z + flow.z * .08;
    });
    this.fish.forEach((fish, index) => {
      const phase = t * .16 + fish.phase;
      let tx = Math.sin(phase) * 2.4, tz = Math.cos(phase * .91) * 1.32;
      if (index === 1) { tx = Math.sin(phase) * 2.2 + .4; tz = Math.cos(phase) * 1.1 - .3; }
      const pellet = this.pellets[index % Math.max(1, this.pellets.length)];
      if (pellet) { tx = pellet.x; tz = pellet.z; }
      const dx = tx - fish.group.position.x, dz = tz - fish.group.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > .04) {
        const targetHeading = Math.atan2(-dx, -dz);
        const difference = Math.atan2(Math.sin(targetHeading - fish.heading), Math.cos(targetHeading - fish.heading));
        fish.heading += difference * Math.min(1, dt * (pellet ? 2.3 : 1.3));
        const speed = Math.min(pellet ? .58 : .34, distance * .9);
        fish.group.position.x -= Math.sin(fish.heading) * speed * dt;
        fish.group.position.z -= Math.cos(fish.heading) * speed * dt;
      }
      fish.group.rotation.y = fish.heading;
      fish.group.position.y = -(pellet ? .12 : .28 + index * .035) + Math.sin(t * .7 + index) * .025;
      const position = fish.body.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const x = fish.rest[i * 3], z = fish.rest[i * 3 + 2];
        const tail = Math.max(0, (z + .45) / 1.4);
        position.setXYZ(i, x + Math.sin(t * (pellet ? 7 : 4.7) - z * 5 + index) * tail * tail * .11,
          .06 * Math.max(0, 1 - Math.pow(x / .25, 2)) * Math.max(0, 1 - Math.pow(z / .95, 2)), z);
      }
      position.needsUpdate = true; fish.body.geometry.computeVertexNormals();
      fish.fins.forEach((fin, i) => { fin.rotation.y = (i ? Math.PI : 0) + Math.sin(t * 3.4 + index) * (i ? -.22 : .22) + (i ? -.38 : .38); });
      const bottom = -this.simulation.depthAt(fish.group.position.x, fish.group.position.z);
      const depthGap = Math.max(.05, fish.group.position.y - bottom);
      this.projectShadow(fish.shadow, fish.group.position.x + depthGap * .44, fish.group.position.z - depthGap * .3, fish.heading);
      (fish.shadow.material as THREE.MeshBasicMaterial).opacity = .6 / (1 + depthGap * 2);
      if (this.wakeTimer >= .24) this.simulation.disturb(fish.group.position.x + Math.sin(fish.heading) * .65, fish.group.position.z + Math.cos(fish.heading) * .65, .006, .16);
    });
    if (this.wakeTimer >= .24) this.wakeTimer %= .24;
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const pellet = this.pellets[i]; pellet.age += dt;
      const flow = this.flowEnabled ? this.simulation.flowAt(pellet.x, pellet.z) : { x: 0, z: 0 };
      pellet.x += flow.x * dt * .2; pellet.z += flow.z * dt * .2;
      pellet.mesh.position.set(pellet.x, this.simulation.sample(pellet.x, pellet.z) + .024, pellet.z);
      const eaten = pellet.age > .65 && this.fish.some((fish) => Math.hypot(fish.group.position.x - pellet.x, fish.group.position.z - pellet.z) < .22);
      if (eaten || pellet.age > 12) { this.surfaceGroup.remove(pellet.mesh); this.pellets.splice(i, 1); }
    }
    this.grasses.forEach((grass, i) => { grass.rotation.z = Math.sin(t * .68 + i) * .025; });
    if (this.flower) this.flower.rotation.z = Math.sin(t * .63) * .022;
    this.spray.forEach((drop, i) => {
      const age = (t * 1.7 + i / this.spray.length) % 1;
      const a = i * 2.399;
      drop.position.set(-3.3 + Math.cos(a) * age * .16, .012 + .26 * age * (1 - age), -2.3 + Math.sin(a) * age * .13);
      drop.scale.setScalar((1 - age) * .8 + .2);
    });
  }

  private render() {
    this.renderer.info.reset();
    this.surfaceGroup.visible = this.water.visible = this.portGroup.visible = false;
    this.renderer.setRenderTarget(this.underwaterTarget);
    this.renderer.render(this.scene, this.camera);
    this.surfaceGroup.visible = this.water.visible = true; this.portGroup.visible = this.flowEnabled;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  private animate = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    if (document.hidden) { this.clock.reset(now); return; }
    const elapsed = this.clock.tick(now, this.quality === "low" ? 30 : 60, this.pendingDraw);
    if (elapsed === null) return;
    if (this.paused && !this.pendingDraw) return;
    try {
      if (!this.paused) this.update(Math.min(elapsed / 1000, .05));
      else {
        for (let i = 0; i < this.simulation.heights.length; i++) this.fieldData[i * 4] = this.simulation.heights[i];
        this.field.needsUpdate = true;
      }
      this.render(); this.pendingDraw = false;
      if (!this.paused && elapsed > 0) this.frameTimes.push(elapsed);
      if (now - this.statsTime > 1000 && this.frameTimes.length) {
        const values = this.frameTimes.slice().sort((a, b) => a - b);
        const mean = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
        this.options.onStats?.({ fps: Math.round(1000 / mean), frameMs: Math.round(values[Math.floor(values.length * .95)] * 10) / 10,
          drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles });
        this.frameTimes.length = 0; this.statsTime = now;
      }
    } catch (error) {
      this.paused = true; this.options.onError?.(error instanceof Error ? error.message : "水面渲染失败");
    }
  };

  private onPointerDown = (event: PointerEvent) => { this.pointerStart = { x: event.clientX, y: event.clientY }; };
  private onPointerCancel = () => { this.pointerStart = null; };
  private onPointerUp = (event: PointerEvent) => {
    const start = this.pointerStart; this.pointerStart = null;
    if (this.paused || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9 || performance.now() - this.lastTouchTime < 100) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.waterPlane, new THREE.Vector3());
    if (hit && isPondWater(hit.x, hit.z)) { this.simulation.disturb(hit.x, hit.z, .06, .28); this.pendingDraw = true; this.lastTouchTime = performance.now(); }
  };
  private onVisibility = () => { this.clock.reset(performance.now()); this.statsTime = performance.now(); this.frameTimes.length = 0; this.pendingDraw = true; };
  private onContextLost = (event: Event) => { event.preventDefault(); this.paused = true; this.options.onError?.("图形上下文已中断，请重新加载实验水面，或返回原池塘。"); };

  destroy() {
    if (this.disposed) return;
    this.disposed = true; cancelAnimationFrame(this.frame); this.resizeObserver?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    const geometries = new Set<THREE.BufferGeometry>(); const materials = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        const list = Array.isArray(object.material) ? object.material : [object.material]; list.forEach((material) => materials.add(material));
      }
      if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
    });
    geometries.add(this.pelletGeometry); materials.add(this.pelletMaterial);
    geometries.forEach((geometry) => geometry.dispose()); materials.forEach((material) => material.dispose());
    this.textures.forEach((texture) => texture.dispose()); this.underwaterTarget.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}

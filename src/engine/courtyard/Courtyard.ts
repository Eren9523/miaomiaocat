import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PondLife, type PondOptions } from "./PondLife";
import { PondBoundary } from "../accepted-h/PondBoundary";
import { resolvePondBase } from "../accepted-h/pondScene";
import { architecture, banks, type Garden } from "./gardens";
import { school, kitten } from "./animals";
import { lotuses } from "./lotus";
import { spring } from "./spring";
import { summerGarden } from "./summer";
import { ClearWater } from "./water";
import { pos, V, up } from "./ink";

function release(scene: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material>();
  scene.traverse((obj) => {
    if (obj instanceof T.InstancedMesh) obj.dispose();
    if (obj instanceof T.Mesh) {
      resources.add(obj.geometry);
      for (const mat of [obj.material].flat()) resources.add(mat);
    }
  });
  resources.forEach((o) => o.dispose());
}

function light(scene: T.Scene, shadow = false) {
  const sun = new T.DirectionalLight(0xffefd2, 2.18);
  sun.position.set(-790, 1140, 540);
  sun.castShadow = shadow;
  if (shadow) {
    const cam = sun.shadow.camera;
    Object.assign(cam, { left: -940, right: 940, top: 850, bottom: -850, near: 1, far: 2850 });
    cam.updateProjectionMatrix();
    sun.shadow.mapSize.setScalar(1536);
    sun.shadow.normalBias = 1.84;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 3;
  }
  scene.add(new T.HemisphereLight(0xe4f5ff, 0xe5d4ac, 1.68), sun);
  return sun;
}

export async function createCourtyard(options: PondOptions, variant: Garden) {
  const { container } = options;
  let moon = variant === "b";
  const loaded = await new GLTFLoader().loadAsync("/assets/pond-lotus/cream-pond.glb");
  const mask = resolvePondBase().activityMask;
  if (!mask) throw new Error("3D pond needs a water mask");
  const boundary = await PondBoundary.fromUrl(mask);
  const life = new PondLife(boundary, options);
  const makeRenderer = () => {
    try {
      return new T.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
    } catch (error) {
      life.destroy();
      release(loaded.scene);
      throw error;
    }
  };
  const renderer = makeRenderer();
  const scene = new T.Scene(),
    under = new T.Scene(),
    garden = new T.Group();
  const canvas = renderer.domElement;
  const water = new ClearWater(life);
  const camera = new T.PerspectiveCamera(53, 1, 12, 14000);
  const mist = new T.Fog(0xb3e0df, 1540, 4560);
  scene.fog = mist;
  const summer = summerGarden(scene, garden);
  const target = new V();
  const ray = new T.Raycaster(),
    plane = new T.Plane(up, 0);
  let frame = 0,
    ended = false,
    last = 0,
    tilt = 1,
    goal = 1;
  let view: T.Mesh, waterfall: ReturnType<typeof spring>, land: ReturnType<typeof banks>;
  let down: { x: number; y: number; angle: number; dragged: boolean } | null = null;
  let orbit = 0,
    desiredAngle = 0;
  function drag(e: PointerEvent) {
    if (!down || !e.isPrimary) return;
    const delta = e.clientX - down.x;
    if (Math.abs(delta) > 8) down.dragged = true;
    if (down.dragged)
      desiredAngle = T.MathUtils.clamp(down.angle - (delta / canvas.clientWidth) * 1.6, -0.48, 0.48);
  }
  function cancel() {
    down = null;
  }
  function tap(e: PointerEvent) {
    const start = down;
    down = null;
    if (!start || start.dragged || !e.isPrimary || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8)
      return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new T.Vector2(
      ((e.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((e.clientY - rect.top) * 2) / rect.height,
    );
    ray.setFromCamera(ndc, camera);
    const hit = ray.ray.intersectPlane(plane, new V());
    if (!hit) return;
    const obstruction = ray.intersectObjects([view, loaded.scene, land.shore, waterfall.root], true)[0];
    if (obstruction && obstruction.point.y > 1) return;
    for (const l of life.leaves) {
      const screen = pos(l.position.x, l.position.y, 19).project(camera);
      if (Math.hypot((screen.x - ndc.x) * rect.width, (screen.y - ndc.y) * rect.height) < 44) {
        life.open(l);
        return;
      }
    }
    const p = { x: hit.x + 724, y: hit.z / 1.12 + 543 };
    if (boundary.contains(p, 16)) {
      life.waves.injectAt(p.x, p.y, 5);
      options.onFeedRequest(p);
    }
  }
  function start(e: PointerEvent) {
    if (e.isPrimary && e.button === 0) {
      down = { x: e.clientX, y: e.clientY, angle: desiredAngle, dragged: false };
      canvas.setPointerCapture(e.pointerId);
    }
  }
  function resize() {
    const w = container.clientWidth,
      h = container.clientHeight;
    if (!w || !h) return;
    const density = Math.min(Math.max(window.devicePixelRatio, w < 760 ? 1.75 : 1.15), 2, 1920 / w, 1550 / h);
    renderer.setPixelRatio(density);
    renderer.setSize(w, h, false);
    water.resize(canvas.width, canvas.height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  const sun = light(scene, true);
  light(under);
  const destroy = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener("pointerdown", start);
    canvas.removeEventListener("pointerup", tap);
    canvas.removeEventListener("pointermove", drag);
    canvas.removeEventListener("pointercancel", cancel);
    canvas.remove();
    life.destroy();
    sun.shadow.dispose();
    water.destroy();
    release(under);
    release(scene);
    renderer.dispose();
  };
  try {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0, 0);
    garden.add(loaded.scene);
    scene.add(garden, water.mesh);
    const cat = kitten(loaded.scene),
      koi = school(under, life),
      lotus = lotuses(garden, under, life);
    const setGarden = (key: Garden) => {
      if (land) {
        for (const obj of [land.bed, land.shore, view, waterfall.root]) {
          obj.removeFromParent();
          release(obj);
        }
      }
      moon = key === "b";
      canvas.dataset.garden = key;
      land = banks(moon);
      view = architecture(moon);
      waterfall = spring(moon, life);
      under.add(land.bed);
      garden.add(land.shore, view, waterfall.root);
      water.setSpring(waterfall.impact);
      cat(life, 0.01, tilt, moon);
      lotus(moon);
      waterfall.update();
      // Cache sun shadows from upright geometry, never its reflection.
      renderer.shadowMap.needsUpdate = true;
      water.cacheShadows(renderer, scene, camera);
    };
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";
    canvas.title = "左右拖动可环看，轻点水面可投喂";
    canvas.setAttribute("aria-label", "三维锦鲤池，轻点水面投喂，轻点祈愿叶查看心愿");
    container.appendChild(canvas);
    observer.observe(container);
    resize();
    canvas.addEventListener("pointerdown", start);
    canvas.addEventListener("pointerup", tap);
    canvas.addEventListener("pointermove", drag);
    canvas.addEventListener("pointercancel", cancel);
    function draw(now: number) {
      if (ended) return;
      const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) * 0.001)) : 1 / 60;
      if (now - last < 13 && last > 0) {
        frame = requestAnimationFrame(draw);
        return;
      }
      last = now;
      const moving = Math.abs(goal - tilt) > 0.001 || Math.abs(orbit - desiredAngle) > 0.001;
      orbit = T.MathUtils.damp(orbit, desiredAngle, 9, dt);
      tilt = moving ? T.MathUtils.damp(tilt, goal, 4.7, dt) : goal;
      // Move along an arc, pulling back the lens for a readable feeding view.
      const narrow = T.MathUtils.clamp((1.7 - camera.aspect) / 0.9, 0, 1);
      const angle = T.MathUtils.lerp(1.05, 0.307 + narrow * 0.143, tilt);
      const yaw = (moon ? -0.032 : 0.032) * tilt + orbit;
      const halfWidth = T.MathUtils.lerp(
        Math.max(806, 615 * camera.aspect),
        Math.max(804 - 215 * narrow, 492 * camera.aspect),
        tilt,
      );
      const distance = T.MathUtils.lerp(2650, 875 + narrow * 155, tilt);
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(halfWidth / (distance * camera.aspect)));
      camera.updateProjectionMatrix();
      target.set(0, T.MathUtils.lerp(32, 119 - narrow * 32, tilt), -24);
      const arm = distance * Math.cos(angle);
      camera.position.set(arm * Math.sin(yaw), distance * Math.sin(angle), arm * Math.cos(yaw)).add(target);
      camera.lookAt(target);
      mist.near = 1540 + (1 - tilt) * 2050;
      mist.far = mist.near + 2940;
      summer.update(life.elapsed, camera, moon);
      life.step(dt);
      cat(life, dt, tilt, moon);
      koi(dt);
      lotus(moon);
      waterfall.update();
      water.render(renderer, camera, under, scene, garden, summer.horizon, life.elapsed, moving);
      frame = requestAnimationFrame(draw);
    }
    camera.position.set(0, 2000, 1200);
    camera.lookAt(0, 0, 0);
    setGarden(variant);
    draw(performance.now());
    return {
      destroy,
      feedAt: life.feedAt.bind(life),
      getDefaultFeedPoint: life.getDefaultFeedPoint.bind(life),
      resumeWishLeaves: life.resumeWishLeaves.bind(life),
      setWishes: life.setWishes.bind(life),
      setGarden,
      setOblique: (on: boolean) => {
        goal = on ? 1 : 0;
        desiredAngle = 0;
      },
    };
  } catch (error) {
    destroy();
    throw error;
  }
}

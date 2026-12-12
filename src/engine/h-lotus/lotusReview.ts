import type { Fish } from "./Fish";
import type { LotusLayer } from "./LotusLayer";
import type { Vector } from "./lotusPhysics";
import { captureReviewFish, placeReviewFish, restoreReviewFish } from "./lotusReviewPose";
import { isLocalLotusReview } from "./lotusReviewMode";
import type { SunWeather } from "./sunlightField";
import { attachOpticsControls } from "./opticsReviewControls";
import type { WaterOptics } from "./waterOptics";
import type { SceneColor } from "./sceneColor";
import { attachSceneColorControls } from "./sceneColorControls";

type ReviewOptions = { ripple: (point: Vector) => void; feed: (point: Vector) => void; foodCount: () => number; foodState: () => { spawned: number; eaten: number; expired: number; contacts: number; mouthContacts: number; oldestSeconds: number; grains: { x: number; y: number; radius: number }[] }; flowerRipple: () => void; flowerState: () => { id: string; angle: number; lift: number }[]; fishes: Fish[]; layeredBed: boolean; setDepthEnabled: (enabled: boolean) => void; setOptics: (value: WaterOptics) => void; setSceneColor: (value: SceneColor) => void; setWaterColor: (value: SceneColor) => void; inletRipple: () => void; outletFeed: () => void; setLightEnabled: (enabled: boolean) => void; setWeather: (weather: SunWeather) => void; outletRipple: () => void; waterState: () => { inletPulses: number; inletHeight: number; fishWakes: number; outletHeight: number; outletInside: boolean } };
export type LotusReviewController = {
  paused: boolean;
  beforeFishUpdate: (deltaSeconds: number) => Fish | null;
  afterUpdate: (deltaSeconds: number) => void;
  destroy: () => void;
};

export function attachLotusReview(host: HTMLElement, lotus: LotusLayer, options: ReviewOptions): LotusReviewController | null {
  if (!isLocalLotusReview(location)) return null;
  const target = lotus.simulation.bodies.find(body => body.anchor.x === 358 && body.anchor.y === 565);
  const fish = options.fishes[0];
  if (!target || !fish) return null;
  const panel = document.createElement("section");
  panel.dataset.lotusReview = "true";
  panel.dataset.demo = "idle";
  panel.setAttribute("aria-label", "荷叶本地验收");
  panel.style.cssText = "position:relative;padding:12px;border:1px solid #d5bc93;border-radius:10px;background:#fffaf2;color:#573c21;font:12px/1.6 sans-serif;display:flex;flex-wrap:wrap;gap:8px;margin:10px 0";
  host.parentElement?.append(panel);
  const output = document.createElement("output");
  output.style.cssText = "flex-basis:100%;font-variant-numeric:tabular-nums";
  const notice = document.createElement("span");
  notice.textContent = `本地验收，不扣鱼粮、不写愿望。碰撞只在中心根茎，鱼从叶缘下经过不会推叶；整片刚性颤动，无网格拉伸。${options.layeredBed ? "当前使用去烘焙池底候选＋独立叶影；石岸与水域轮廓仍取原 H。" : "当前仍是历史底图，固定光纹与叶影尚未移除。"}`;
  notice.style.flexBasis = "100%";
  panel.append(notice);
  let inspecting = false;
  let showStems = false;
  let showLight = true;
  let showShadows = true;
  let elapsed = 0;
  let demo: { age: number; surface: boolean; original: ReturnType<typeof captureReviewFish>; scale: number } | null = null;
  const runButtons: HTMLButtonElement[] = [];
  const button = (label: string, callback: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.style.cssText = "min-height:44px;padding:8px 10px;border:1px solid #d5bc93;background:white;border-radius:6px;cursor:pointer";
    element.addEventListener("click", callback);
    panel.append(element);
    return element;
  };
  const setInspection = (enabled: boolean) => {
    inspecting = enabled;
    lotus.inspectShadows(enabled);
    pairs.setAttribute("aria-pressed", String(enabled));
  };
  const restore = () => {
    if (demo) restoreReviewFish(fish, demo.original);
    lotus.resetFishContact(fish);
    demo = null;
    panel.dataset.demo = "idle";
    runButtons.forEach(element => { element.disabled = false; });
    stop.disabled = true;
    pairs.disabled = false;
    controller.afterUpdate(0.2);
  };
  const resume = () => {
    controller.paused = false;
    pause.textContent = "暂停观察";
    pause.setAttribute("aria-pressed", "false");
    panel.dataset.paused = "false";
  };
  const start = (surface: boolean) => {
    if (demo) return;
    resume();
    setInspection(false);
    demo = { age: 0, surface, original: captureReviewFish(fish), scale: lotus.view.scale.x };
    lotus.resetFishContact(fish);
    panel.dataset.demo = surface ? "contact" : "underpass";
    panel.dataset.demoAge = "0";
    panel.dataset.peakOffset = "0";
    panel.dataset.contactStart = String(lotus.simulation.contactSteps);
    runButtons.forEach(element => { element.disabled = true; });
    stop.disabled = false;
    pairs.disabled = true;
  };
  const pairs = button("检查阴影配对", () => setInspection(!inspecting));
  pairs.setAttribute("aria-pressed", "false");
  const stems = button("显示根茎碰撞点", () => {
    showStems = !showStems;
    lotus.inspectStems(showStems);
    stems.setAttribute("aria-pressed", String(showStems));
  });
  stems.setAttribute("aria-pressed", "false");
  runButtons.push(button("鱼从叶下通过", () => start(false)));
  runButtons.push(button("轻碰中心根茎", () => start(true)));
  runButtons.push(button("免扣费真实投喂", () => {
    resume();
    setInspection(false);
    panel.dataset.contactStart = String(lotus.simulation.contactSteps);
    options.feed(lotus.toWorld({ x: target.anchor.x + target.radius * 0.8, y: target.anchor.y }));
  }));
  runButtons.push(button("单点水波", () => {
    resume();
    setInspection(false);
    options.ripple(lotus.toWorld({ x: target.anchor.x - target.radius * 1.6, y: target.anchor.y }));
  }));
  const pause = button("暂停观察", () => {
    controller.paused = !controller.paused;
    pause.textContent = controller.paused ? "继续观察" : "暂停观察";
    pause.setAttribute("aria-pressed", String(controller.paused));
    panel.dataset.paused = String(controller.paused);
  });
  pause.setAttribute("aria-pressed", "false");
  button("荷花旁水波", () => { resume(); options.flowerRipple(); });
  const stop = button("停止演示", restore);
  stop.disabled = true;
  if (options.layeredBed) {
    attachOpticsControls(panel, options);
    attachSceneColorControls(panel, options.setSceneColor);
    attachSceneColorControls(panel, options.setWaterColor, "water");
    button("入水口涟漪", () => { resume(); options.inletRipple(); });
    button("出水口投喂测试", () => { resume(); options.outletFeed(); });
    const weatherModes: SunWeather[] = ["clouds", "clear", "overcast"];
    const weatherLabels = ["日照：流云", "日照：晴天", "日照：阴天"];
    let weatherIndex = 0;
    panel.dataset.weather = weatherModes[0];
    const weather = button(weatherLabels[0], () => {
      weatherIndex = (weatherIndex + 1) % weatherModes.length;
      options.setWeather(weatherModes[weatherIndex]);
      weather.textContent = weatherLabels[weatherIndex];
      panel.dataset.weather = weatherModes[weatherIndex];
    });
    button("出水口涟漪", () => { resume(); options.outletRipple(); });
    const light = button("关闭动态光纹", () => {
      showLight = !showLight;
      options.setLightEnabled(showLight);
      light.textContent = showLight ? "关闭动态光纹" : "开启动态光纹";
      panel.dataset.lightEnabled = String(showLight);
    });
    const shadows = button("隐藏动态叶影", () => {
      showShadows = !showShadows;
      lotus.shadows.visible = showShadows;
      shadows.textContent = showShadows ? "隐藏动态叶影" : "显示动态叶影";
      panel.dataset.shadowsEnabled = String(showShadows);
    });
  }
  const comparison = document.createElement("a");
  const comparisonUrl = new URL(location.href);
  if (options.layeredBed) comparisonUrl.searchParams.set("lotusBed", "baked");
  else comparisonUrl.searchParams.set("lotusBed", "layered");
  comparison.href = comparisonUrl.pathname + comparisonUrl.search;
  comparison.textContent = options.layeredBed ? "历史底图对照 ↗" : "查看去烘焙分层候选 ↗";
  comparison.style.cssText = "align-self:center;padding:8px;color:inherit;text-decoration:underline";
  panel.append(comparison);
  panel.append(output);
  const controller: LotusReviewController = {
    paused: false,
    beforeFishUpdate(deltaSeconds) {
      if (!demo) return null;
      if (lotus.view.scale.x !== demo.scale) {
        restore();
        return null;
      }
      demo.age += deltaSeconds;
      panel.dataset.demoAge = String(demo.age);
      if (demo.age >= 5) {
        restore();
        return null;
      }
      const progress = Math.min(1, demo.age / 2);
      const head = { x: target.anchor.x + (progress - 0.5) * target.radius * 4, y: target.anchor.y + target.radius * (demo.surface ? 0.08 : 0.68) };
      const position = lotus.toWorld(head);
      position.x -= fish.view.width * 0.3;
      placeReviewFish(fish, position, { x: demo.age < 2 ? target.radius * 2 * lotus.view.scale.x : 0.001, y: 0 }, false, demo.original);
      return fish;
    },
    afterUpdate(deltaSeconds) {
      elapsed += deltaSeconds;
      panel.dataset.stemOffsetX = String(target.offset.x);
      panel.dataset.stemOffsetY = String(target.offset.y);
      panel.dataset.stemAngle = String(target.angle);
      panel.dataset.flowers = JSON.stringify(options.flowerState());
      const waterState = options.waterState();
      panel.dataset.inletPulses = String(waterState.inletPulses);
      panel.dataset.inletHeight = String(waterState.inletHeight);
      panel.dataset.fishWakes = String(waterState.fishWakes);
      panel.dataset.seekingFish = String(options.fishes.filter(fish => fish.state === "seekFood").length);
      panel.dataset.peckingFish = String(options.fishes.filter(fish => fish.peckAmount > 0.1).length);
      panel.dataset.fishMotion = JSON.stringify(options.fishes.map(fish => ({ state: fish.motionState, x: fish.position.x, y: fish.position.y, speed: Math.hypot(fish.velocity.x, fish.velocity.y), heading: fish.view.rotation, peck: fish.peckAmount })));
      panel.dataset.outletHeight = String(waterState.outletHeight);
      panel.dataset.outletInside = String(waterState.outletInside);
      if (demo) panel.dataset.peakOffset = String(Math.max(Number(panel.dataset.peakOffset), Math.hypot(target.offset.x, target.offset.y)));
      if (elapsed < 0.15) return;
      elapsed = 0;
      const state = { ...lotus.snapshot(), foods: options.foodCount(), eatingFish: options.fishes.filter(fish => fish.state === "eating").length, controlled: Boolean(demo) };
      const foodState = options.foodState();
      panel.dataset.foodState = JSON.stringify(foodState);
      panel.dataset.snapshot = JSON.stringify(state);
      output.textContent = `${state.shadows} 片刚性荷叶 · 中心根茎碰撞 · 位移 ${state.maxOffsetDiameterPercent.toFixed(2)}% 叶径 · 转角 ${state.maxRotationDegrees.toFixed(2)}° · 鱼粮 ${state.foods} / 已吃 ${foodState.eaten} / 已淡出 ${foodState.expired} · 漂浮 ${foodState.oldestSeconds.toFixed(1)}秒 · 颗粒碰撞 ${foodState.contacts} · 根茎接触 ${state.contactSteps}（${state.lastContactId ?? "暂无"}） · ${demo ? "受控演示中" : "自然游动"}`;
    },
    destroy() {
      restore();
      panel.remove();
    },
  };
  controller.afterUpdate(0.2);
  return controller;
}

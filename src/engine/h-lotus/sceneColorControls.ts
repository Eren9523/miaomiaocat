import { COLOR_RANGES, normalizeSceneColor, readSceneColor, SCENE_COLOR_STORAGE, type SceneColor } from "./sceneColor";

export function attachSceneColorControls(panel: HTMLElement, applyColor: (value: SceneColor) => void, scope: "scene" | "water" = "scene") {
  const waterOnly = scope === "water";
  const prefix = waterOnly ? "水体" : "";
  const storageKey = waterOnly ? "pond-h-water-color-v1" : SCENE_COLOR_STORAGE;
  let value = normalizeSceneColor();
  try { value = readSceneColor(localStorage, storageKey); } catch { value = normalizeSceneColor(); }
  let comparing = false;
  const controls = document.createElement("fieldset");
  controls.style.cssText = "flex-basis:100%;min-width:0;display:flex;flex-wrap:wrap;gap:8px;padding:10px;border:1px solid #dcc8ab;border-radius:8px;background:white";
  const legend = document.createElement("legend");
  legend.textContent = waterOnly ? "仅水体调色 · 不改变石岸、鱼、荷叶和草" : "整体环境调色 · 最后作用于整个池塘";
  controls.append(legend);
  const advanced = document.createElement("details");
  advanced.style.cssText = "flex-basis:100%";
  const summary = document.createElement("summary");
  summary.textContent = "更多：色相 / 暗部 / 高光 / 中间调";
  summary.style.cssText = "cursor:pointer;min-height:44px;line-height:44px";
  advanced.append(summary);
  const sliders: { key: keyof SceneColor; input: HTMLInputElement; output: HTMLOutputElement }[] = [];
  const apply = () => {
    applyColor(comparing ? normalizeSceneColor() : value);
    panel.dataset[waterOnly ? "waterColor" : "sceneColor"] = JSON.stringify(value);
    panel.dataset[waterOnly ? "waterColorBypass" : "colorBypass"] = String(comparing);
    for (const slider of sliders) {
      slider.input.value = String(value[slider.key]);
      slider.input.disabled = comparing;
      slider.output.value = value[slider.key].toFixed(2);
    }
  };
  const save = () => { try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { return; } };
  for (const key of Object.keys(COLOR_RANGES) as (keyof SceneColor)[]) {
    const range = COLOR_RANGES[key];
    const label = document.createElement("label");
    label.style.cssText = "flex:1 1 280px;display:flex;align-items:center;gap:8px;min-width:0";
    label.append(range.title);
    const input = document.createElement("input");
    input.type = "range";
    input.setAttribute("aria-label", prefix + range.title);
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = String(range.step);
    input.style.cssText = "flex:1;min-width:60px;min-height:44px;accent-color:#628678";
    const output = document.createElement("output");
    input.addEventListener("input", () => { value = normalizeSceneColor({ ...value, [key]: Number(input.value) }); apply(); save(); });
    sliders.push({ key, input, output });
    label.append(input, output);
    if (["hue", "shadows", "highlights", "gamma"].includes(key)) advanced.append(label);
    else controls.append(label);
  }
  controls.append(advanced);
  const button = (title: string, callback: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = prefix + title;
    element.style.cssText = "min-height:44px;padding:8px;border:1px solid #d5bc93;border-radius:6px;background:white;cursor:pointer";
    element.addEventListener("click", callback);
    controls.append(element);
    return element;
  };
  const compare = button("调色前后对照", () => {
    comparing = !comparing;
    compare.setAttribute("aria-pressed", String(comparing));
    compare.textContent = prefix + (comparing ? "返回我的调色" : "调色前后对照");
    apply();
  });
  compare.setAttribute("aria-pressed", "false");
  button("重置调色", () => {
    value = normalizeSceneColor();
    comparing = false;
    compare.setAttribute("aria-pressed", "false");
    compare.textContent = prefix + "调色前后对照";
    apply(); save();
  });
  const hint = document.createElement("span");
  hint.style.flexBasis = "100%";
  hint.textContent = waterOnly ? "先处理水底与水流，再叠加整体环境调色；水体参数独立保存和重置，不染色鱼、植物和石岸。" : "包含整个池塘，不影响页面文字；设置仅保存在本浏览器的验收页。冷暖负值偏冷，正值偏暖；过强调色会损失细节。";
  controls.append(hint);
  panel.append(controls);
  apply();
}

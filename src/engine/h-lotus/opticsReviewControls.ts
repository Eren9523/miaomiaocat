import { normalizeOptics, OPTICAL_DEPTH, readOptics, saveOptics, SUN_FOCUS, type WaterOptics } from "./waterOptics";

export function attachOpticsControls(panel: HTMLElement, options: {
  setOptics: (value: WaterOptics) => void;
  setDepthEnabled: (enabled: boolean) => void;
}) {
  let value = normalizeOptics();
  try { value = readOptics(localStorage); } catch { value = normalizeOptics(); }
  let enabled = true;
  const controls = document.createElement("div");
  controls.style.cssText = "flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px;border:1px solid #dcc8ab;border-radius:8px;background:#fff";
  panel.insertBefore(controls, panel.firstChild);
  const sliders: { key: keyof WaterOptics; input: HTMLInputElement; output: HTMLOutputElement }[] = [];
  const apply = () => {
    options.setOptics(value);
    options.setDepthEnabled(enabled);
    panel.dataset.opticalDepth = String(value.depth);
    panel.dataset.sunFocus = String(value.focus);
    panel.dataset.opticsMode = enabled ? "optical" : "original-color";
    for (const slider of sliders) {
      slider.input.value = String(value[slider.key]);
      slider.input.disabled = !enabled;
      slider.output.value = `${value[slider.key].toFixed(2)} ×`;
    }
  };
  const persist = () => { try { saveOptics(localStorage, value); } catch { return; } };
  for (const [key, title, range] of [["depth", "光学水深", OPTICAL_DEPTH], ["focus", "阳光聚光", SUN_FOCUS]] as const) {
    const row = document.createElement("div");
    row.style.cssText = "flex:1 1 320px;display:flex;align-items:center;gap:8px;min-width:0";
    const label = document.createElement("label");
    label.htmlFor = `pond-optical-${key}`;
    label.textContent = title;
    label.style.whiteSpace = "nowrap";
    const input = document.createElement("input");
    input.id = label.htmlFor;
    input.type = "range";
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = String(range.step);
    input.setAttribute("aria-describedby", "pond-optical-hint");
    input.style.cssText = "flex:1;min-width:70px;min-height:44px;accent-color:#628678";
    const output = document.createElement("output");
    output.setAttribute("for", input.id);
    output.style.cssText = "min-width:50px;font-variant-numeric:tabular-nums";
    input.addEventListener("input", () => { value = normalizeOptics({ ...value, [key]: Number(input.value) }); apply(); persist(); });
    sliders.push({ key, input, output });
    row.append(label, input, output);
    controls.append(row);
  }
  const button = (label: string, callback: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.style.cssText = "min-height:44px;padding:8px 10px;border:1px solid #d5bc93;background:white;border-radius:6px;cursor:pointer";
    element.addEventListener("click", callback);
    controls.append(element);
    return element;
  };
  const comparison = button("原水色对照", () => {
    enabled = !enabled;
    comparison.textContent = enabled ? "原水色对照" : "返回光学水色";
    comparison.setAttribute("aria-pressed", String(!enabled));
    apply();
  });
  comparison.setAttribute("aria-pressed", "false");
  button("重置试调值", () => {
    value = normalizeOptics();
    enabled = true;
    comparison.textContent = "原水色对照";
    comparison.setAttribute("aria-pressed", "false");
    apply();
    persist();
  });
  const hint = document.createElement("span");
  hint.id = "pond-optical-hint";
  hint.style.cssText = "flex-basis:100%;color:#796950";
  hint.textContent = "光学水深只改变透光与水色，不拉伸底图、不加强水波；阳光聚光只调亮纹，不提高全池曝光。相对值非米数，保存在本机。对照仅切换水色/光纹着色，不恢复拉伸。";
  controls.append(hint);
  apply();
}

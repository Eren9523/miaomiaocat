import type { ColorMatrix } from "pixi.js";

export const SCENE_COLOR_STORAGE = "pond-h-scene-color-v1";
export const COLOR_RANGES = {
  exposure: { title: "曝光", min: -0.6, max: 0.6, step: 0.02, initial: 0 },
  saturation: { title: "饱和度", min: 0.4, max: 1.6, step: 0.02, initial: 1 },
  contrast: { title: "明暗对比", min: 0.7, max: 1.3, step: 0.02, initial: 1 },
  warmth: { title: "冷暖", min: -1, max: 1, step: 0.05, initial: 0 },
  tint: { title: "偏绿 / 偏洋红", min: -1, max: 1, step: 0.05, initial: 0 },
  hue: { title: "色相微调", min: -30, max: 30, step: 1, initial: 0 },
  shadows: { title: "暗部层次", min: -1, max: 1, step: 0.05, initial: 0 },
  highlights: { title: "高光层次", min: -1, max: 1, step: 0.05, initial: 0 },
  gamma: { title: "中间调", min: 0.7, max: 1.4, step: 0.02, initial: 1 },
} as const;
export type SceneColor = { [Key in keyof typeof COLOR_RANGES]: number };

export function normalizeSceneColor(value: Partial<SceneColor> = {}): SceneColor {
  return Object.fromEntries(Object.entries(COLOR_RANGES).map(([key, range]) => {
    const input = value[key as keyof SceneColor];
    return [key, typeof input === "number" && Number.isFinite(input) ? Math.max(range.min, Math.min(range.max, input)) : range.initial];
  })) as SceneColor;
}

export function sceneColorMatrix(input: Partial<SceneColor>): ColorMatrix {
  const value = normalizeSceneColor(input);
  const gain = Math.pow(2, value.exposure);
  const channels = [1 + value.warmth * 0.12 + value.tint * 0.04, 1 - value.tint * 0.08, 1 - value.warmth * 0.12 + value.tint * 0.04];
  const luminance = [0.2126, 0.7152, 0.0722];
  const matrix: number[] = [];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      matrix.push(((1 - value.saturation) * luminance[column] + (row === column ? value.saturation : 0)) * value.contrast * gain * channels[row]);
    }
    matrix.push(0, 0.5 * (1 - value.contrast) * gain * channels[row]);
  }
  matrix.push(0, 0, 0, 1, 0);
  return matrix as ColorMatrix;
}

export function readSceneColor(storage: Pick<Storage, "getItem">, key = SCENE_COLOR_STORAGE): SceneColor {
  try { return normalizeSceneColor(JSON.parse(storage.getItem(key) ?? "{}") ?? {}); }
  catch { return normalizeSceneColor(); }
}

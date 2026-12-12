export const POND_HEIGHT = { min: 0, max: 2.4, step: 0.05, initial: 1 } as const;
export const POND_HEIGHT_STORAGE = "pond-h-lotus-water-column-v15";

export function clampPondHeight(value: number) {
  return Number.isFinite(value) ? Math.max(POND_HEIGHT.min, Math.min(POND_HEIGHT.max, value)) : POND_HEIGHT.initial;
}

export function readPondHeight(storage: Pick<Storage, "getItem">) {
  try {
    const saved = storage.getItem(POND_HEIGHT_STORAGE);
    return saved === null || saved.trim() === "" ? POND_HEIGHT.initial : clampPondHeight(Number(saved));
  } catch {
    return POND_HEIGHT.initial;
  }
}

export function savePondHeight(storage: Pick<Storage, "setItem">, value: number) {
  try {
    storage.setItem(POND_HEIGHT_STORAGE, String(clampPondHeight(value)));
  } catch {
    return;
  }
}

export function pondHeightOptics(height: number, legacy: boolean, enabled: boolean) {
  const column = legacy ? 1 : clampPondHeight(height);
  return { column, refraction: !enabled || legacy ? 1 : column };
}

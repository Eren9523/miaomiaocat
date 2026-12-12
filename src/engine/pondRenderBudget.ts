/** Respect native pixel density instead of forcing supersampling on 1x screens. */
export function getPondRenderResolution(deviceRatio: number, isMobile: boolean) {
  const ratio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  return Math.min(ratio, isMobile ? 1.75 : 2);
}

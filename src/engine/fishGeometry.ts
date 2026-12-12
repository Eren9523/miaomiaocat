export function getFishContainmentPadding(radius: number) {
  return Math.max(18, radius * 0.78);
}

export function getFishTargetLengths(isMobile: boolean) {
  return isMobile
    ? [64, 56, 60, 52, 62]
    : [70, 60, 65, 55, 73, 62, 52, 68];
}

export const FISH_REST_DUTY_RANGE = {
  min: 0.42,
  max: 0.56,
};

export function getFishRestDutyCycle(restSeconds: number, activeSeconds: number) {
  const total = restSeconds + activeSeconds;
  return total <= 0 ? 0 : restSeconds / total;
}

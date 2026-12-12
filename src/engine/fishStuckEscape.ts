export type StuckEscapeState = {
  stuckSeconds: number;
  cooldownSeconds: number;
};

export type StuckEscapeInput = {
  deltaSeconds: number;
  pressure: number;
};

const ESCAPE_AFTER_SECONDS = 3;
const ESCAPE_COOLDOWN_SECONDS = 2.4;
const PRESSURE_THRESHOLD = 0.72;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function updateStuckEscapeState(state: StuckEscapeState, input: StuckEscapeInput) {
  const deltaSeconds = Math.max(0, input.deltaSeconds);
  const cooldownSeconds = Math.max(0, state.cooldownSeconds - deltaSeconds);
  const pressure = clamp(input.pressure, 0, 1.6);
  let stuckSeconds = state.stuckSeconds;

  if (pressure >= PRESSURE_THRESHOLD) {
    stuckSeconds += deltaSeconds;
  } else {
    stuckSeconds = Math.max(0, stuckSeconds - deltaSeconds * 1.35);
  }

  const shouldEscape = stuckSeconds >= ESCAPE_AFTER_SECONDS && cooldownSeconds <= 0;

  return {
    state: {
      stuckSeconds: shouldEscape ? 0 : stuckSeconds,
      cooldownSeconds: shouldEscape ? ESCAPE_COOLDOWN_SECONDS : cooldownSeconds,
    },
    shouldEscape,
  };
}

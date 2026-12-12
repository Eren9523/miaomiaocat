import { describe, expect, it } from "vitest";

import { updateStuckEscapeState } from "@/src/engine/fishStuckEscape";

describe("fish stuck escape timing", () => {
  it("triggers one escape after three seconds of sustained pressure", () => {
    let state = { stuckSeconds: 0, cooldownSeconds: 0 };
    let triggered = false;

    for (let index = 0; index < 6; index += 1) {
      const result = updateStuckEscapeState(state, {
        deltaSeconds: 0.5,
        pressure: 0.92,
      });
      state = result.state;
      triggered ||= result.shouldEscape;
    }

    expect(triggered).toBe(true);
    expect(state.stuckSeconds).toBe(0);
    expect(state.cooldownSeconds).toBeGreaterThan(0);
  });

  it("does not trigger for brief bumps or pressure relieved before the threshold", () => {
    let state = { stuckSeconds: 0, cooldownSeconds: 0 };

    for (let index = 0; index < 4; index += 1) {
      const result = updateStuckEscapeState(state, {
        deltaSeconds: 0.5,
        pressure: 0.88,
      });
      state = result.state;
      expect(result.shouldEscape).toBe(false);
    }

    const relieved = updateStuckEscapeState(state, {
      deltaSeconds: 0.5,
      pressure: 0.25,
    });

    expect(relieved.shouldEscape).toBe(false);
    expect(relieved.state.stuckSeconds).toBeLessThan(state.stuckSeconds);
  });

  it("uses cooldown so the same jam does not fire escape every frame", () => {
    const first = updateStuckEscapeState(
      { stuckSeconds: 2.9, cooldownSeconds: 0 },
      { deltaSeconds: 0.2, pressure: 1 }
    );

    expect(first.shouldEscape).toBe(true);

    const second = updateStuckEscapeState(first.state, {
      deltaSeconds: 0.2,
      pressure: 1,
    });

    expect(second.shouldEscape).toBe(false);
    expect(second.state.cooldownSeconds).toBeLessThan(first.state.cooldownSeconds);
  });
});

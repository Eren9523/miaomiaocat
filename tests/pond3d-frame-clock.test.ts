import { describe, expect, it } from "vitest";
import { PondFrameClock } from "../src/engine/pond3d/PondFrameClock";

describe("pond rendering cadence", () => {
  it.each([60, 90, 120, 144, 165, 240])("preserves 60 FPS cadence on a %i Hz display", (hz) => {
    const clock = new PondFrameClock(); clock.reset(0);
    let renders = 0;
    for (let i = 1; i <= hz * 10; i++) if (clock.tick(i * 1000 / hz, 60) !== null) renders++;
    expect(Math.abs(renders - 600)).toBeLessThanOrEqual(1);
  });

  it.each([60, 90, 144, 165])("preserves low quality 30 FPS cadence at %i Hz", (hz) => {
    const clock = new PondFrameClock(); clock.reset(0);
    let renders = 0;
    for (let i = 1; i <= hz * 10; i++) if (clock.tick(i * 1000 / hz, 30) !== null) renders++;
    expect(Math.abs(renders - 300)).toBeLessThanOrEqual(1);
  });

  it("reports actual intervals and resets time across a visibility pause", () => {
    const clock = new PondFrameClock(); clock.reset(0);
    expect(clock.tick(17, 60)).toBe(17);
    expect(clock.tick(34, 60)).toBe(17);
    clock.reset(60000);
    expect(clock.tick(60010, 60)).toBeNull();
    expect(clock.tick(60017, 60)).toBe(17);
  });

  it("can draw a paused view without building an unbounded catch-up backlog", () => {
    const clock = new PondFrameClock(); clock.reset(0);
    expect(clock.tick(0, 60, true)).toBe(0);
    clock.tick(60000, 60);
    expect(clock.tick(60001, 60)).toBe(1);
    expect(clock.tick(60002, 60)).toBeNull();
  });
});

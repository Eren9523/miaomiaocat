import { describe, expect, it } from "vitest";
import { CausticInteractions, MAX_IMPACTS, MAX_PELLETS, pelletPose, rippleCoefficients, RIPPLE_STEP } from "../src/engine/pond3d/causticVolume/CausticInteractions";
import { causticShaders } from "../src/engine/pond3d/causticVolume/CausticShaders";

const contains = (positionX: number, positionZ: number) => positionX * positionX + positionZ * positionZ < 0.8 * 0.8;

function advance(interactions: CausticInteractions, seconds: number, rate = 60) {
  for (let index = 0; index < seconds * rate; index++) interactions.advance(1 / rate);
}

describe("separate surface interactions", () => {
  it("rejects land hits and keeps only a bounded queue", () => {
    const interactions = new CausticInteractions(contains);
    expect(interactions.impact(1, 1)).toBe(false);
    expect(interactions.feed(1, 1)).toBe(0);
    for (let index = 0; index < 100; index++) interactions.impact(0, 0);
    let count = 0;
    while (interactions.take()) count++;
    expect(count).toBe(MAX_IMPACTS);
    expect(interactions.counts.click).toBe(100);
  });

  it("lands each pellet once, after flight, with smaller impacts than a click", () => {
    const interactions = new CausticInteractions(contains);
    expect(interactions.feed(0, 0)).toBe(6);
    expect(interactions.counts.food).toBe(0);
    expect(pelletPose(interactions.pellets[0]).height).toBeGreaterThan(0.2);
    advance(interactions, 0.2);
    expect(interactions.counts.food).toBe(0);
    advance(interactions, 1);
    expect(interactions.counts.food).toBe(6);
    expect(interactions.pellets.every(pellet => pellet.landed)).toBe(true);
    expect(pelletPose(interactions.pellets[0]).height).toBeLessThan(0.008);
    const food = interactions.take()!;
    while (interactions.take()) {}
    interactions.impact(0, 0);
    const click = interactions.take()!;
    expect(food.radius).toBeLessThan(click.radius);
    expect(food.strength).toBeLessThan(click.strength);
    advance(interactions, 13);
    expect(interactions.counts.food).toBe(6);
    expect(interactions.pellets).toHaveLength(0);
  });

  it("limits rapid feeding and clears both pending and landed food", () => {
    const interactions = new CausticInteractions(contains);
    for (let index = 0; index < 40; index++) interactions.feed(0, 0);
    expect(interactions.pellets).toHaveLength(MAX_PELLETS);
    advance(interactions, 1);
    expect(interactions.counts.food).toBe(MAX_PELLETS);
    interactions.clear();
    expect(interactions.pellets).toHaveLength(0);
    expect(interactions.take()).toBeUndefined();
  });

  it("runs rain by elapsed time rather than display refresh rate, only within water", () => {
    for (const rate of [30, 60, 120]) {
      const interactions = new CausticInteractions(contains);
      interactions.setRain(0.5);
      advance(interactions, 2, rate);
      expect(interactions.counts.rain).toBeGreaterThanOrEqual(23);
      expect(interactions.counts.rain).toBeLessThanOrEqual(24);
      let impact;
      while ((impact = interactions.take())) expect(contains(impact.x, impact.z)).toBe(true);
      interactions.setRain(0);
      const stopped = interactions.counts.rain;
      advance(interactions, 2, rate);
      expect(interactions.counts.rain).toBe(stopped);
    }
  });

  it("freezes with zero elapsed time and disables all surface sources without a delayed burst", () => {
    const interactions = new CausticInteractions(contains);
    interactions.setRain(1); interactions.feed(0, 0);
    const initial = JSON.stringify(interactions.pellets);
    interactions.advance(0);
    expect(JSON.stringify(interactions.pellets)).toBe(initial);
    expect(interactions.counts.rain).toBe(0);
    interactions.setEnabled(false);
    expect(interactions.impact(0, 0)).toBe(false);
    expect(interactions.feed(0, 0)).toBe(0);
    advance(interactions, 60);
    expect(interactions.counts.rain).toBe(0);
    expect(interactions.counts.food).toBe(0);
    expect(interactions.pellets).toHaveLength(0);
    interactions.setEnabled(true);
    interactions.advance(0.05);
    expect(interactions.counts.rain).toBe(1);
  });

  it("uses the same propagation speed at both resolutions and obeys the stability bound", () => {
    for (const [width, height] of [[384, 288], [256, 192]]) {
      const coefficients = rippleCoefficients(width, height);
      expect(coefficients.horizontal + coefficients.vertical).toBeLessThan(1);
      expect(Math.sqrt(coefficients.horizontal) * (4 / width) / RIPPLE_STEP).toBeCloseTo(0.4);
      expect(Math.sqrt(coefficients.vertical) * (3 / height) / RIPPLE_STEP).toBeCloseTo(0.4);
    }
  });

  it("keeps bottom-light contrast separate from the shared optical height field", () => {
    const shaders = causticShaders(384, 288, 1024, 768);
    expect(shaders.surface).toContain("0.001 * uRippleStrength");
    expect(shaders.surface).not.toContain("uCausticStrength");
    expect(shaders.waterFragment).toContain("uCausticOn * uCausticStrength");
    expect(shaders.photonVertex).toContain("normalOf(w)");
    expect(shaders.waterFragment).toContain("normalOf(wave(vPos.xz))");
  });
});

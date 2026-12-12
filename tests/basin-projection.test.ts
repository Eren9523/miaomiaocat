import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BASIN_LIGHT_RAY, BASIN_VIEW_RAY, basinProjectionGLSL, projectBasinShadow, traceBasin } from "@/src/engine/h-lotus/basinProjection";

describe("retained H14/15 projection helpers, disconnected from the current optical candidate", () => {
  it("leaves the dry bank unchanged and projects a submerged floor below the surface", () => {
    const surface = { x: 0.5, y: 0.5 };
    expect(traceBasin(surface, BASIN_VIEW_RAY, () => 0)).toEqual({ ...surface, depth: 0 });
    const floor = traceBasin(surface, BASIN_VIEW_RAY, () => 0.8);
    expect(floor.depth).toBeCloseTo(0.8, 3);
    expect(floor.y).toBeCloseTo(surface.y + BASIN_VIEW_RAY.y * 0.8, 4);
    expect(surface).toEqual({ x: 0.5, y: 0.5 });
  });

  it("intersects a sloping floor instead of translating the whole background", () => {
    const surface = { x: 0.4, y: 0.5 };
    const sample = (point: { y: number }) => Math.max(0, Math.min(1, (point.y - 0.3) * 4));
    const hit = traceBasin(surface, BASIN_VIEW_RAY, sample);
    expect(hit.depth).toBeCloseTo(0.8 / (1 - BASIN_VIEW_RAY.y * 4), 3);
    expect(hit.depth).toBeCloseTo(sample(hit), 3);
  });

  it("changes actual floor intersection distance from zero to maximum column height", () => {
    const surface = { x: 0.5, y: 0.5 };
    expect(traceBasin(surface, BASIN_VIEW_RAY, () => 0.8, 0)).toEqual({ ...surface, depth: 0 });
    for (const height of [0.05, 0.5, 1, 1.8, 2.4]) {
      const hit = traceBasin(surface, BASIN_VIEW_RAY, () => 0.8, height);
      expect(hit.depth).toBeCloseTo(0.8 * height, 3);
      expect(hit.y).toBeCloseTo(surface.y + BASIN_VIEW_RAY.y * 0.8 * height, 4);
    }
    expect(traceBasin(surface, BASIN_VIEW_RAY, () => 0, 2.4)).toEqual({ ...surface, depth: 0 });
  });

  it("finds the near slope before a second intersection in a tall basin", () => {
    const sample = (point: { y: number }) => point.y > 0.48 || point.y < 0.43 ? 0.9 : 0.03;
    const hit = traceBasin({ x: 0.5, y: 0.5 }, BASIN_VIEW_RAY, sample, 2.4);
    expect(hit.y).toBeCloseTo(0.48, 4);
    expect(hit.depth).toBeLessThan(0.4);
  });

  it("separates the floating object and its floor shadow while preserving the source pose", () => {
    const leaf = { x: 0.5, y: 0.4 };
    const shallow = projectBasinShadow(leaf, () => 0.1);
    const deep = projectBasinShadow(leaf, () => 0.8);
    expect(deep.x).toBeCloseTo(leaf.x + (BASIN_LIGHT_RAY.x - BASIN_VIEW_RAY.x) * 0.8, 4);
    expect(deep.y - leaf.y).toBeGreaterThan((shallow.y - leaf.y) * 7);
    const rayBackToFloor = traceBasin(deep, BASIN_VIEW_RAY, () => 0.8);
    expect(rayBackToFloor.y - BASIN_LIGHT_RAY.y * rayBackToFloor.depth).toBeCloseTo(leaf.y, 4);
    expect(leaf).toEqual({ x: 0.5, y: 0.4 });
  });

  it("keeps the current renderer in original coordinates instead of using historical basin projection", () => {
    const shader = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(shader).not.toContain("basinHit");
    expect(shader).toContain("vec2 bedUv = vUv;");
    expect(shader).toContain("vec2 lightUv = vUv;");
    expect(shader).toContain("texture(uBed, bedUv)");
    expect(shader).toContain("texture(uLightMap, lightUv)");
    expect(shader).toContain("texture(uShadows, lightUv)");
    expect(shader).toContain("float silhouette = texture(uBed, vUv).a");
    expect(basinProjectionGLSL).toContain("basinDepthAt(surface + basinViewRay * travel)");
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain("if (!this.pondShadowMap)");
    const updateStart = engine.indexOf("const controlledFish =");
    expect(engine.indexOf("this.pondShadowMap?.update()", updateStart)).toBeGreaterThan(engine.indexOf("this.flowerLayer?.update", updateStart));
    expect(engine).toContain("this.shoreRefraction ? [this.shoreRefraction] : this.refractedBottomFilters");
    expect(engine).toContain("if (this.lotusReview?.paused) {\n      this.pondShadowMap?.update();\n      return;");
  });
});

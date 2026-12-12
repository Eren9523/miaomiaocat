import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIGHT_LENSES, LIGHT_MAP_HEIGHT, LIGHT_MAP_WIDTH, LIGHT_PATTERN_SCALE, SUNLIGHT_MOTION, makeLightGrid, sunlightBedGLSL, sunlightCloudGLSL } from "@/src/engine/h-lotus/sunlightField";

describe("independent pond light map", () => {
  it("distributes lens curvature across directions rather than two square-grid axes", () => {
    const sectors = new Set(LIGHT_LENSES.map(component => Math.floor((Math.atan2(component.vertical, component.horizontal) + Math.PI) / (Math.PI / 4))));
    expect(sectors.size).toBe(8);
    for (const component of LIGHT_LENSES) {
      expect(component.amplitude * (component.horizontal ** 2 + component.vertical ** 2)).toBeCloseTo(0.44);
    }
  });
  it("covers the banks with overscan instead of a fixed central spotlight", () => {
    const grid = makeLightGrid(4, 3);
    expect(grid.positions.length).toBe(40);
    expect(grid.uvs[0]).toBeCloseTo(-0.08);
    expect(grid.uvs.at(-1)).toBeCloseTo(1.08);
    expect(grid.positions[0]).toBeCloseTo(-0.08 * LIGHT_MAP_WIDTH, 4);
    expect(grid.positions.at(-1)).toBeCloseTo(1.08 * LIGHT_MAP_HEIGHT, 4);
    expect(sunlightCloudGLSL).not.toContain("length(point");
  });

  it("uses consistently wound triangles without missing or invalid grid cells", () => {
    const grid = makeLightGrid(7, 5);
    expect(grid.indices.length).toBe(7 * 5 * 6);
    for (let index = 0; index < grid.indices.length; index += 3) {
      const first = grid.indices[index] * 2;
      const second = grid.indices[index + 1] * 2;
      const third = grid.indices[index + 2] * 2;
      expect(Math.max(first, second, third)).toBeLessThan(grid.positions.length);
      const cross = (grid.positions[second] - grid.positions[first]) * (grid.positions[third + 1] - grid.positions[first + 1])
        - (grid.positions[second + 1] - grid.positions[first + 1]) * (grid.positions[third] - grid.positions[first]);
      expect(cross).toBeGreaterThan(0);
    }
  });

  it("produces highlights from local concentration, not nearest-cell outlines or the wave solver", () => {
    const source = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(source).toContain("dFdx(vSource)");
    expect(source).toContain("density * 16.0 - 1.15");
    expect(source).not.toContain("second - closest");
    expect(source).not.toContain("waterRipples");
    expect(source).not.toContain("wind");
    expect(source).toContain("this.lightMap.destroy(true)");
  });

  it("has explicit clear and overcast states and continuous advected cloud coordinates", () => {
    expect(sunlightCloudGLSL).toContain("if (weather > 1.5) return 0.0");
    expect(sunlightCloudGLSL).toContain("if (weather > 0.5) return 1.0");
    expect(sunlightCloudGLSL).toContain("time * vec2(-0.026, 0.011)");
    expect(sunlightCloudGLSL.match(/turn \* cloud \* 2.03/g)).toHaveLength(3);
    expect(sunlightCloudGLSL).not.toContain("- time * vec2");
    expect(sunlightCloudGLSL).not.toContain("floor(time");
  });

  it("increases cell count and gates both diffuse sunlight and caustics with the same mask", () => {
    expect(LIGHT_PATTERN_SCALE[0] / 20).toBeCloseTo(1.6);
    expect(sunlightBedGLSL).toContain("ambient + sunMask * (directSun + transmittedSun * focusedLight.x + waterFill * focusedLight.y)");
    expect(sunlightBedGLSL).toContain("pow(max(albedo");
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain("this.baseLayer.addChild(this.sunCausticMesh.view)");
    expect(engine).toContain("this.sunCausticMesh.setCausticsEnabled(enabled)");
  });

  it("moves caustics faster without accelerating clouds at the same rate", () => {
    expect(SUNLIGHT_MOTION.caustics / 0.24).toBeCloseTo(7 / 3);
    expect(SUNLIGHT_MOTION.clouds).toBeGreaterThan(1);
    expect(SUNLIGHT_MOTION.clouds).toBeLessThan(1.3);
  });

  it("spreads focused illumination locally without adding light throughout the pond", () => {
    const source = readFileSync("src/engine/h-lotus/PondSunlight.ts", "utf8");
    expect(source).toContain("max(0.0, broadDensity - 1.0)");
    expect(source).toContain("vec2(core, shoulder) * uStrength * uCausticsEnabled");
    expect(sunlightCloudGLSL).toContain("exp(-opticalDepth * 3.2)");
    expect(sunlightBedGLSL).toContain("vec3(1.0) - exp(-radiance)");
  });
});

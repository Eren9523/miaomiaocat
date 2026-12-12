import { describe, expect, it } from "vitest";

import { getSunCausticTextureSize } from "@/src/engine/SunCausticMesh";

describe("sun caustic texture budget", () => {
  it("uses a smaller procedural texture on mobile without reducing desktop detail", () => {
    expect(getSunCausticTextureSize(true)).toBe(256);
    expect(getSunCausticTextureSize(false)).toBe(512);
  });
});

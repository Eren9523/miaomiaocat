import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("unbaked bed candidate", () => {
  it("uses the new bed only below the original water mask and keeps the original rim", () => {
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain("isLayeredBed(window.location.search)");
    expect(engine).toContain("this.background = new Sprite(textures.base)");
    expect(engine).toContain("new Sprite(textures.diffuseBed ?? textures.base)");
    expect(engine).toContain("this.baseLayer.mask = this.baseLayerMaskSprite");
    expect(engine).toContain('"/assets/pond-lotus/bed-diffuse-v1.png"');
  });

  it("keeps shadows off the baked mode and couples them to the actual rigid leaf pose", () => {
    const layer = readFileSync("src/engine/h-lotus/LotusLayer.ts", "utf8");
    expect(layer).toContain("this.shadows.visible = layeredBed");
    expect(layer).toContain("shadow.position.set(LOTUS_LAYOUT[index].shadowX + body.offset.x, LOTUS_LAYOUT[index].shadowY + body.offset.y)");
    expect(layer).toContain("shadow.rotation = sprite.rotation");
    expect(layer).not.toContain("Mesh");
    const engine = readFileSync("src/engine/h-lotus/KoiPondEngine.ts", "utf8");
    expect(engine).toContain("new PondShadowMap(this.app.renderer, this.plantShadowLayer, this.shadowLayer)");
    expect(engine).toContain("this.pondShadowMap?.texture");
    expect(engine).not.toContain("this.plantShadowLayer.filters = this.leafShadowFilters");
    expect(engine).not.toContain("this.lotusLayer.shadows.filterArea = this.waterFilterArea");
    expect(engine.indexOf("this.scene.addChild(this.plantShadowLayer)")).toBeLessThan(engine.indexOf("this.scene.addChild(this.fishLayer)"));
  });
});

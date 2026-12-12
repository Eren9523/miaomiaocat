import { Container, Matrix, RenderTexture, type Renderer } from "pixi.js";
import type { WaterRect } from "./waterDomain";

export class PondShadowMap {
  readonly texture = RenderTexture.create({ width: 1024, height: 768, scaleMode: "linear" });
  private readonly source = new Container();
  private readonly transform = new Matrix();

  constructor(private readonly renderer: Renderer, plants: Container, fish: Container) {
    this.source.addChild(plants, fish);
  }

  resize(rect: WaterRect) {
    const horizontal = this.texture.width / Math.max(1, rect.w);
    const vertical = this.texture.height / Math.max(1, rect.h);
    this.transform.set(horizontal, 0, 0, vertical, -rect.x * horizontal, -rect.y * vertical);
  }

  update() {
    this.renderer.render({ container: this.source, target: this.texture, transform: this.transform, clear: true, clearColor: [0, 0, 0, 0] });
  }

  destroy() {
    this.source.removeChildren();
    this.source.destroy();
    this.texture.destroy(true);
  }
}

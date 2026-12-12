import { Container, Sprite, type Texture } from "pixi.js";

import type { PondBounds } from "./fishBehavior";
import type { FlowField } from "./FlowField";

export type PondPortTextures = {
  inletFall: Texture;
  outletFall: Texture;
  rippleA: Texture;
  rippleB: Texture;
};

export class PondPortMotion {
  readonly view = new Container();

  private readonly inletFall: Sprite;
  private readonly outletFall: Sprite;
  private readonly inletRipple: Sprite;
  private readonly outletRipple: Sprite;

  constructor(textures: PondPortTextures) {
    this.view.eventMode = "none";

    this.inletFall = this.createSprite(textures.inletFall, 0.7);
    this.outletFall = this.createSprite(textures.outletFall, 0.58);
    this.inletRipple = this.createSprite(textures.rippleA, 0.28);
    this.outletRipple = this.createSprite(textures.rippleB, 0.24);

    this.view.addChild(this.inletFall, this.outletFall, this.inletRipple, this.outletRipple);
  }

  resize(bounds: PondBounds, flowField: FlowField) {
    const fallWidth = Math.max(42, bounds.rx * 0.2);
    const rippleWidth = Math.max(70, bounds.rx * 0.32);

    this.inletFall.position.set(flowField.inlet.x, flowField.inlet.y + bounds.ry * 0.07);
    this.outletFall.position.set(flowField.outlet.x, flowField.outlet.y - bounds.ry * 0.04);
    this.inletRipple.position.set(flowField.inlet.x, flowField.inlet.y + bounds.ry * 0.12);
    this.outletRipple.position.set(flowField.outlet.x, flowField.outlet.y - bounds.ry * 0.06);

    this.scaleToWidth(this.inletFall, fallWidth);
    this.scaleToWidth(this.outletFall, fallWidth * 0.92);
    this.scaleToWidth(this.inletRipple, rippleWidth);
    this.scaleToWidth(this.outletRipple, rippleWidth * 0.84);
  }

  update(deltaSeconds: number, elapsed: number) {
    const inletPulse = Math.sin(elapsed * 3.2);
    const outletPulse = Math.cos(elapsed * 2.7);

    this.inletFall.y += inletPulse * 1.2;
    this.outletFall.y += outletPulse * 0.9;
    this.inletFall.alpha = 0.3 + inletPulse * 0.045;
    this.outletFall.alpha = 0.24 + outletPulse * 0.04;
    this.inletFall.scale.y = Math.abs(this.inletFall.scale.x) * (1 + inletPulse * 0.035);
    this.outletFall.scale.y = Math.abs(this.outletFall.scale.x) * (0.9 + outletPulse * 0.03);

    this.inletRipple.rotation += deltaSeconds * 0.12;
    this.outletRipple.rotation -= deltaSeconds * 0.09;
    this.inletRipple.alpha = 0.18 + Math.sin(elapsed * 2.1) * 0.035;
    this.outletRipple.alpha = 0.16 + Math.cos(elapsed * 1.8) * 0.03;
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private createSprite(texture: Texture, alpha: number) {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.eventMode = "none";
    sprite.alpha = alpha;
    return sprite;
  }

  private scaleToWidth(sprite: Sprite, width: number) {
    const scale = width / Math.max(1, sprite.texture.width);
    sprite.scale.set(scale);
  }
}

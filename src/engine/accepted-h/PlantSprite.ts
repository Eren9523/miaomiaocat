import { Container, Sprite, type Texture } from "pixi.js";

export type PlantKind = "leaf" | "flower" | "bud";

type PlantSpriteOptions = {
  texture: Texture;
  kind: PlantKind;
  size: number;
  phase: number;
  baseRotation: number;
  alpha: number;
};

export class PlantSprite {
  readonly view = new Container();

  private readonly sprite: Sprite;
  private readonly kind: PlantKind;
  private readonly size: number;
  private readonly phase: number;
  private readonly baseRotation: number;
  private readonly baseAlpha: number;
  private readonly rotationAmplitude: number;
  private readonly floatAmplitude: number;
  private readonly scaleAmplitude: number;
  private readonly speed: number;
  private baseX = 0;
  private baseY = 0;

  constructor(options: PlantSpriteOptions) {
    this.kind = options.kind;
    this.size = options.size;
    this.phase = options.phase;
    this.baseRotation = options.baseRotation;
    this.baseAlpha = options.alpha;
    this.sprite = new Sprite(options.texture);
    this.sprite.anchor.set(0.5);
    this.sprite.eventMode = "none";
    this.sprite.alpha = options.alpha;
    this.view.eventMode = "none";
    this.view.addChild(this.sprite);

    const isLeaf = this.kind === "leaf";
    this.rotationAmplitude = (isLeaf ? 1.7 : this.kind === "flower" ? 0.55 : 0.8) * (Math.PI / 180);
    this.floatAmplitude = isLeaf ? 1.4 + this.size * 1.6 : this.kind === "flower" ? 0.9 : 1.1;
    this.scaleAmplitude = isLeaf ? 0.006 + (1 - Math.min(1, this.size)) * 0.004 : 0.004;
    this.speed = isLeaf ? 0.32 + (1 - Math.min(1, this.size)) * 0.18 : 0.26;
  }

  setBase(x: number, y: number, targetWidth: number) {
    this.baseX = x;
    this.baseY = y;
    this.sprite.scale.set(targetWidth / Math.max(1, this.sprite.texture.width));
  }

  setOffset(x: number, y: number) {
    this.sprite.position.set(x, y);
  }

  update(elapsed: number) {
    const sway = Math.sin(elapsed * this.speed + this.phase);
    const bob = Math.cos(elapsed * (this.speed * 0.82) + this.phase * 0.7);
    const breathe = Math.sin(elapsed * (this.speed * 0.72) + this.phase * 1.3);

    this.view.position.set(this.baseX, this.baseY + bob * this.floatAmplitude);
    this.view.rotation = this.baseRotation + sway * this.rotationAmplitude;
    this.view.scale.set(1 + breathe * this.scaleAmplitude);
    this.view.alpha = this.baseAlpha * (0.96 + sway * 0.025);
  }

  destroy() {
    this.view.destroy({ children: true });
  }
}

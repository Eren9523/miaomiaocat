import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { FLOWER_FRAMES, FlowerMotion } from "./flowerMotion";
import { LOTUS_ARTBOARD } from "./lotusLayout";
import type { LotusRect } from "./lotusFishCoupling";
import type { Vector, WaterSample } from "./lotusPhysics";

export class LotusFlowerLayer {
  readonly view = new Container();
  readonly shadows = new Container();
  private readonly flowers;

  constructor(atlas: Texture, garden = false) {
    this.view.eventMode = "none";
    this.shadows.eventMode = "none";
    const blooms = FLOWER_FRAMES.map(frame => ({
      frame, x: frame.x + frame.pivotX, y: frame.y + frame.pivotY, scale: 1, turn: 0,
    }));
    if (garden) blooms.push(
      { frame: FLOWER_FRAMES[1], x: 328, y: 773, scale: 0.69, turn: -0.34 },
      { frame: FLOWER_FRAMES[0], x: 408, y: 818, scale: 0.71, turn: 0.37 },
      { frame: FLOWER_FRAMES[0], x: 242, y: 395, scale: 0.71, turn: -0.33 },
    );
    this.flowers = blooms.map(({ frame, x, y, scale, turn }) => {
      const texture = new Texture({ source: atlas.source, frame: new Rectangle(frame.x, frame.y, frame.width, frame.height) });
      const sprite = new Sprite(texture);
      sprite.label = frame.id;
      sprite.anchor.set(frame.pivotX / frame.width, frame.pivotY / frame.height);
      sprite.position.set(x, y);
      sprite.scale.set(scale);
      if (scale < 1) sprite.tint = 0xffd9d9;
      const shadow = new Sprite(texture);
      shadow.anchor.copyFrom(sprite.anchor);
      shadow.scale.set(scale);
      shadow.position.set(sprite.x + 5, sprite.y + 8);
      shadow.tint = 0x183b35;
      shadow.alpha = 0.22;
      this.view.addChild(sprite);
      this.shadows.addChild(shadow);
      return { frame, x, y, turn, texture, sprite, shadow, motion: new FlowerMotion() };
    });
  }

  resize(rect: LotusRect) {
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w / LOTUS_ARTBOARD.width, rect.h / LOTUS_ARTBOARD.height);
    this.shadows.position.copyFrom(this.view.position);
    this.shadows.scale.copyFrom(this.view.scale);
  }

  wavePoint() {
    const frame = FLOWER_FRAMES[1];
    return this.toWorld(frame.x + frame.pivotX - 48, frame.y + frame.pivotY);
  }

  update(deltaSeconds: number, elapsed: number, sample: (point: Vector) => WaterSample) {
    for (const { frame, sprite, shadow, motion, x, y, turn } of this.flowers) {
      motion.update(deltaSeconds, elapsed, frame.phase + turn * 4, sample(this.toWorld(x, y)));
      sprite.rotation = turn + motion.angle;
      sprite.y = y + motion.lift;
      shadow.rotation = sprite.rotation;
      shadow.y = sprite.y + 8;
    }
  }

  snapshot() {
    return this.flowers.map(({ frame, motion }) => ({ id: frame.id, angle: motion.angle, lift: motion.lift }));
  }

  destroy() {
    this.view.destroy({ children: true });
    this.shadows.destroy({ children: true });
    this.flowers.forEach(({ texture }) => texture.destroy(false));
  }

  private toWorld(horizontal: number, vertical: number) {
    return { x: this.view.x + horizontal * this.view.scale.x, y: this.view.y + vertical * this.view.scale.y };
  }
}

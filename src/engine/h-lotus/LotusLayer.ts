import { Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";

import { LOTUS_ARTBOARD, LOTUS_FRAMES, LOTUS_LAYOUT } from "./lotusLayout";
import { createLilySheet } from "./waterLilies";
import { LotusFishCoupling, type LotusRect, type SwimmingFish } from "./lotusFishCoupling";
import { getLotusStemRadius, LotusSimulation, makeLotusBody, type Vector, type WaterSample } from "./lotusPhysics";

export class LotusLayer {
  readonly view = new Container();
  readonly leaves = new Container();
  readonly shadows = new Container();
  readonly markers = new Graphics();
  readonly stems = new Graphics();
  readonly simulation = new LotusSimulation(LOTUS_LAYOUT.map(leaf => makeLotusBody(leaf.id, { x: leaf.x, y: leaf.y }, leaf.radius)));
  private readonly textures: Texture[];
  private readonly lilyAtlas: Texture | null;
  private readonly sprites: Sprite[];
  private readonly shadowSprites: Sprite[];
  private rect: LotusRect = { x: 0, y: 0, w: 1448, h: 1086 };
  private readonly fishCoupling = new LotusFishCoupling();
  private surfaceFish = 0;

  constructor(atlas: Texture, readonly layeredBed = false) {
    this.view.eventMode = "none";
    this.view.label = "H-lotus: opaque leaves above fish";
    this.view.addChild(this.leaves, this.markers, this.stems);
    const sheet = layeredBed ? createLilySheet(LOTUS_FRAMES.length) : null;
    this.lilyAtlas = sheet?.atlas ?? null;
    this.textures = LOTUS_FRAMES.map(([x, y, width, height], i) => new Texture({
      source: (sheet?.atlas ?? atlas).source,
      frame: sheet?.frames[i] ?? new Rectangle(x, y, width, height),
    }));
    this.sprites = LOTUS_LAYOUT.map(leaf => {
      const sprite = new Sprite(this.textures[leaf.frame]);
      sprite.label = leaf.id;
      sprite.anchor.set(0.5);
      sprite.position.set(leaf.x, leaf.y);
      const diameter = this.lilyAtlas ? 2.2 + Math.sin(leaf.x + leaf.y) * 0.24 : 2.12;
      sprite.width = leaf.radius * diameter;
      sprite.height = leaf.radius * (this.lilyAtlas ? diameter * 0.89 : 1.98);
      sprite.rotation = leaf.angle;
      this.leaves.addChild(sprite);
      this.markers.circle(leaf.shadowX, leaf.shadowY, leaf.radius).stroke({ color: 0xb95628, width: 1.5, alpha: 0.9 });
      this.markers.moveTo(leaf.shadowX - 3, leaf.shadowY).lineTo(leaf.shadowX + 3, leaf.shadowY).stroke({ color: 0xffffff, width: 1.5 });
      return sprite;
    });
    this.markers.visible = false;
    this.shadowSprites = this.sprites.map((sprite, index) => {
      const leaf = LOTUS_LAYOUT[index];
      const shadow = new Sprite(sprite.texture);
      shadow.anchor.set(0.5);
      shadow.position.set(leaf.shadowX, leaf.shadowY);
      shadow.width = sprite.width;
      shadow.height = sprite.height;
      shadow.rotation = leaf.angle;
      shadow.tint = 0x153b34;
      shadow.alpha = 0.32;
      this.shadows.addChild(shadow);
      this.stems.circle(leaf.x, leaf.y, getLotusStemRadius(leaf)).fill({ color: 0xd85e25, alpha: 0.95 });
      return shadow;
    });
    this.shadows.visible = layeredBed;
    this.shadows.eventMode = "none";
    this.stems.visible = false;
  }

  resize(rect: LotusRect) {
    if (rect.x !== this.rect.x || rect.y !== this.rect.y || rect.w !== this.rect.w || rect.h !== this.rect.h) this.fishCoupling.reset();
    this.rect = rect;
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w / LOTUS_ARTBOARD.width, rect.h / LOTUS_ARTBOARD.height);
    this.shadows.position.copyFrom(this.view.position);
    this.shadows.scale.copyFrom(this.view.scale);
  }

  toWorld(point: Vector) {
    return { x: this.rect.x + point.x * this.view.scale.x, y: this.rect.y + point.y * this.view.scale.y };
  }

  resetFishContact(fish: SwimmingFish) {
    this.fishCoupling.reset(fish);
  }

  update(deltaSeconds: number, elapsed: number, fishes: SwimmingFish[], sample: (point: Vector) => WaterSample) {
    const scaleX = this.view.scale.x || 1;
    const scaleY = this.view.scale.y || 1;
    const bodies = fishes.map(fish => this.fishCoupling.sample(fish, this.rect, deltaSeconds));
    this.surfaceFish = bodies.filter(fish => fish.surface > 0.05).length;
    this.simulation.update(deltaSeconds, bodies, point => {
      const water = sample(this.toWorld(point));
      return { x: water.x + Math.sin(elapsed * 0.42 + point.y * 0.01) * 0.018, y: water.y + Math.cos(elapsed * 0.33 + point.x * 0.01) * 0.012, height: water.height };
    });
    fishes.forEach((fish, index) => {
      fish.velocity.x = bodies[index].velocity.x * scaleX;
      fish.velocity.y = bodies[index].velocity.y * scaleY;
    });
    this.sprites.forEach((sprite, index) => {
      const body = this.simulation.bodies[index];
      sprite.position.set(body.anchor.x + body.offset.x, body.anchor.y + body.offset.y);
      sprite.rotation = LOTUS_LAYOUT[index].angle + body.angle;
      const shadow = this.shadowSprites[index];
      shadow.position.set(LOTUS_LAYOUT[index].shadowX + body.offset.x, LOTUS_LAYOUT[index].shadowY + body.offset.y);
      shadow.rotation = sprite.rotation;
    });
  }

  inspectShadows(enabled: boolean) {
    this.leaves.visible = !enabled;
    this.markers.visible = enabled;
  }

  inspectStems(enabled: boolean) {
    this.stems.visible = enabled;
  }

  snapshot() {
    return {
      leaves: this.sprites.length,
      shadows: LOTUS_LAYOUT.length,
      surfaceFish: this.surfaceFish,
      contactSteps: this.simulation.contactSteps,
      lastContactId: this.simulation.lastContactId,
      collisionModel: "center-stem",
      layeredBed: this.layeredBed,
      maxOffsetDiameterPercent: Math.max(...this.simulation.bodies.map(body => Math.hypot(body.offset.x, body.offset.y) / (2 * body.radius) * 100)),
      maxRotationDegrees: Math.max(...this.simulation.bodies.map(body => Math.abs(body.angle) * 180 / Math.PI)),
      pairedIds: this.simulation.bodies.map(body => body.id),
    };
  }

  destroy() {
    this.view.destroy({ children: true });
    this.shadows.destroy({ children: true });
    this.textures.forEach(texture => texture.destroy(false));
    this.lilyAtlas?.destroy(true);
  }
}

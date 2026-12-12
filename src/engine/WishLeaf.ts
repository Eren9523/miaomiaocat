import { Circle, Container, Graphics, Sprite, type Texture } from "pixi.js";

import type { PondWish } from "@/src/stores/useWishStore";

import type { Point, PondBounds } from "./fishBehavior";
import { clampToEllipse, lerp, normalize } from "./fishBehavior";
import type { FlowField } from "./FlowField";
import { getWishLeafOutletPull, shouldWishLeafExit } from "./wishLeafFlow";

export class WishLeaf {
  readonly view = new Container();
  readonly wish: PondWish;
  readonly position: Point;

  private readonly sprite: Sprite;
  private readonly sparkle: Graphics | null = null;
  private readonly seed: number;
  private readonly baseAlpha: number;
  private readonly onWaterEntry?: (point: Point, direction: Point, strength: number) => void;
  private sparkleAge = 0;
  private settled = false;
  private paused = false;
  private hovered = false;
  private exitTimer = 0;
  private archivedVisual = false;

  constructor(
    wish: PondWish,
    bounds: PondBounds,
    index: number,
    textures: { drifting: Texture; fulfilled: Texture },
    onClick: (wish: PondWish, leaf: WishLeaf) => void,
    flowField: FlowField,
    onWaterEntry?: (point: Point, direction: Point, strength: number) => void
  ) {
    this.wish = wish;
    this.seed = WishLeaf.seedFromId(wish.id);
    this.onWaterEntry = onWaterEntry;
    this.sprite = new Sprite(wish.status === "fulfilled" ? textures.fulfilled : textures.drifting);
    this.baseAlpha = wish.status === "fulfilled" ? 0.88 : 0.76;
    this.sprite.anchor.set(0.5);
    this.sprite.scale.set(wish.status === "fulfilled" ? 0.16 : 0.14);
    this.sprite.alpha = this.baseAlpha;
    if (wish.status === "fulfilled") {
      this.sparkle = this.createSparkle();
    }
    if (index === 0) {
      const lane = Math.sin(this.seed * 1.7 + index) * 0.72;
      const sample = flowField.samplePath("inlet", bounds, 0, lane, this.seed);
      this.position = { x: sample.x, y: sample.y };
    } else {
      const lane = Math.sin(this.seed + index * 0.8) * 0.68;
      const progress = (index * 0.137 + this.seed * 0.04) % 1;
      const kind = index % 5 === 0 ? "outlet" : "main";
      const sample = flowField.samplePath(kind, bounds, progress, lane, this.seed);
      this.position = { x: sample.x, y: sample.y };
      this.settled = true;
    }
    this.view.addChild(this.sprite);
    if (this.sparkle) {
      this.view.addChild(this.sparkle);
    }
    this.view.position.set(this.position.x, this.position.y);
    this.view.rotation = Math.sin(this.seed) * 0.65;
    this.view.eventMode = "static";
    this.view.cursor = "pointer";
    // The painted leaf is small and drifting. The invisible target remains
    // about 45px wide through its breathing scale, without enlarging the art.
    this.view.hitArea = new Circle(0, 0, Math.max(26, this.sprite.width * 0.55));
    this.view.on("pointerover", (event) => {
      if (event.pointerType === "mouse") this.hovered = true;
    });
    this.view.on("pointerout", () => { this.hovered = false; });
    this.view.on("pointertap", (event) => {
      event.stopPropagation();
      onClick(this.wish, this);
    });
  }

  update(
    deltaSeconds: number,
    elapsed: number,
    bounds: PondBounds,
    flowField: FlowField,
    neighbors: WishLeaf[]
  ) {
    if (this.archivedVisual) {
      return;
    }

    if (this.paused || this.hovered) {
      this.updatePaused(elapsed);
      this.updateSparkle(deltaSeconds, elapsed);
      return;
    }

    const previousX = this.position.x;
    const previousY = this.position.y;
    const flow = flowField.getVelocity(this.position, bounds, elapsed + this.seed);
    const outletPull = getWishLeafOutletPull(this.position, bounds, flowField.outlet);
    const noise = {
      x: Math.sin(elapsed * 0.68 + this.seed * 1.7) * 7 + Math.sin(elapsed * 1.31 + this.seed) * 2.2,
      y: Math.cos(elapsed * 0.56 + this.seed) * 4.5,
    };
    this.position.x +=
      (flow.x * (this.settled ? 0.66 : 0.96) +
        outletPull.x * (this.settled ? 0.94 : 0.46) +
        noise.x) *
      deltaSeconds;
    this.position.y +=
      (flow.y * (this.settled ? 0.62 : 0.86) +
        outletPull.y * (this.settled ? 0.94 : 0.46) +
        noise.y) *
      deltaSeconds;

    if (!this.settled && this.position.y > bounds.cy - bounds.ry * 0.72) {
      this.settled = true;
      const delta = { x: this.position.x - previousX, y: this.position.y - previousY };
      const direction = normalize(delta);
      const entrySpeed = Math.hypot(delta.x, delta.y) / Math.max(0.001, deltaSeconds);
      this.onWaterEntry?.(
        { x: this.position.x, y: this.position.y },
        direction,
        Math.max(0.24, Math.min(1, entrySpeed / 82))
      );
    }

    if (
      this.exitTimer > 0 ||
      flowField.isInOutletCapture(this.position, bounds) ||
      shouldWishLeafExit(this.position, bounds, flowField.outlet) ||
      this.position.y > bounds.cy + bounds.ry * 1.04
    ) {
      this.updateOutletExit(deltaSeconds, bounds, flowField);
      this.view.position.set(this.position.x, this.position.y);
      this.view.rotation += Math.sin(elapsed * 2.4 + this.seed) * 0.018;
      this.updateSparkle(deltaSeconds, elapsed);
      return;
    }

    // Gentle mutual spread so leaves don't pile into a single stack.
    let spreadX = 0;
    let spreadY = 0;
    const spreadRadius = 44;
    for (const other of neighbors) {
      if (other === this) continue;
      const ox = this.position.x - other.position.x;
      const oy = this.position.y - other.position.y;
      const distanceSquared = ox * ox + oy * oy;
      if (distanceSquared > 0 && distanceSquared < spreadRadius * spreadRadius) {
        const d = Math.sqrt(distanceSquared);
        const push = 1 - d / spreadRadius;
        spreadX += (ox / d) * push;
        spreadY += (oy / d) * push;
      }
    }
    this.position.x += spreadX * deltaSeconds * 34;
    this.position.y += spreadY * deltaSeconds * 34;

    const clamped = clampToEllipse(this.position, bounds, 10);
    this.position.x = lerp(this.position.x, clamped.x, 0.24);
    this.position.y = lerp(this.position.y, clamped.y, 0.24);

    this.view.position.set(this.position.x, this.position.y);
    this.view.rotation += (Math.sin(elapsed * 1.8 + this.seed) * 0.014 + flow.x * 0.0002);
    this.view.scale.set(0.9 + Math.sin(elapsed * 1.5 + this.seed) * 0.04);
    this.updateSparkle(deltaSeconds, elapsed);
  }

  reflowBounds(previous: PondBounds, next: PondBounds) {
    if (this.archivedVisual) {
      return;
    }

    const nx = (this.position.x - previous.cx) / Math.max(1, previous.rx);
    const ny = (this.position.y - previous.cy) / Math.max(1, previous.ry);

    this.position.x = next.cx + nx * next.rx;
    this.position.y = next.cy + ny * next.ry;
    this.view.position.set(this.position.x, this.position.y);
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  get isArchivedVisual() {
    return this.archivedVisual;
  }

  private static seedFromId(id: string) {
    return Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 17) * 0.037;
  }

  private updateOutletExit(deltaSeconds: number, bounds: PondBounds, flowField: FlowField) {
    this.exitTimer += deltaSeconds;
    const exitProgress = Math.min(1, this.exitTimer / 0.82);
    const outflow = normalize({
      x: flowField.outlet.x - bounds.cx,
      y: flowField.outlet.y - bounds.cy,
    });
    const exitDistance = Math.min(bounds.rx, bounds.ry) * 0.24;
    const target = {
      x: flowField.outlet.x + outflow.x * exitDistance,
      y: flowField.outlet.y + outflow.y * exitDistance,
    };

    this.position.x = lerp(this.position.x, target.x, 0.08 + exitProgress * 0.08);
    this.position.y = lerp(this.position.y, target.y, 0.08 + exitProgress * 0.08);
    this.position.x += outflow.x * (28 + exitProgress * 62) * deltaSeconds;
    this.position.y += outflow.y * (28 + exitProgress * 62) * deltaSeconds;
    this.sprite.alpha = this.baseAlpha * (1 - exitProgress);
    this.view.scale.set(0.9 - exitProgress * 0.24);
    this.view.eventMode = exitProgress > 0.32 ? "none" : "static";

    if (exitProgress >= 1) {
      this.archivedVisual = true;
      this.view.visible = false;
      this.view.eventMode = "none";
    }
  }

  private updatePaused(elapsed: number) {
    this.view.position.set(this.position.x, this.position.y + Math.sin(elapsed * 1.1 + this.seed) * 1.2);
    this.view.rotation += Math.sin(elapsed * 1.2 + this.seed) * 0.002;
    this.view.scale.set(0.92 + Math.sin(elapsed * 1.4 + this.seed) * 0.018);
  }

  private createSparkle() {
    const sparkle = new Graphics()
      .circle(-14, -6, 2.1)
      .fill({ color: 0xffd36a, alpha: 0.62 })
      .circle(10, -10, 1.5)
      .fill({ color: 0xffefb0, alpha: 0.7 })
      .circle(16, 8, 1.8)
      .fill({ color: 0xf9bf47, alpha: 0.54 })
      .circle(-6, 12, 1.2)
      .fill({ color: 0xfff0b9, alpha: 0.6 });
    sparkle.eventMode = "none";
    sparkle.alpha = 0;
    return sparkle;
  }

  private updateSparkle(deltaSeconds: number, elapsed: number) {
    if (!this.sparkle) {
      return;
    }

    this.sparkleAge += deltaSeconds;
    const fade = Math.max(0, 1 - this.sparkleAge / 1.8);
    this.sparkle.alpha = fade * (0.62 + Math.sin(elapsed * 7 + this.seed) * 0.12);
    this.sparkle.rotation += deltaSeconds * 0.65;
    this.sparkle.scale.set(0.78 + Math.sin(elapsed * 5.2 + this.seed) * 0.08);
  }
}

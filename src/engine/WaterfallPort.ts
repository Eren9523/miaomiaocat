import { Container, Graphics, Texture } from "pixi.js";

import type { Point } from "./fishBehavior";
import { PortWaterMaterial, type PortRect } from "./PortWaterMaterial";

export type WaterfallDirection = "in" | "out";

type Foam = { view: Graphics; phase: number; lane: number; speed: number };

/**
 * Inlet and outlet share placement, not behavior. The inlet has a short drop
 * and landing wake; the outlet gathers a shallow current and has no spray.
 * Geometry is built once. Only uniforms and transforms change during a frame.
 */
export class WaterfallPort {
  readonly waterLayer = new Container();
  readonly spillLayer = new Container();

  private material: PortWaterMaterial | null = null;
  private readonly foam: Foam[] = [];
  private readonly wakes: Graphics[] = [];
  private mouth: Point = { x: 0, y: 0 };
  private dir: Point = { x: 0, y: 1 };
  private width = 1;
  private rippleTimer = 0.4;

  constructor(private readonly direction: WaterfallDirection, isMobile: boolean) {
    this.waterLayer.eventMode = "none";
    this.spillLayer.eventMode = "none";

    if (direction === "in") {
      for (let i = 0; i < 3; i += 1) {
        const wake = new Graphics();
        // Broken downstream arcs; no concentric target or filled white disc.
        for (const [start, end] of [[0.12, 0.43], [0.51, 0.88]]) {
          for (let step = 0; step <= 14; step += 1) {
            const angle = Math.PI * (start + (end - start) * step / 14);
            const x = Math.cos(angle), y = Math.sin(angle) * 0.46;
            if (step === 0) wake.moveTo(x, y);
            else wake.lineTo(x, y);
          }
          wake.stroke({ color: 0xe6f1e9, width: 0.012, alpha: 0.55 });
        }
        wake.eventMode = "none";
        this.wakes.push(wake);
        this.spillLayer.addChild(wake);
      }
    }

    const count = direction === "in" ? (isMobile ? 4 : 6) : 3;
    for (let i = 0; i < count; i += 1) {
      const view = new Graphics()
        .ellipse(0, 0, 0.012, 0.025)
        .fill({ color: 0xe8f2eb, alpha: 0.7 });
      view.eventMode = "none";
      this.foam.push({ view, phase: i / count, lane: Math.sin(i * 2.4) * 0.32, speed: 0.3 + (i % 3) * 0.055 });
      this.spillLayer.addChild(view);
    }
  }

  setAppearance(base: Texture, waterMask: Texture, definition = 1) {
    this.material?.destroy();
    this.material = new PortWaterMaterial(base, waterMask, this.direction === "out", definition);
    this.waterLayer.addChild(this.material.view);
  }

  setGeometry(mouth: Point, direction: Point, width: number, rect: PortRect) {
    const length = Math.max(0.0001, Math.hypot(direction.x, direction.y));
    this.mouth = { ...mouth };
    this.dir = { x: direction.x / length, y: direction.y / length };
    this.width = width;
    for (const layer of [this.waterLayer, this.spillLayer]) {
      layer.position.set(mouth.x, mouth.y);
      layer.rotation = -Math.atan2(this.dir.x, this.dir.y);
      layer.scale.set(width);
    }
    this.material?.setPlacement(mouth, this.dir, width, rect);
  }

  update(deltaSeconds: number, elapsed: number, injectRipple: (point: Point, strength: number) => void) {
    this.material?.update(elapsed);
    for (let i = 0; i < this.wakes.length; i += 1) {
      const phase = (elapsed * 0.48 + i / this.wakes.length) % 1;
      const wake = this.wakes[i];
      wake.position.set(0, 0.91 + phase * 0.28);
      wake.scale.set(0.32 + phase * 0.64);
      wake.alpha = Math.sin(phase * Math.PI) * (1 - phase) * 0.62;
    }
    for (const particle of this.foam) {
      const t = (elapsed * particle.speed + particle.phase) % 1;
      const isInlet = this.direction === "in";
      // Surface foam slows after landing. At the outlet it accelerates as the
      // same volume is gathered into a progressively narrower channel.
      const progress = isInlet ? 1 - Math.pow(1 - t, 1.6) : t * t;
      const y = isInlet ? 0.92 + progress * 0.68 : -0.7 + progress * 2.2;
      const spread = isInlet ? 0.7 + progress * 0.45 : 1.3 - progress * 0.8;
      particle.view.position.set(particle.lane * spread + Math.sin(t * 4 + particle.phase * 6) * 0.018, y);
      particle.view.alpha = Math.sin(t * Math.PI) * (isInlet ? 0.38 : 0.22);
      particle.view.scale.set(isInlet ? 0.7 : 0.55, isInlet ? 0.65 : 1.25);
    }

    // A landing injects small waves. An outlet removes water; it must not
    // behave as another pulsing impact source.
    if (this.direction === "in") {
      this.rippleTimer -= deltaSeconds;
      if (this.rippleTimer <= 0) {
        this.rippleTimer += 0.48;
        const landing = this.width * 0.94;
        injectRipple({ x: this.mouth.x + this.dir.x * landing, y: this.mouth.y + this.dir.y * landing }, 0.34);
      }
    }
  }

  destroy() {
    this.material?.destroy();
    this.material = null;
    this.waterLayer.destroy({ children: true });
    this.spillLayer.destroy({ children: true });
  }
}

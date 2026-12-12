import { Container, Graphics, Sprite, type Texture } from "pixi.js";

import type { PondBounds } from "./fishBehavior";

type FloatingPlant = {
  view: Container;
  x: number;
  y: number;
  size: number;
  flower: boolean;
  phase: number;
  rotation: number;
  baseX: number;
  baseY: number;
};

export type PondPlantTextures = {
  pads: Texture[];
  flowers: Texture[];
};

const PLANTS = [
  { x: -0.58, y: -0.08, size: 0.82, flower: false },
  { x: -0.5, y: 0.08, size: 0.48, flower: false },
  { x: -0.38, y: 0.47, size: 0.7, flower: true },
  { x: -0.2, y: 0.56, size: 0.44, flower: false },
  { x: 0.5, y: -0.32, size: 0.78, flower: true },
  { x: 0.62, y: -0.18, size: 0.42, flower: false },
  { x: 0.4, y: 0.48, size: 0.58, flower: false },
  { x: 0.2, y: 0.58, size: 0.38, flower: false },
];

export class PondPlantMotion {
  readonly view = new Container();

  private readonly plants: FloatingPlant[] = [];

  constructor() {
    this.view.eventMode = "none";
    this.view.alpha = 0.78;

    PLANTS.forEach((plant, index) => {
      const view = new Container();
      view.eventMode = "none";
      view.alpha = plant.flower ? 0.5 : 0.36;

      this.drawPad(view, plant.size);
      if (plant.flower) {
        this.drawFlower(view, plant.size);
      }

      this.view.addChild(view);
      this.plants.push({
        view,
        x: plant.x,
        y: plant.y,
        size: plant.size,
        flower: plant.flower,
        phase: index * 1.7 + Math.random() * 0.8,
        rotation: (index % 2 === 0 ? -1 : 1) * 0.18,
        baseX: 0,
        baseY: 0,
      });
    });
  }

  setTextures(textures: PondPlantTextures) {
    this.plants.forEach((plant, index) => {
      const oldChildren = plant.view.removeChildren();
      oldChildren.forEach((child) => child.destroy({ children: true }));

      const padTexture = textures.pads[index % textures.pads.length];
      const pad = new Sprite(padTexture);
      pad.anchor.set(0.5);
      pad.eventMode = "none";
      pad.alpha = plant.flower ? 0.62 : 0.5;
      const padTargetWidth = (plant.flower ? 88 : 78) * plant.size;
      pad.scale.set(padTargetWidth / Math.max(1, padTexture.width));
      plant.view.addChild(pad);

      if (plant.flower && textures.flowers.length > 0) {
        const flowerTexture = textures.flowers[index % textures.flowers.length];
        const flower = new Sprite(flowerTexture);
        flower.anchor.set(0.5);
        flower.eventMode = "none";
        flower.alpha = 0.78;
        flower.position.set(7 * plant.size, -7 * plant.size);
        flower.rotation = -plant.rotation * 0.45;
        flower.scale.set((54 * plant.size) / Math.max(1, flowerTexture.width));
        plant.view.addChild(flower);
      }
    });

    this.view.alpha = 0.86;
  }

  resize(bounds: PondBounds) {
    for (const plant of this.plants) {
      plant.baseX = bounds.cx + bounds.rx * plant.x;
      plant.baseY = bounds.cy + bounds.ry * plant.y;
    }
  }

  update(deltaSeconds: number, elapsed: number) {
    for (const plant of this.plants) {
      const wind = Math.sin(elapsed * 0.46 + plant.phase);
      const drift = Math.cos(elapsed * 0.33 + plant.phase * 0.7);
      const sway = Math.sin(elapsed * 0.68 + plant.phase * 1.3);

      plant.view.position.set(plant.baseX + wind * 2.8 * plant.size, plant.baseY + drift * 1.8 * plant.size);
      plant.view.rotation = plant.rotation + sway * 0.045;
      plant.view.scale.set(1 + Math.sin(elapsed * 0.55 + plant.phase) * 0.018);
      plant.view.alpha += (0.42 + wind * 0.035 - plant.view.alpha) * Math.min(1, deltaSeconds * 1.8);
    }
  }

  destroy() {
    this.view.destroy({ children: true });
  }

  private drawPad(parent: Container, size: number) {
    const pad = new Graphics()
      .ellipse(0, 0, 26 * size, 18 * size)
      .fill({ color: 0x789160, alpha: 0.46 })
      .moveTo(0, 0)
      .lineTo(19 * size, -4 * size)
      .stroke({ color: 0x506a48, alpha: 0.2, width: 1.2 * size })
      .ellipse(-6 * size, 4 * size, 8 * size, 5 * size)
      .fill({ color: 0x9aaa72, alpha: 0.18 });

    parent.addChild(pad);
  }

  private drawFlower(parent: Container, size: number) {
    const flower = new Container();
    flower.position.set(6 * size, -8 * size);

    for (let index = 0; index < 6; index += 1) {
      const petal = new Graphics()
        .ellipse(0, -7 * size, 3.5 * size, 8 * size)
        .fill({ color: 0xf1a6a0, alpha: 0.58 });
      petal.rotation = (index / 6) * Math.PI * 2;
      flower.addChild(petal);
    }

    flower.addChild(
      new Graphics().circle(0, 0, 3 * size).fill({ color: 0xd8a44b, alpha: 0.68 })
    );
    parent.addChild(flower);
  }
}

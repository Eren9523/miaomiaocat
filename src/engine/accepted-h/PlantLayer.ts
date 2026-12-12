import { Container, type Texture } from "pixi.js";

import type { PondBounds } from "./fishBehavior";
import { PlantSprite, type PlantKind } from "./PlantSprite";

export type PlantLayerTextures = {
  leaves: Texture[];
  flowers: Texture[];
  buds?: Texture[];
};

type PlantPlacement = {
  kind: PlantKind;
  x: number;
  y: number;
  size: number;
  rotation: number;
  alpha: number;
  flowerOffset?: { x: number; y: number };
};

const PLANTS: PlantPlacement[] = [
  { kind: "leaf", x: -0.58, y: -0.08, size: 0.82, rotation: -0.1, alpha: 0.5 },
  { kind: "leaf", x: -0.5, y: 0.08, size: 0.48, rotation: 0.08, alpha: 0.42 },
  { kind: "leaf", x: -0.38, y: 0.47, size: 0.7, rotation: 0.13, alpha: 0.5 },
  { kind: "flower", x: -0.38, y: 0.47, size: 0.46, rotation: -0.04, alpha: 0.74, flowerOffset: { x: 8, y: -9 } },
  { kind: "leaf", x: -0.2, y: 0.56, size: 0.44, rotation: -0.16, alpha: 0.4 },
  { kind: "leaf", x: 0.5, y: -0.32, size: 0.78, rotation: 0.12, alpha: 0.52 },
  { kind: "flower", x: 0.5, y: -0.32, size: 0.52, rotation: -0.08, alpha: 0.78, flowerOffset: { x: 8, y: -8 } },
  { kind: "leaf", x: 0.62, y: -0.18, size: 0.42, rotation: -0.06, alpha: 0.4 },
  { kind: "leaf", x: 0.4, y: 0.48, size: 0.58, rotation: 0.16, alpha: 0.44 },
  { kind: "leaf", x: 0.2, y: 0.58, size: 0.38, rotation: -0.08, alpha: 0.36 },
];

type AnimatedPlant = {
  sprite: PlantSprite;
  placement: PlantPlacement;
};

export class PlantLayer {
  readonly view = new Container();

  private readonly plants: AnimatedPlant[] = [];

  constructor() {
    this.view.eventMode = "none";
    this.view.alpha = 0.88;
  }

  setTextures(textures: PlantLayerTextures) {
    this.clear();

    PLANTS.forEach((placement, index) => {
      const texture = this.pickTexture(placement.kind, textures, index);
      if (!texture) {
        return;
      }

      const sprite = new PlantSprite({
        texture,
        kind: placement.kind,
        size: placement.size,
        phase: index * 1.53 + Math.random() * 0.35,
        baseRotation: placement.rotation,
        alpha: placement.alpha,
      });

      if (placement.kind === "flower" && placement.flowerOffset) {
        sprite.setOffset(placement.flowerOffset.x * placement.size, placement.flowerOffset.y * placement.size);
      }

      this.plants.push({ sprite, placement });
      this.view.addChild(sprite.view);
    });
  }

  resize(bounds: PondBounds) {
    const unit = Math.min(bounds.rx, bounds.ry);

    for (const plant of this.plants) {
      const x = bounds.cx + bounds.rx * plant.placement.x;
      const y = bounds.cy + bounds.ry * plant.placement.y;
      const targetWidth = unit * plant.placement.size * (plant.placement.kind === "leaf" ? 0.34 : 0.2);
      plant.sprite.setBase(x, y, targetWidth);
    }
  }

  update(_deltaSeconds: number, elapsed: number) {
    for (const plant of this.plants) {
      plant.sprite.update(elapsed);
    }
  }

  destroy() {
    this.clear();
    this.view.destroy({ children: true });
  }

  private clear() {
    for (const plant of this.plants) {
      plant.sprite.destroy();
    }
    this.plants.length = 0;
    this.view.removeChildren();
  }

  private pickTexture(kind: PlantKind, textures: PlantLayerTextures, index: number) {
    if (kind === "flower" && textures.flowers.length > 0) {
      return textures.flowers[index % textures.flowers.length];
    }
    if (kind === "bud" && textures.buds && textures.buds.length > 0) {
      return textures.buds[index % textures.buds.length];
    }
    if (textures.leaves.length > 0) {
      return textures.leaves[index % textures.leaves.length];
    }
    return undefined;
  }
}

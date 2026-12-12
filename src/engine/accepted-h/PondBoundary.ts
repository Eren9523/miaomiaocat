import { Texture } from "pixi.js";

import type { Point, PondBounds } from "./fishBehavior";
import { distance, normalize } from "./fishBehavior";

type Rect = { x: number; y: number; w: number; h: number };
type GridCell = { x: number; y: number };

const DEFAULT_COLS = 220;
const GREEN_THRESHOLD = 130;

function isActivityPixel(r: number, g: number, b: number, a: number) {
  return a > 12 && g > GREEN_THRESHOLD && g > r * 1.45 && g > b * 1.45;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Pond activity mask failed to load: ${src}`));
    image.src = src;
  });
}

export class PondBoundary {
  readonly maskTexture: Texture;

  private rect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private readonly inside: Uint8Array;
  private readonly insideCells: GridCell[] = [];
  private readonly insideEdgeCells: GridCell[] = [];
  private readonly outsideEdgeCells: GridCell[] = [];
  private readonly ownsMaskTexture: boolean;
  private readonly bbox: { minX: number; minY: number; maxX: number; maxY: number };

  private constructor(
    readonly source: string,
    readonly cols: number,
    readonly rows: number,
    inside: Uint8Array,
    maskTexture: Texture,
    bbox: { minX: number; minY: number; maxX: number; maxY: number }
  ) {
    this.inside = inside;
    this.maskTexture = maskTexture;
    this.ownsMaskTexture = maskTexture !== Texture.WHITE;
    this.bbox = bbox;
    this.collectCells();
  }

  static async fromUrl(src: string, cols = DEFAULT_COLS) {
    const image = await loadImage(src);
    const rows = Math.max(48, Math.round((cols * image.naturalHeight) / image.naturalWidth));
    const sample = document.createElement("canvas");
    sample.width = cols;
    sample.height = rows;
    const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
    if (!sampleCtx) {
      throw new Error("Pond activity mask could not create a sampling canvas.");
    }

    sampleCtx.drawImage(image, 0, 0, cols, rows);
    const pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
    const inside = new Uint8Array(cols * rows);
    let minX = cols - 1;
    let minY = rows - 1;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const offset = (y * cols + x) * 4;
        if (isActivityPixel(pixels[offset], pixels[offset + 1], pixels[offset + 2], pixels[offset + 3])) {
          inside[y * cols + x] = 1;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    const maskTexture = PondBoundary.createAlphaTexture(image);
    const bbox = minX <= maxX
      ? { minX, minY, maxX, maxY }
      : { minX: 0, minY: 0, maxX: cols - 1, maxY: rows - 1 };

    return new PondBoundary(src, cols, rows, inside, maskTexture, bbox);
  }

  setRect(rect: Rect) {
    this.rect = rect;
  }

  contains(point: Point, padding = 0) {
    const cell = this.worldToCell(point);
    if (!this.isInsideCell(cell.x, cell.y)) {
      return false;
    }

    if (padding <= 0) {
      return true;
    }

    return this.distanceToOutsideEdge(point) >= padding;
  }

  clamp(point: Point, padding = 0): Point {
    if (this.contains(point, padding)) {
      return point;
    }

    if (this.contains(point, 0)) {
      const edge = this.nearestOutsideEdge(point);
      if (!edge) {
        return point;
      }

      const away = this.getSmoothedInwardDirection(point, edge, 0.36);
      const gap = Math.max(0, padding - distance(point, edge) + 2);
      return {
        x: point.x + away.x * gap,
        y: point.y + away.y * gap,
      };
    }

    const nearest = this.nearestCellPoint(point, this.insideEdgeCells.length ? this.insideEdgeCells : this.insideCells);
    if (!nearest) {
      return { x: this.rect.x + this.rect.w / 2, y: this.rect.y + this.rect.h / 2 };
    }

    const center = this.getCenterPoint();
    const inward = normalize({ x: center.x - nearest.x, y: center.y - nearest.y });
    return {
      x: nearest.x + inward.x * Math.max(2, padding),
      y: nearest.y + inward.y * Math.max(2, padding),
    };
  }

  randomPoint(padding = 0): Point {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const cell = this.insideCells[Math.floor(Math.random() * this.insideCells.length)];
      const point = this.cellToWorld({
        x: cell.x + Math.random() - 0.5,
        y: cell.y + Math.random() - 0.5,
      });
      if (this.contains(point, padding)) {
        return point;
      }
    }

    return this.clamp(this.getCenterPoint(), padding);
  }

  edgeForce(point: Point, padding = 0, margin = 42): Point {
    if (!this.contains(point, padding)) {
      const clamped = this.clamp(point, padding);
      const d = Math.max(1, distance(point, clamped));
      const strength = Math.min(2.6, 1 + d / Math.max(12, margin));
      const direction = this.getTowardInteriorDirection(point, clamped, 0.36);
      return { x: direction.x * strength, y: direction.y * strength };
    }

    const nearest = this.nearestOutsideEdge(point);
    if (!nearest) {
      return { x: 0, y: 0 };
    }

    const d = distance(point, nearest);
    const activeMargin = margin + padding;
    if (d >= activeMargin) {
      return { x: 0, y: 0 };
    }

    const edgeMix = Math.pow(1 - d / activeMargin, 1.4) * 0.52;
    const direction = this.getSmoothedInwardDirection(point, nearest, edgeMix);
    const strength = Math.pow(1 - d / activeMargin, 1.65) * 1.85;
    return {
      x: direction.x * strength,
      y: direction.y * strength,
    };
  }

  getBounds(): PondBounds {
    const min = this.cellToWorld({ x: this.bbox.minX, y: this.bbox.minY });
    const max = this.cellToWorld({ x: this.bbox.maxX, y: this.bbox.maxY });
    return {
      cx: (min.x + max.x) / 2,
      cy: (min.y + max.y) / 2,
      rx: Math.max(24, (max.x - min.x) / 2),
      ry: Math.max(24, (max.y - min.y) / 2),
    };
  }

  destroy() {
    if (this.ownsMaskTexture) {
      this.maskTexture.destroy(true);
    }
  }

  private static createAlphaTexture(image: HTMLImageElement) {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return Texture.WHITE;
    }

    ctx.drawImage(image, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    for (let offset = 0; offset < data.length; offset += 4) {
      const alpha = isActivityPixel(data[offset], data[offset + 1], data[offset + 2], data[offset + 3]) ? 255 : 0;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = alpha;
    }
    ctx.putImageData(imageData, 0, 0);

    return Texture.from(canvas);
  }

  private collectCells() {
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.cols; x += 1) {
        if (this.isInsideCell(x, y)) {
          this.insideCells.push({ x, y });
          if (this.hasOutsideNeighbor(x, y)) {
            this.insideEdgeCells.push({ x, y });
          }
        } else if (this.hasInsideNeighbor(x, y)) {
          this.outsideEdgeCells.push({ x, y });
        }
      }
    }
  }

  private hasInsideNeighbor(x: number, y: number) {
    for (let yy = y - 1; yy <= y + 1; yy += 1) {
      for (let xx = x - 1; xx <= x + 1; xx += 1) {
        if (this.isInsideCell(xx, yy)) {
          return true;
        }
      }
    }
    return false;
  }

  private hasOutsideNeighbor(x: number, y: number) {
    for (let yy = y - 1; yy <= y + 1; yy += 1) {
      for (let xx = x - 1; xx <= x + 1; xx += 1) {
        if (!this.isInsideCell(xx, yy)) {
          return true;
        }
      }
    }
    return false;
  }

  private isInsideCell(x: number, y: number) {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) {
      return false;
    }
    return this.inside[y * this.cols + x] === 1;
  }

  private worldToCell(point: Point) {
    const x = Math.floor(((point.x - this.rect.x) / this.rect.w) * this.cols);
    const y = Math.floor(((point.y - this.rect.y) / this.rect.h) * this.rows);
    return { x, y };
  }

  private cellToWorld(cell: Point): Point {
    return {
      x: this.rect.x + ((cell.x + 0.5) / this.cols) * this.rect.w,
      y: this.rect.y + ((cell.y + 0.5) / this.rows) * this.rect.h,
    };
  }

  private nearestOutsideEdge(point: Point) {
    return this.nearestCellPoint(point, this.outsideEdgeCells);
  }

  private getSmoothedInwardDirection(point: Point, edgePoint: Point, centerMix: number) {
    const fromEdge = normalize({ x: point.x - edgePoint.x, y: point.y - edgePoint.y });
    const center = this.getCenterPoint();
    const toCenter = normalize({ x: center.x - point.x, y: center.y - point.y });
    const mix = Math.max(0, Math.min(0.68, centerMix));

    return normalize({
      x: fromEdge.x * (1 - mix) + toCenter.x * mix,
      y: fromEdge.y * (1 - mix) + toCenter.y * mix,
    });
  }

  private getTowardInteriorDirection(point: Point, interiorPoint: Point, centerMix: number) {
    const towardInterior = normalize({ x: interiorPoint.x - point.x, y: interiorPoint.y - point.y });
    const center = this.getCenterPoint();
    const toCenter = normalize({ x: center.x - point.x, y: center.y - point.y });
    const mix = Math.max(0, Math.min(0.68, centerMix));

    return normalize({
      x: towardInterior.x * (1 - mix) + toCenter.x * mix,
      y: towardInterior.y * (1 - mix) + toCenter.y * mix,
    });
  }

  private distanceToOutsideEdge(point: Point) {
    const nearest = this.nearestOutsideEdge(point);
    return nearest ? distance(point, nearest) : Number.POSITIVE_INFINITY;
  }

  private nearestCellPoint(point: Point, cells: GridCell[]) {
    let best: Point | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const cell of cells) {
      const world = this.cellToWorld(cell);
      const d = distance(point, world);
      if (d < bestDistance) {
        bestDistance = d;
        best = world;
      }
    }
    return best;
  }

  private getCenterPoint(): Point {
    const bounds = this.getBounds();
    return { x: bounds.cx, y: bounds.cy };
  }
}

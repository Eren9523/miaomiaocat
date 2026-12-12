import { Container, Graphics, MeshSimple, Rectangle, Texture } from "pixi.js";
import { grassBend } from "./grassMotion";

const CLUMPS = [
  [92, 166, 200, 194, 158, 261, 104],
  [510, 14, 192, 156, 610, 136, 120],
  [704, 126, 170, 127, 858, 176, 86],
  [952, 43, 177, 140, 1030, 129, 94],
  [1157, 35, 127, 125, 1233, 171, 74],
  [1262, 163, 155, 152, 1370, 324, 88],
  [1308, 320, 138, 116, 1395, 450, 68],
  [1292, 578, 142, 111, 1373, 680, 76],
  [1239, 684, 137, 125, 1306, 812, 86],
  [658, 925, 223, 161, 792, 1008, 134],
  [349, 893, 151, 143, 410, 956, 88],
  [143, 754, 146, 118, 227, 766, 76],
  [47, 532, 193, 179, 122, 631, 115],
] as const;

export class RimGrassLayer {
  readonly view = new Container();
  private readonly frames: Texture[] = [];
  private readonly clumps: { mesh: MeshSimple; rest: Float32Array; height: number; phase: number }[] = [];
  private readonly reeds: { blade: Graphics; phase: number }[] = [];

  constructor(atlas: Texture) {
    const scaleX = atlas.width / 1448;
    const scaleY = atlas.height / 1086;
    for (const [left, top, width, height, rootX, rootY, size] of CLUMPS) {
      const frame = new Texture({ source: atlas.source, frame: new Rectangle(left * scaleX, top * scaleY, width * scaleX, height * scaleY) });
      this.frames.push(frame);
      const moss = new Graphics();
      for (let spot = 0; spot < 12; spot++) {
        const angle = spot * 2.4;
        const reach = 3 + (spot % 4) * 3;
        moss.ellipse(rootX + Math.cos(angle) * reach, rootY + Math.sin(angle) * reach * 0.34, 3 + spot % 3, 1.5 + spot % 2).fill({ color: spot % 2 ? 0x657348 : 0x82905b, alpha: 0.45 });
      }
      this.view.addChild(moss);
      const leafHeight = size * height / width;
      const vertices = new Float32Array(4 * 7 * 2);
      const uvs = new Float32Array(vertices.length);
      const indices: number[] = [];
      for (let row = 0; row < 7; row++) {
        for (let column = 0; column < 4; column++) {
          const index = (row * 4 + column) * 2;
          vertices[index] = (column / 3 - 0.5) * size;
          vertices[index + 1] = (row / 6 - 0.87) * leafHeight;
          uvs[index] = column / 3;
          uvs[index + 1] = row / 6;
          if (row < 6 && column < 3) {
            const corner = row * 4 + column;
            indices.push(corner, corner + 4, corner + 1, corner + 1, corner + 4, corner + 5);
          }
        }
      }
      const mesh = new MeshSimple({ texture: frame, vertices, uvs, indices: new Uint32Array(indices) });
      mesh.position.set(rootX, rootY);
      this.clumps.push({ mesh, rest: vertices.slice(), height: leafHeight, phase: this.clumps.length * 1.7 });
      this.view.addChild(mesh);
    }
    for (const [rootX, rootY] of [[293, 188], [1315, 707]]) {
      const root = new Container();
      root.position.set(rootX, rootY);
      root.addChild(new Graphics().ellipse(0, 2, 11, 3).fill({ color: 0x255247, alpha: 0.28 }));
      for (let index = 0; index < 9; index++) {
        const lean = (index - 4) * 4;
        const length = 37 + (index * 13 % 29);
        const blade = new Graphics()
          .moveTo(-2, 0).quadraticCurveTo(lean * 0.2 - 2, -length * 0.64, lean, -length)
          .quadraticCurveTo(lean * 0.55 + 3, -length * 0.52, 2, 0).closePath()
          .fill(index % 2 ? 0x70844a : 0x8c9b5a)
          .moveTo(0, -3).quadraticCurveTo(lean * 0.4, -length * 0.55, lean, -length)
          .stroke({ color: 0xd0ca8d, alpha: 0.4, width: 0.7 });
        root.addChild(blade);
        this.reeds.push({ blade, phase: rootX * 0.01 + index * 0.5 });
      }
      this.view.addChild(root);
    }
    this.view.eventMode = "none";
  }

  resize(rect: { x: number; y: number; w: number; h: number }) {
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w / 1448, rect.h / 1086);
  }

  update(elapsed: number) {
    for (const clump of this.clumps) {
      const vertices = clump.mesh.geometry.getBuffer("aPosition").data as Float32Array;
      for (let index = 0; index < vertices.length; index += 2) {
        vertices[index] = clump.rest[index] + grassBend(elapsed, clump.phase + clump.rest[index] * 0.006, -clump.rest[index + 1], clump.height);
      }
      clump.mesh.geometry.getBuffer("aPosition").update();
    }
    for (const reed of this.reeds) reed.blade.rotation = grassBend(elapsed, reed.phase, 1, 1) * 0.75;
  }

  destroy() {
    this.view.destroy({ children: true });
    this.frames.forEach(frame => frame.destroy(false));
  }
}

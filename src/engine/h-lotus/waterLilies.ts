import { Rectangle, Texture } from "pixi.js";

const tile = 160;
const palettes = [
  ["#d7e696", "#83ac59", "#316950"], ["#99d99f", "#4a9976", "#24594a"],
  ["#b4db8d", "#60975e", "#244f45"], ["#e3e39a", "#a0b767", "#517a42"],
  ["#9fcea1", "#488c74", "#224f4f"], ["#cbdf85", "#739f56", "#366445"],
];

function paintLeaf(ctx: CanvasRenderingContext2D, index: number) {
  const [light, middle, dark] = palettes[index % palettes.length];
  const phase = index * 2.4;
  const notch = phase + 0.9;
  const sectors = 11 + index % 4;
  const edge = (t: number) => 69 + 2.4 * Math.sin(t * 3 + phase) + 1.8 * Math.cos(t * 7)
    - 2.7 * Math.cos((t - notch) * sectors) + Math.sin(t * 21);
  ctx.save();
  ctx.translate(tile / 2, tile / 2);
  const outline = new Path2D();
  outline.moveTo(Math.cos(notch)*3,Math.sin(notch)*3);
  const gap = 0.095 + 0.045 * (index % 4);
  for (let i = 0; i <= 180; i++) {
    const u = i / 180;
    const t = notch + gap + u * (Math.PI * 2 - 2 * gap);
    const radius = edge(t) - 8 * Math.exp(-Math.min(u, 1 - u) * 95);
    outline.lineTo(Math.cos(t) * radius, Math.sin(t) * radius);
  }
  outline.closePath();
  const wash = ctx.createLinearGradient(-32, -60, 41, 58);
  wash.addColorStop(0,light);
  wash.addColorStop(0.52,middle);
  wash.addColorStop(1,dark);
  ctx.fillStyle = wash;
  ctx.shadowColor = "#072f3599";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 5;
  ctx.fill(outline);
  ctx.shadowColor = "transparent";
  ctx.clip(outline);
  for (let i = 0; i < sectors; i++) {
    const angle = notch + i * Math.PI * 2 / sectors;
    ctx.save();
    ctx.rotate(angle);
    const fold = ctx.createLinearGradient(0, -4, 0, 18);
    fold.addColorStop(0,"#1649314d");
    fold.addColorStop(0.34,"#f2efb044");
    fold.addColorStop(1,"#effbb200");
    ctx.fillStyle = fold;
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(79,-5);
    ctx.lineTo(79,25);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.quadraticCurveTo(38,-4,68,2);
    for (let k = 0; k < 3; k++) {
      ctx.moveTo(21+k*12,-1);
      ctx.quadraticCurveTo(38+k*10,3,46+k*9,12);
    }
    ctx.strokeStyle = "#f5eda764";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = "#f7f0ad96";
  ctx.lineWidth = 3.8;
  ctx.stroke(outline);
  // Irregular clusters of dew, positioned away from the slit.
  ctx.translate(-26 * Math.cos(notch), -26 * Math.sin(notch));
  for (const [x,y,r] of [[0,0,5.4],[8,8,2.2],[-4,10,1.5]]) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    const bead = ctx.createRadialGradient(x-r*0.3,y-r*0.45,0,x,y,r);
    bead.addColorStop(0,"#fff");
    bead.addColorStop(0.35,"#f2fff3dd");
    bead.addColorStop(0.7,"#274a443a");
    bead.addColorStop(1,"#fcffcbcc");
    ctx.fillStyle = bead;
    ctx.fill();
  }
  ctx.restore();
}

// Batch all variants into one texture. No per-frame painting or readback.
export function createLilySheet(count: number) {
  const canvas = document.createElement("canvas");
  const columns = 5;
  canvas.width = tile * columns;
  canvas.height = tile * Math.ceil(count / columns);
  const context = canvas.getContext("2d");
  if (!context) return null;
  const frames = Array.from({ length: count }, (_, i) => {
    const x = i % columns * tile, y = Math.floor(i / columns) * tile;
    context.setTransform(1,0,0,1,x,y);
    paintLeaf(context,i);
    return new Rectangle(x,y,tile,tile);
  });
  const atlas = Texture.from(canvas, true);
  atlas.source.autoGenerateMipmaps = true;
  atlas.source.style.mipmapFilter = "linear";
  return { atlas, frames };
}

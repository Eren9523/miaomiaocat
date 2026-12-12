import * as T from "three";
import { Ink, V, tau, pos, tint, offset as shift, seeded } from "./ink";

export type Garden = "a" | "b";

// The H water mask has a long inlet and outlet. Follow its banks but leave
// openings around the two channels. Values are in physical pond coordinates.
const contour = new T.CatmullRomCurve3(
  [
    [1375, 536],
    [1376, 690],
    [1216, 810],
    [1144, 849],
    [1092, 930],
    [972, 901],
    [842, 956],
    [692, 985],
    [564, 984],
    [424, 943],
    [340, 873],
    [294, 774],
    [151, 676],
    [79, 536],
    [88, 407],
    [185, 247],
    [292, 178],
    [414, 139],
    [539, 80],
    [705, 118],
    [824, 192],
    [1018, 113],
    [1179, 108],
    [1295, 184],
    [1377, 327],
  ].map(([x, y]) => pos(x, y)),
  true,
);
export function banks(moon: boolean) {
  const coast = new Ink(),
    bottom = new Ink();
  const rand = seeded(481);
  const loops = [
    [0, -122, "#096b88"],
    [0.43, -122, moon ? "#238b9b" : "#168e98"],
    [0.75, -108, "#53beab"],
    [0.91, -74, "#96d5bb"],
    [1.01, -50, "#abd0a7"],
    [1.027, -10, "#639987"],
    [1.035, 1, "#416d5e"],
    [1.04, 7, "#7fab6d"],
    [1.067, 19, "#a9c778"],
    [1.15, 36, "#86c872"],
    [1.31, 38, "#89c46e"],
    [1.59, 36, "#84bf75"],
    [3.8, 30, "#7eb584"],
  ] as const;
  const rings = loops.map(([s, h, c], row) =>
    Array.from({ length: 192 }, (_, i) => {
      const a = (i * tau) / 192;
      const r =
        s * (1 + (s > 0 ? 0.006 : 0) * (Math.sin(17 * a) + Math.sin(23 * a) + 0.5 * Math.sin(55 * a)));
      const p = contour.getPoint(i / 192).multiplyScalar(r);
      p.y =
        h +
        (row < 2
          ? 0
          : (Math.sin(12 * a) + Math.sin(22 * a) + rand() - 0.5) * (row >= 6 && row <= 8 ? 1.9 : 4.3));
      const col = tint(c).multiplyScalar(
        row === 0 ? 1 : 1 + 0.044 * Math.sin(a * 19 + row) + 0.075 * Math.sin(a * 7) + 0.037 * (rand() - 0.5),
      );
      return { p, col };
    }),
  );
  rings.forEach((ring, k) => {
    if (!k) return;
    const prev = rings[k - 1];
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length,
        b = ring[j],
        c = prev[j],
        d = prev[i];
      // Outer loops run clockwise from above. Orient the normals up for shadow bias.
      (k <= 6 ? bottom : coast).quad(d.p, c.p, b.p, a.p, d.col, c.col, b.col, a.col);
    });
  });
  // Silt and clusters of submerged water grass, with open swimming lanes.
  for (let i = 0; i < 27; i++) {
    const p = contour.getPoint(rand()).multiplyScalar(0.57 + rand() * 0.41);
    p.y = -63;
    for (let j = 0; j < 11; j++) {
      const u = shift(p, rand() * 99 - 50, 0, rand() * 56 - 28);
      bottom.oval(
        u,
        2 + rand() * 8,
        1.3,
        1 + rand() * 5,
        ["#95cdb6", "#a9d5bd", "#7abda7", "#cbdab4"][j % 4],
      );
    }
  }
  for (let i = 0; i < 88; i++) {
    const p = contour.getPoint(rand()).multiplyScalar(1.063 + rand() * 0.15);
    p.y = 10;
    if (p.z < -255 && Math.abs(p.x - seat(moon).x) < 245) continue;
    if (moon && p.z < -388 && Math.abs(p.x + 84) < 190) continue;
    for (let j = 0; j < 19; j++) {
      const a = rand() * tau,
        d = 19 + rand() * 40;
      const o = shift(p, rand() * 46 - 23, 0, rand() * 40 - 20);
      coast.blade(
        o,
        shift(o, Math.cos(a) * d, 5 + rand() * d, Math.sin(a) * d),
        rand() * 5 + 2.3,
        d * 0.43,
        "#3a735a",
        ["#a3c567", "#689f62", "#c4ce73", "#7db574"][j % 4],
      );
    }
    if (i % 3 === 0)
      for (let j = 0; j < 6; j++) {
        const top = shift(p, rand() * 83 - 40, 35 + rand() * 43, rand() * 64 - 32);
        coast.line(p, top, 1.5, "#608851");
        for (let k = 0; k < 5; k++)
          coast.oval(
            shift(top, Math.sin((k * tau) / 5) * 5, 0, Math.cos((k * tau) / 5) * 5),
            4,
            3.3,
            4,
            moon ? "#fcdee2" : "#fffbe1",
          );
        coast.oval(shift(top, 0, 2, 0), 3, 3, 3, "#efa331");
      }
  }
  // Group short grass into patches so there is a second, finer scale near the camera.
  const lawn = seeded(381);
  for (let j = 0; j < 190; j++) {
    const anchor = contour.getPoint(lawn()).multiplyScalar(1.17 + lawn() * 0.92);
    for (let i = 0; i < 5; i++) {
      const o = shift(anchor, 75 * lawn() - 38, 0, 55 * lawn() - 24);
      o.y = 31;
      const d = 6 + lawn() * 10;
      const shade = ["#579e69", "#b0d476", "#a3d883"][j % 3];
      for (const side of [-1, 0, 1]) {
        const p = shift(o, side * 3, 0, lawn() * 5);
        coast.triangle(
          shift(p, -5, 0, 0),
          shift(p, 5, 0, 0),
          shift(p, d * 0.42 * side, 9 + d * (1 - 0.31 * Math.abs(side)), -2),
          shade,
        );
      }
    }
  }
  // The depth bands already contain the lighting. A single continuous colour
  // gradient avoids long facets on the shallow, radially triangulated shelf.
  const bed = new T.Mesh(
    bottom.geometry(),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  return { shore: coast.object(), bed };
}

function bamboo(ink: Ink, x: number, y: number, n: number, rand: () => number) {
  for (let i = 0; i < n; i++) {
    const base = pos(x + rand() * 140 - 70, y + rand() * 120 - 60, -52);
    const drift = (rand() - 0.5) * 22,
      len = 30 + rand() * 20;
    if (x > 1300) base.x = Math.max(base.x, 731);
    if (x < 170) base.x = Math.min(base.x, -690);
    let a = base;
    for (let k = 0; k < 7; k++) {
      const b = shift(a, drift, len, Math.sin(i) * 15);
      ink.line(a, b, 5 - k * 0.4, k % 2 ? "#739854" : "#71995d");
      ink.oval(b, 6, 3, 6, "#556f47");
      if (k >= 2) {
        const side = k % 2 ? 1 : -1;
        const end = shift(b, (32 + rand() * 62) * side, rand() * 44 + 6, rand() * 87 - 37);
        ink.line(b, end, 1.45, "#5c7857");
        for (let l = 1; l <= 9; l++) {
          const root = b.clone().lerp(end, l / 10);
          const tip = shift(
            root,
            (24 + rand() * 54) * side,
            rand() * 54 - 67,
            (l % 2 ? -1 : 1) * (15 + rand() * 63),
          );
          ink.blade(
            root,
            tip,
            7 + rand() * 8,
            12,
            ["#416b57", "#557b50", "#55885d"][i % 3],
            ["#90b465", "#b5c873", "#76a86e"][l % 3],
            0.36,
          );
        }
      }
      a = b;
    }
  }
}

function tiledRoof(ink: Ink, x: number, y: number, h: number, w: number, d: number) {
  for (const dir of [-1, 1]) {
    const num = Math.ceil(w / 17);
    for (let i = 0; i < num; i++) {
      const point = (idx: number, k: number) =>
        pos(
          x + w * (idx / num - 0.5),
          y + dir * k * d,
          h + (1 - k) ** 2 * d * 0.39 + Math.pow((idx / num - 0.5) * 2, 6) * 38,
        );
      for (let j = 0; j < 4; j++) {
        const a = point(i, j * 0.25),
          b = point(i + 1, j * 0.25),
          c = point(i + 1, (j + 1) * 0.25),
          e = point(i, (j + 1) * 0.25);
        ink.quad(a, b, c, e, "#475967", "#435568", "#768594", "#70828b");
        ink.line(a, e, 3.6, "#617584");
        ink.line(c, e, 2.2, "#354954");
        if (j === 3) ink.oval(e, 5.3, 5.3, 5, "#374551");
      }
      ink.line(point(i, 0), point(i + 1, 0), 8, "#314957");
    }
  }
}

function lantern(ink: Ink, p: T.Vector3) {
  const rel = (h: number) => shift(p, 0, h, 0);
  ink.line(rel(0), rel(-64), 2.6, "#995932");
  ink.oval(rel(-101), 36, 44, 36, "#c73f27", true);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    const o = shift(rel(-101), 18 * Math.cos(a), 0, 18 * Math.sin(a));
    ink.oval(o, 20, 40, 20, i % 2 ? "#f16432" : "#e8502e", true);
  }
  for (const h of [-142, -60]) ink.line(rel(h - 4), rel(h + 4), 16, "#edac44");
  ink.line(rel(-141), rel(-152), 10, "#8a4d28");
  ink.oval(rel(-158), 6, 7, 6, "#e9b039");
  for (let i = 0; i < 8; i++)
    ink.line(rel(-164), shift(rel(-198), Math.sin(i) * 6, 0, Math.cos(i) * 6), 2.4, "#cb4328");
}
export const seat = (moon: boolean) => (moon ? pos(1137, 329, 65) : pos(307, 329, 65));

function landing(ink: Ink, b: boolean) {
  const p = seat(b),
    s = b ? 1 : -1;
  const pt = (x: number, y: number, h = 0) => shift(p, x * s, h, y);
  for (let k = 0; k < 17; k++) {
    const z = 99 - k * 28;
    ink.box(pt(94, z, -9), 521, 18, 26, ["#b5784f", "#ba7d52", "#cc9362", "#c08a5a", "#bc7f58"][k % 5]);
    for (let j = 0; j < 6; j++)
      ink.box(
        pt(94 + Math.cos(41 * k + j) * 109, z - 9 + j * 3, 0),
        70 + Math.sin(k + j) * 53,
        0.65,
        0.78,
        j % 2 ? "#d09b68" : "#96623e",
      );
  }
  ink.box(pt(92, 92, -22), 537, 23, 24, "#855033");
  for (const x of [-150, 154, 333])
    for (const z of [-298, 87]) {
      ink.line(pt(x, z, -140), pt(x, z, 27), 15, "#744c33");
      ink.line(pt(x, z, 26), pt(x, z, 34), 18, "#be8852");
      ink.line(pt(x, z, 10), pt(x, z, 19), 16, "#513f35");
    }
  for (const z of [-312, -202, -92, 18]) ink.box(pt(230, z, 53), 17, 109, 17, "#9c532c");
  for (const y of [42, 102]) ink.box(pt(230, -145, y), 20, 14, 366, "#ac572f");
  for (let j = 0; j < 3; j++) {
    ink.box(pt(136, -68, 6 + 13 * j), 83, 10, 57, "#fff2cc", j * 0.08);
    ink.box(pt(136, -68, 12 + 13 * j), 88, 3, 60, ["#365d63", "#96513a", "#284c64"][j], j * 0.08);
  }
  ink.box(pt(136, -68, 40), 47, 2, 14, "#f9e9bb", 0.16);
  ink.line(pt(134, 18, 0), pt(134, 18, 30), 16, "#fdf5dd");
  ink.line(pt(134, 18, 23), pt(134, 18, 26), 16.6, "#487e86");
  ink.oval(pt(134, 18, 31), 13, 1, 13, "#b88138", true);
}

function moonGate(ink: Ink) {
  const shape = new T.Shape();
  shape.moveTo(-625, 0);
  shape.lineTo(625, 0);
  shape.lineTo(625, 397);
  shape.lineTo(-625, 397);
  shape.closePath();
  const opening = new T.Path();
  opening.absarc(0, 159, 154, 0, tau, true);
  shape.holes.push(opening);
  const wall = new T.ExtrudeGeometry(shape, { depth: 28, bevelEnabled: false, curveSegments: 32 });
  const origin = pos(640, 100, 16);
  ink.form(wall, origin, new V(1, 1, 1), "#f7f2da");
  wall.dispose();
  for (const r of [158, 170]) {
    const trim = new T.TorusGeometry(r, r === 158 ? 8 : 3, 7, 80);
    ink.form(trim, shift(origin, 0, 159, 28), new V(1, 1, 1), "#525e60");
    trim.dispose();
  }
  for (const s of [-1, 1]) {
    ink.box(shift(origin, s * 398, 36, 14), 449, 72, 40, "#748483");
    const x = 640 + s * 346;
    ink.box(pos(x, 129, 198), 152, 151, 5, "#435959");
    for (let k = -3; k <= 3; k++) {
      ink.box(pos(x + k * 22, 133, 198), 5, 151, 5, "#986947");
      ink.box(pos(x, 133, 198 + k * 22), 152, 5, 5, "#936546");
    }
  }
  ink.box(pos(640, 110, 412), 1254, 29, 50, "#5c6665");
  ink.box(pos(640, 110, 427), 1268, 16, 74, "#48565a");
  tiledRoof(ink, 640, 110, 420, 1290, 47);
  lantern(ink, pos(414, 172, 424));
}

function blossoms(ink: Ink, p: T.Vector3, rand: () => number, depth: number, angle: number) {
  const r = depth * 4.3 + 1.7;
  const end = shift(p, (57 + rand() * 44) * Math.cos(angle), 32 + depth * 9, Math.sin(angle) * 89);
  ink.line(p, end, r, "#684737");
  if (depth > 0) {
    for (let i = 0; i < (depth === 1 ? 2 : 3); i++)
      blossoms(ink, end, rand, depth - 1, angle + (i - 1) * (rand() + 0.65));
  } else {
    for (let j = 0; j < 11; j++) {
      const o = shift(p, rand() * 104 - 52, rand() * 71, rand() * 112 - 56);
      ink.line(p, o, 1.6, "#885943");
      ink.blade(o, shift(o, rand() * 77 - 39, 14, rand() * 52 - 26), 8, 9, "#608253", "#bcc584");
      const c = ["#ee9b9e", "#ffcac3", "#ffe0cf", "#eb9097"][j % 4];
      for (let k = 0; k < 5; k++)
        ink.oval(shift(o, Math.cos((k * tau) / 5) * 9, rand() * 5, Math.sin((k * tau) / 5) * 9), 9, 5, 8, c);
      ink.oval(shift(o, 0, 6, 0), 4, 4, 4, "#fdbe77");
    }
  }
}

export function architecture(moon: boolean) {
  const ink = new Ink(),
    rand = seeded(moon ? 3321 : 1201);
  landing(ink, moon);
  if (moon) {
    moonGate(ink);
    // A second court visible through the moon gate, with a path of fired
    // bricks and staggered bamboo thickets behind a low terracotta screen.
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 3; j++) {
        ink.box(
          pos(640 + (j - 1) * 92 + Math.sin(i * 0.47) * 19, 112 - i * 41, 43),
          90,
          9,
          43,
          i % 2 ? "#c6b991" : "#cfc29f",
        );
      }
    for (const x of [365, 886]) bamboo(ink, x, -105, 4, rand);
    for (let i = 0; i < 17; i++) ink.box(pos(280 + i * 45, -175, 111), 13, 159, 13, "#995b37");
    for (const h of [69, 156]) ink.box(pos(640, -175, h), 800, 18, 23, "#9e5b37");
    blossoms(ink, pos(791, -251, 10), rand, 3, 2.65);
    blossoms(ink, pos(-42, 389, -36), rand, 3, -0.2);
    blossoms(ink, pos(22, 900, -46), rand, 3, 0.1);
    bamboo(ink, 1440, 630, 3, rand);
  } else {
    // A shallow arch of cinnabar wood, broken up by square posts and brass caps.
    const bridge = (u: number, h: number) => pos(-78 + 111 * u, -19, h + 83 * Math.sin((Math.PI * u) / 15));
    for (let i = 0; i < 15; i++) {
      ink.box(bridge(i, 77), 19, 127, 19, "#a64028");
      ink.box(bridge(i, 134), 24, 6, 24, "#542f28");
      ink.oval(bridge(i, 144), 10, 10, 10, "#f2bb54");
      for (let j = 0; j < 3; j++) {
        const u = i + j / 3;
        ink.box(bridge(u, 74), 7, 70, 7, "#a64b30");
        for (const h of [43, 108]) ink.line(bridge(u, h), bridge(u + 1 / 3, h), 9, "#cd5533");
        const a = bridge(u, 37),
          b = bridge(u + 1 / 3, 37);
        ink.quad(a, b, shift(b, 0, -29, 0), shift(a, 0, -29, 0), "#b94c2a", "#b94c2a", "#6e3528", "#6e3528");
      }
    }
    for (const x of [-74, 533]) ink.box(pos(x, 0, 251), 36, 477, 36, "#92422a");
    ink.box(pos(230, 0, 452), 706, 28, 40, "#a24427");
    ink.box(pos(230, 0, 476), 755, 18, 54, "#593d2a");
    tiledRoof(ink, 230, 28, 490, 795, 108);
    lantern(ink, pos(487, 134, 489));
    bamboo(ink, 4, 405, 3, rand);
    bamboo(ink, 1260, 9, 4, rand);
    bamboo(ink, 1400, 360, 3, rand);
  }
  // Understory beyond the waterline also covers the low-angle foreground.
  for (let i = 0; i < 94; i++) {
    const p = contour.getPoint(rand()).multiplyScalar(1.24 + rand() * 0.38);
    p.y = 32;
    if (p.z < 0 && Math.abs(p.x) < 560) continue;
    const palette = ["#527b42", "#9db954", "#79a547", "#78ab71", "#9bc483"];
    for (let k = 0; k < 17; k++) {
      const a = rand() * tau,
        d = 20 + rand() * 47;
      ink.blade(
        p,
        shift(p, Math.sin(a) * d, rand() * 44 + 6, Math.cos(a) * d),
        rand() * 11 + 3,
        d * 0.42,
        "#487257",
        palette[k % 5],
      );
    }
  }
  return ink.object();
}

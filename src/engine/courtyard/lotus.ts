import * as T from "three";
import { DEFAULT_MAX_VISIBLE_WISH_LEAVES } from "../accepted-h/wishLeafFlow";
import { LOTUS_LAYOUT } from "../h-lotus/lotusLayout";
import { Ink, V, tau, tint, offset, pos, paint } from "./ink";
import type { PondLife } from "./PondLife";

function leaf() {
  const ink = new Ink();
  const n = 48;
  const middle = new V(0, 0, 0);
  const edge = (i: number) => {
    const a = 0.14 + ((tau - 0.34) * i) / n;
    const r = 0.98 + 0.027 * Math.sin(8 * a) + 0.022 * Math.sin(5 * a);
    return new V(
      Math.cos(a) * r,
      0.09 + 0.074 * Math.cos(4 * a) + 0.035 * Math.sin(7 * a),
      Math.sin(a) * r * 0.94,
    );
  };
  for (let i = 0; i < n; i++) {
    const a = edge(i),
      b = edge(i + 1),
      c = a.clone().multiplyScalar(0.938),
      d = b.clone().multiplyScalar(0.938);
    const pigment = i % 4 === 0 ? "#ccdf93" : "#a4c885";
    ink.triangle(middle, c, d, "#e8f1a9", pigment, "#80b585");
    ink.quad(c, a, b, d, pigment, "#d8e493", "#ebeeae", "#80b585");
    if (i % 4 === 0) ink.triangle(middle, c, c.clone().lerp(d, 0.16), "#fff9c2", "#d3eb95");
  }
  ink.oval(new V(0.33, 0.128, 0.43), 0.075, 0.05, 0.08, "#edfff5");
  ink.oval(new V(0.42, 0.092, 0.28), 0.038, 0.04, 0.04, "#fffef5");
  return ink.geometry();
}

function flower() {
  const ink = new Ink();
  for (let k = 0; k < 3; k++) {
    const n = 12 - k * 2;
    for (let i = 0; i < n; i++) {
      const angle = ((i + 0.33 * k) * tau) / n;
      const radial = new V(Math.cos(angle), 0, Math.sin(angle)),
        cross = new V(-radial.z, 0, radial.x);
      const band = (u: number, v: number) => {
        const w = Math.sin(u * Math.PI) ** 0.74 * (0.256 - k * 0.03);
        const p = radial.clone().multiplyScalar((1 - k * 0.251) * u + 0.04);
        p.y = (0.19 + 0.29 * k) * u + 0.18 * u * u + 0.11 * Math.sin(Math.PI * u) * v * v;
        return p.addScaledVector(cross, v * w);
      };
      const colors = ["#f4b368", "#fff4d7", "#fffaf8", "#ffe2e2", "#ff9cab", "#e65878"];
      for (let j = 0; j < 5; j++)
        for (const s of [-1, 1]) {
          const u = j * 0.2,
            v = (j + 1) * 0.2;
          ink.quad(
            band(u, 0),
            band(u, s),
            band(v, s),
            band(v, 0),
            colors[j],
            colors[j + 1],
            colors[j + 1],
            colors[j + 1],
          );
        }
    }
  }
  ink.oval(new V(0, 0.34, 0), 0.175, 0.17, 0.175, "#ffc858", true);
  for (let i = 0; i < 17; i++) {
    const p = new V(Math.sin((i * tau) / 17) * 0.21, 0.5, Math.cos((i * tau) / 17) * 0.21);
    ink.line(new V(), p, 0.016, "#ffc355");
    ink.oval(p, 0.035, 0.04, 0.035, "#ffed77");
  }
  const bloom = ink.object();
  bloom.material.emissive.setRGB(0.103, 0.021, 0.017);
  return bloom;
}
function wishLeaf() {
  const ink = new Ink();
  const p = new V(0, 0, 0);
  for (let j = -2; j <= 2; j++) {
    const a = j * 0.71,
      r = 33 - Math.abs(j) * 3;
    ink.blade(p, new V(r * Math.sin(a), 7, -r * Math.cos(a)), 8, 3, "#ffde46", "#fb5422");
  }
  ink.line(p, offset(p, 0, 2, 19), 1.75, "#ac6125");
  return ink.geometry();
}
export function lotuses(above: T.Group, under: T.Scene, life: PondLife) {
  const pads = new T.InstancedMesh(leaf(), paint(), LOTUS_LAYOUT.length);
  const shade = new T.InstancedMesh(
    pads.geometry,
    new T.MeshBasicMaterial({
      color: 0x084d42,
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    LOTUS_LAYOUT.length,
  );
  const palette = ["#98cea6", "#a9dba3", "#c0e69a", "#74c39a", "#9bd9ac", "#65b7aa"];
  LOTUS_LAYOUT.forEach((l, i) => pads.setColorAt(i, tint(palette[(i * 11) % palette.length])));
  pads.receiveShadow = true;
  const blooms = [flower()];
  const anchors = [3, 41, 65, 90];
  while (blooms.length < anchors.length) blooms.push(blooms[0].clone());
  const wishes = new T.InstancedMesh(wishLeaf(), paint(), DEFAULT_MAX_VISIBLE_WISH_LEAVES);
  wishes.material.emissive.setRGB(0.61, 0.097, 0.009);
  let grain = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ color: 0xaa5527 }),
    128,
  );
  for (const m of [pads, shade, wishes, grain]) m.frustumCulled = false;
  above.add(pads, ...blooms, wishes, grain);
  under.add(shade);
  const fallen = new Ink();
  fallen.blade(new V(), new V(16, 1, 3), 5, 2, "#f9939d", "#fff2e9", 0.65);
  const petals = new T.InstancedMesh(fallen.geometry(), paint(), 17);
  petals.frustumCulled = false;
  above.add(petals);
  const dummy = new T.Object3D();
  return (moon: boolean) => {
    anchors[0] = moon ? 24 : 3;
    anchors[2] = moon ? 56 : 65;
    const t = life.elapsed;
    const stems = life.lotus.bodies;
    stems.forEach((l, i) => {
      const a = LOTUS_LAYOUT[i];
      const p = pos(l.anchor.x + l.offset.x, l.anchor.y + l.offset.y, 2 + (i % 6) * 0.75);
      const w = life.waves.sampleAt(a);
      const r = a.radius * (0.944 + 0.132 * Math.cos(i * 7.3));
      dummy.position.copy(p);
      dummy.rotation.set(
        0.045 * Math.cos(t * 1.1 + i) + w.x * 0.05,
        -a.angle - l.angle + i * 2.399,
        0.05 * Math.sin(t * 0.91 + i) + w.y * 0.07,
      );
      dummy.scale.setScalar(r);
      dummy.updateMatrix();
      pads.setMatrixAt(i, dummy.matrix);
      dummy.position.add(new V(6, -16, 9));
      dummy.updateMatrix();
      shade.setMatrixAt(i, dummy.matrix);
    });
    blooms.forEach((obj, i) => {
      const stem = stems[anchors[i] % stems.length];
      obj.position.copy(
        pos(stem.anchor.x + stem.offset.x - 17, stem.anchor.y + stem.offset.y - 12, 13 + Math.sin(i + t) * 2),
      );
      obj.rotation.set(
        0.17 * Math.sin(i + 0.67 * t),
        i * 2 + 0.022 * Math.sin(t + i),
        0.12 * Math.cos(i + t),
      );
      obj.scale.setScalar([42, 36, 45, 36][i]);
    });
    petals.visible = moon;
    if (moon) {
      for (let i = 0; i < petals.count; i++) {
        const u = (t * (0.037 + 0.013 * Math.cos(i)) + i * 0.618) % 1;
        const fall = Math.max(0, 1 - u / 0.24);
        const scale = Math.min(1, u * 25, 8 * (1 - u));
        const drift = 104 + u * (380 + i * 6) + 28 * Math.sin(i + u * 17);
        const z = (i % 2 ? 300 : 709) + Math.sin(i * 7.3) * 78 + u * 129;
        dummy.position.copy(pos(drift, z, 3 + fall * 222));
        dummy.scale.setScalar(scale);
        dummy.rotation.set(fall * Math.sin(t * 2 + i), u * 7 + i, fall * Math.sin(i + t));
        dummy.updateMatrix();
        petals.setMatrixAt(i, dummy.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;
    }
    if (life.foods.length > grain.instanceMatrix.count) {
      const old = grain;
      grain = new T.InstancedMesh(old.geometry, old.material, life.foods.length * 2);
      grain.frustumCulled = false;
      above.add(grain);
      old.removeFromParent();
      old.dispose();
    }
    grain.count = life.foods.length;
    for (let i = 0; i < grain.count; i++) {
      const g = life.foods[i];
      dummy.position.copy(pos(g.position.x, g.view.y, 4 + Math.max(0, 1 - g.afloatSeconds / 0.32) * 68));
      dummy.scale.setScalar(g.grainRadius * 1.46 * g.view.alpha);
      dummy.rotation.set(0, g.view.rotation, 0);
      dummy.updateMatrix();
      grain.setMatrixAt(i, dummy.matrix);
    }
    wishes.count = Math.min(wishes.instanceMatrix.count, life.leaves.length);
    for (let i = 0; i < wishes.count; i++) {
      const l = life.leaves[i];
      dummy.position.copy(pos(l.position.x, l.position.y, 19));
      dummy.rotation.set(0.07 * Math.sin(t + i), -l.view.rotation, 0);
      dummy.scale.setScalar(l.view.alpha);
      dummy.updateMatrix();
      wishes.setMatrixAt(i, dummy.matrix);
      wishes.setColorAt(i, tint(l.wish.status === "fulfilled" ? "#fffac2" : "#ffb9b9"));
    }
    if (wishes.instanceColor) wishes.instanceColor.needsUpdate = true;
    for (const m of [pads, shade, grain, wishes]) m.instanceMatrix.needsUpdate = true;
  };
}

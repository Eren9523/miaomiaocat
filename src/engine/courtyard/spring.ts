import * as T from "three";
import { Ink, pos, offset, V, tau } from "./ink";
import type { PondLife } from "./PondLife";

// A hollow bamboo flume ends in a ballistic arc. The impact excites the same
// displacement field used for tail wakes and food.
export function spring(moon: boolean, life: PondLife) {
  const root = new T.Group();
  const pipe = new Ink();
  const end = moon ? pos(337, 167, 99) : pos(539, 234, 106);
  const direction = new V(0.65, -0.12, 0.76).normalize();
  const back = end.clone().addScaledVector(direction, -194);
  pipe.line(back, end, 15.5, "#9ea954");
  for (const n of [14, 82, 149]) {
    const p = end.clone().addScaledVector(direction, -n);
    pipe.line(p, p.clone().addScaledVector(direction, -6), 16.6, "#64723e");
    const support = p.clone().setY(-5);
    if (n === 149) pipe.line(support, p, 14, "#866f40");
  }
  pipe.line(end, end.clone().addScaledVector(direction, 2), 14.6, "#ebd497");
  pipe.line(
    end.clone().addScaledVector(direction, 2),
    end.clone().addScaledVector(direction, 3),
    11.1,
    "#344438",
  );
  root.add(pipe.object());
  const arc = (t: number) =>
    end
      .clone()
      .addScaledVector(direction, t * 72)
      .add(new V(0, -4 - (end.y - 12.64) * t * t, 0));
  const path = new T.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => arc(i / 16)));
  const stream = new T.Mesh(
    new T.TubeGeometry(path, 22, 7.7, 10, false),
    new T.MeshPhongMaterial({
      color: 0xb1e8db,
      specular: 0xffffff,
      shininess: 15,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    }),
  );
  const beads = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 6),
    new T.MeshBasicMaterial({ color: 0xf0fff8, transparent: true, opacity: 0.88 }),
    28,
  );
  beads.frustumCulled = false;
  const impact = arc(1);
  root.add(stream, beads);
  const dummy = new T.Object3D();
  let pulse = 0;
  const update = () => {
    const clock = life.elapsed;
    if (clock >= pulse) {
      life.waves.injectAt(impact.x + 724, impact.z / 1.12 + 543, 0.91);
      pulse = clock + 0.46;
    }
    for (let i = 0; i < beads.count; i++) {
      const a = i * tau * 0.618,
        t = (clock * (i < 13 ? 2.1 : 1.78) + i * 0.317) % 1;
      if (i < 13) {
        dummy.position.copy(arc(t)).add(new V(Math.sin(a) * 5, 0, Math.cos(a) * 6));
        dummy.scale.set(1.6, 1.6, 4.6);
        dummy.lookAt(arc(t + 0.01));
      } else {
        const r = 6 + t * (14 + (i % 13));
        dummy.position.copy(offset(impact, Math.sin(a) * r, (10 + (i % 7)) * 4 * t * (1 - t), Math.cos(a) * r));
        dummy.scale.setScalar(1.3 + 1.3 * Math.sin(t * Math.PI));
      }
      dummy.updateMatrix();
      beads.setMatrixAt(i, dummy.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
  };
  return { root, impact, update };
}

import * as T from "three";
import type { Point } from "../accepted-h/fishBehavior";
import type { PondLife } from "./PondLife";
import { seat } from "./gardens";
import { pos, V } from "./ink";

function spray(garden: T.Group) {
  const root = new T.Group();
  garden.add(root);
  const rings = [0, 1, 2].map((i) => {
    const circle = new T.Mesh(
      new T.RingGeometry(0.976 - i * 0.008, 1, 64),
      new T.MeshBasicMaterial({ color: 0xfff8cf, transparent: true, depthWrite: false, side: T.DoubleSide }),
    );
    circle.rotation.x = -Math.PI * 0.5;
    root.add(circle);
    return circle;
  });
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ color: 0xdcffff }),
    17,
  );
  drops.frustumCulled = false;
  root.add(drops);
  const dummy = new T.Object3D();
  let age = 2;
  return {
    burst(p: T.Vector3, size: number) {
      age = 0;
      root.position.set(p.x, 3.2, p.z);
      root.scale.setScalar(size);
    },
    tick(dt: number, still: boolean) {
      age = still ? 2 : age + dt;
      root.visible = age < 1.36;
      if (!root.visible) return;
      rings.forEach((ring, i) => {
        const u = T.MathUtils.clamp(age - i * 0.17, 0, 1);
        ring.scale.setScalar(9 + 151 * (1 - (1 - u) ** 2));
        ring.material.opacity = (1 - u) * 0.97;
      });
      drops.visible = age < 0.68;
      if (!drops.visible) return;
      for (let i = 0; i < drops.count; i++) {
        const a = i * 2.39996;
        const u = Math.min(1, age / (0.39 + 0.07 * (i % 5)));
        const r = 9 + u * (58 + (i % 4) * 17);
        const h = 29 + ((i * 17) % 58);
        const size = (2.8 + (i % 3)) * (1 - u ** 4);
        dummy.position.set(Math.cos(a) * r, 4 * h * u * (1 - u), Math.sin(a) * r);
        dummy.rotation.set(0, -a, -0.38 * (1 - 2 * u), "YXZ");
        dummy.scale.set(size, size * (1.1 + 1.4 * Math.abs(1 - 2 * u)), size);
        dummy.updateMatrix();
        drops.setMatrixAt(i, dummy.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}

// A short, pooled response to a successful feed. Keep the school and its
// physics running while one swimmer breaks the surface.
export function pondMotion(garden: T.Group, life: PondLife) {
  const shape = new T.Shape();
  shape.moveTo(0, -1);
  shape.bezierCurveTo(2.18, 0.67, 0.44, 1.43, 0, 0.48);
  shape.bezierCurveTo(-0.44, 1.43, -2.18, 0.67, 0, -1);
  const heart = new T.ShapeGeometry(shape);
  const hearts = [0xff5250, 0xffdfa2, 0xff9a91].map((color) => {
    const o = new T.Mesh(
      heart,
      new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }),
    );
    garden.add(o);
    return o;
  });
  const snacks = spray(garden),
    takeoff = spray(garden),
    landing = spray(garden);
  let lastFeed = -10,
    hello = -10,
    leaper = -1;
  let above = false;
  return {
    greet() {
      hello = life.elapsed;
    },
    feed(p: Point, still: boolean) {
      if (still) return;
      snacks.burst(pos(p.x, p.y), 0.55);
      if (life.elapsed - lastFeed < 2.8) return;
      lastFeed = life.elapsed;
      let best = Infinity;
      life.fish.forEach((f, i) => {
        const { x, y } = f.position;
        const score =
          Math.hypot(x - p.x, y - p.y) +
          0.72 * Math.hypot(x - 724, y - 543) +
          85 * Math.abs(Math.sin(f.view.rotation));
        if (score < best) {
          best = score;
          leaper = i;
        }
      });
    },
    leap(index: number, still: boolean) {
      if (index !== leaper || still) return 0;
      return T.MathUtils.clamp((life.elapsed - lastFeed - 0.24) / 1.02, 0, 1);
    },
    cross(i: number, p: T.Vector3) {
      if (i !== leaper || p.y > 0 === above) return;
      above = !above;
      (above ? takeoff : landing).burst(p, above ? 0.75 : 1.12);
      life.waves.injectAt(p.x + 724, p.z / 1.12 + 543, above ? 4 : 7);
    },
    update(dt: number, camera: T.Camera, moon: boolean, still: boolean) {
      if (still) {
        leaper = -1;
        above = false;
      }
      snacks.tick(dt, still);
      takeoff.tick(dt, still);
      landing.tick(dt, still);
      const age = life.elapsed - hello;
      hearts.forEach((o, i) => {
        const u = still ? age / 1.1 : (age - i * 0.18) / 1.21;
        o.visible = u >= 0 && u < 1 && (!still || i === 0);
        if (!o.visible) return;
        o.quaternion.copy(camera.quaternion);
        const side = moon ? -1 : 1;
        const travel = still ? 0.3 : u;
        o.position
          .copy(seat(moon))
          .add(new V(side * (123 + i * 28 + 13 * Math.sin(travel * 5 + i)), 229 + travel * 109 - i * 17, 84));
        o.scale.setScalar(
          (i === 0 ? 24 : 14) * (still ? 1 : Math.min(1, u * 7) + 0.2 * Math.sin(u * 15) * Math.exp(-u * 3)),
        );
        o.material.opacity = still ? 1 : 1 - T.MathUtils.smoothstep(u, 0.6, 1);
      });
      const t = Math.min(age, life.elapsed - lastFeed - 0.24);
      return still || t < 0 || t > 1.45
        ? 0
        : T.MathUtils.smoothstep(t, 0, 0.26) *
            (1 - T.MathUtils.smoothstep(t, 0.86, 1.45)) *
            (0.81 - 0.19 * Math.cos(t * 14));
    },
  };
}

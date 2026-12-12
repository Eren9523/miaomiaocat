import * as T from "three";
import { Ink, V, tau, tint, offset, pos } from "./ink";
import type { PondLife } from "./PondLife";
import { seat } from "./gardens";

function pivot(scene: T.Object3D, name: string, p?: T.Vector3) {
  const object = scene.getObjectByName("Jiangnan" + name)!;
  const joint = new T.Group();
  joint.position.copy(p ?? new T.Box3().setFromObject(object).getCenter(new V()));
  scene.add(joint);
  joint.attach(object);
  return joint;
}
export function kitten(scene: T.Group) {
  const eyes = ["EyeL", "EyeR"].map((n) => pivot(scene, n));
  const head = pivot(scene, "Head", new V(0, 0.63, 0.067));
  eyes.forEach((o) => head.attach(o));
  const face = new Ink();
  for (const s of [-1, 1]) {
    const highlight = new Ink();
    highlight.oval(new V(-0.003, 0.009, 0.012), 0.006, 0.007, 0.005, "#fffbeb", true);
    eyes[s < 0 ? 0 : 1].add(highlight.object());
    const mouth = [
      new V(0, 0.048, 0.194),
      new V(0.009 * s, 0.038, 0.195),
      new V(0.022 * s, 0.036, 0.194),
      new V(0.032 * s, 0.044, 0.191),
    ];
    for (let k = 0; k < 3; k++) face.line(mouth[k], mouth[k + 1], 0.0038, "#583622");
    for (let i = 0; i < 2; i++) {
      const a = new V(0.125 * s, 0.031 - 0.026 * i, 0.138),
        b = new V(0.247 * s, 0.036 - 0.045 * i, 0.152);
      face.line(a, b, 0.003, "#77513c");
    }
  }
  // The fish insignia follows the curved crown, including during head turns.
  const stitch = (x: number, y: number) => new V(x, 0.242 + y, 0.151 - y * 0.61 - x * x * 2.5);
  const outline = [
    [-0.051, 0],
    [-0.033, 0.018],
    [-0.012, 0.021],
    [0.011, 0.014],
    [0.031, 0],
    [0.011, -0.014],
    [-0.009, -0.019],
    [-0.031, -0.014],
    [-0.051, 0],
  ];
  const fishMark = (a: number[][]) => {
    for (let i = 1; i < a.length; i++)
      face.line(stitch(a[i - 1][0], a[i - 1][1]), stitch(a[i][0], a[i][1]), 0.0038, "#623e26");
  };
  fishMark(outline);
  fishMark([
    [0.031, 0],
    [0.051, 0.016],
    [0.051, -0.014],
    [0.031, 0],
  ]);
  face.oval(stitch(-0.029, 0.003), 0.004, 0.004, 0.004, "#563624");
  head.add(face.object());
  const pawA = pivot(scene, "PawA", new V(0.133, 0.541, 0.052));
  const pawB = pivot(scene, "PawB", new V(-0.133, 0.541, 0.052));
  const tail = pivot(scene, "Tail", new V(0, 0.35, -0.07));
  scene.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.material.roughness = 0.87;
      o.material.metalness = 0;
      // Pigment follows the actual brim. A free-standing ring would separate
      // from this asymmetric mesh at grazing angles.
      if (o.material.name === "#ebba71") {
        const straw = o.material as T.MeshStandardMaterial;
        straw.onBeforeCompile = (shader) => {
          shader.vertexShader =
            "varying vec3 crown;\n" +
            shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n crown=position;");
          shader.fragmentShader =
            "varying vec3 crown;\n" +
            shader.fragmentShader.replace(
              "#include <color_fragment>",
              `
            #include <color_fragment>
            float h=crown.y-.006*sin(crown.x*14.)+.023*crown.z;
            float band=1.-smoothstep(.003,.007,min(abs(h-.822),abs(h-.783)));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.083,.025),band*.9);
          `,
            );
        };
      }
    }
  });

  scene.scale.setScalar(315);
  head.rotation.x = -0.78;
  let gaze = 0;
  return (life: PondLife, dt: number, tilt: number, moon: boolean) => {
    scene.position.copy(seat(moon));
    scene.rotation.y = moon ? -0.32 : 0.32;
    const arm = moon ? pawB : pawA;
    (moon ? pawA : pawB).rotation.x = -0.21;
    const t = life.elapsed;
    if (!life.fish[gaze] || Math.floor(t / 7) !== Math.floor((t - dt) / 7))
      gaze = (gaze + 1) % life.fish.length;
    const p = life.foods[0]?.position ?? life.fish[gaze].position;
    const v = pos(p.x, p.y).sub(scene.position);
    const yaw = T.MathUtils.clamp(Math.atan2(v.x, Math.max(220, v.z)) - scene.rotation.y, -0.24, 0.24);
    head.rotation.y = T.MathUtils.damp(head.rotation.y, yaw, 2, dt);
    arm.rotation.x = T.MathUtils.damp(
      arm.rotation.x,
      life.foods.length ? -1.12 : -0.42 + 0.16 * Math.sin(t * 1.1),
      5,
      dt,
    );
    head.rotation.x = -0.805 + 0.465 * tilt + 0.035 * Math.sin(t * 1.54) + (life.foods.length ? 0.16 : 0);
    head.rotation.z = 0.062 * Math.sin(t * 0.83);
    head.position.y = 0.63 + 0.004 * Math.sin(t * 2.4);
    tail.rotation.y = 0.46 * Math.sin(t * 1.81) + 0.13 * Math.sin(t * 3);
    const blink = 1 - 0.91 * Math.exp(-(((t % 4.3) - 3.6) ** 2) / 0.006);
    eyes.forEach((o) => (o.scale.y = blink));
  };
}

function koiBody(id: number) {
  const ink = new Ink();
  const vermilion = ["#f12f07", "#d92d0f", "#ff9e09", "#3e6060", "#ec5e29", "#d43517", "#ed8e32"][id % 7];
  const pearl = "#fff9eb",
    black = "#132426";
  const red = tint(vermilion),
    white = tint(pearl),
    dark = tint(black);
  // Longitudinal stations from snout through caudal peduncle.
  const breadth = [
    0.009, 0.056, 0.081, 0.094, 0.1, 0.105, 0.104, 0.1, 0.094, 0.086, 0.078, 0.069, 0.058, 0.049, 0.039, 0.028,
    0.024, 0.024, 0.017,
  ];
  const sections = 28;
  const rings = breadth.map((width, i) =>
    Array.from({ length: sections }, (_, j) => {
      const a = (j * tau) / sections,
        u = i / (breadth.length - 1),
        s = Math.sin(a),
        c = Math.cos(a);
      const p = new V(0.455 - u * 0.754, width * c * 1.04, width * s);
      const wav = u * 21 + id * 2.3 + s * 1.8 + 0.56 * Math.sin(29 * u + 4 * a + id) + 0.3 * Math.sin(a * 9);
      const mask = Math.sin(wav) + 0.12 * Math.cos(7 * a) + 0.43 * c;
      const calico = id === 1 || id === 5 || id === 3;
      const gold = id === 2 || id === 6;
      const core = gold
        ? red.clone().lerp(white, 0.055 + 0.16 * (1 - c))
        : calico && Math.sin(wav * 0.78 + 2.2) > 0.53
          ? dark.clone()
          : mask > 0.28
            ? red.clone()
            : white.clone();
      core.multiplyScalar(0.85 + 0.14 * c + 0.12 * Math.sin(j * 3 + i * 1.8));
      if (c > 0.82) core.lerp(white, 0.13);
      if (i <= 1) core.lerp(white, 0.4);
      return { p, core };
    }),
  );
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < sections; j++) {
      const k = (j + 1) % sections;
      const a = rings[i - 1][j],
        b = rings[i][j],
        c = rings[i][k],
        d = rings[i - 1][k];
      ink.quad(a.p, b.p, c.p, d.p, a.core, b.core, c.core, d.core);
    }
  for (const s of [-1, 1]) {
    const eye = new V(0.359, 0.036, 0.071 * s);
    ink.oval(eye, 0.021, 0.019, 0.015, "#ffca77");
    ink.oval(offset(eye, 0.005, 0.006, 0.006 * s), 0.014, 0.014, 0.012, "#192e31", true);
    ink.oval(offset(eye, 0.009, 0.017, 0.009 * s), 0.006, 0.006, 0.006, "#ffffff");
    const snout = new V(0.447, 0, 0.022 * s);
    ink.line(snout, offset(snout, -0.038, -0.011, s * 0.049), 0.003, "#ffcc99");
    // Paired fins and two lobes of the tail carry individual tapered rays.
    for (const pair of [0, 1, 2]) {
      const root = [new V(0.246, 0, 0.079 * s), new V(-0.039, -0.01, 0.047 * s), new V(-0.267, 0, 0.002 * s)][
        pair
      ];
      const tip = (u: number) => {
        const f = Math.sin(u * Math.PI);
        return pair === 2
          ? new V(-0.411 - u * 0.12 - f * 0.034, 0.012 * f + 0.013 * s * u, s * (0.123 * u + 0.01))
          : offset(
              root,
              (-0.045 - u * 0.11 - f * 0.04) * (pair ? 0.71 : 1),
              0.017 * f - 0.024,
              s * (0.1 * f + 0.052 - 0.03 * u) * (pair ? 0.6 : 1),
            );
      };
      for (let k = 0; k < 10; k++) {
        ink.triangle(
          root,
          tip(k * 0.1),
          tip((k + 1) * 0.1),
          red.clone().lerp(white, 0.33),
          k % 2 ? pearl : "#ffd8b1",
        );
      }
    }
  }
  ink.triangle(
    new V(0.18, 0.096, 0),
    new V(-0.066, 0.145, 0.016),
    new V(-0.14, 0.05, 0),
    vermilion,
    pearl,
    pearl,
  );
  const mesh = ink.object();
  mesh.geometry.computeBoundingSphere();
  const rest = mesh.geometry.getAttribute("position").clone();
  const verts = mesh.geometry.getAttribute("position");
  const shadow = new T.Mesh(
    new T.SphereGeometry(1, 16, 8),
    new T.MeshBasicMaterial({ color: 0x15584e, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  return { mesh, shadow, rest, verts };
}
export function school(under: T.Scene, life: PondLife) {
  const koi = life.fish.map((_, i) => koiBody(i));
  koi.forEach((k) => under.add(k.mesh, k.shadow));
  const phase = koi.map((_, i) => i * 1.9);
  return (dt: number) => {
    life.fish.forEach((f, i) => {
      const { mesh, verts, rest, shadow } = koi[i];
      const heading = f.view.rotation;
      const speed = Math.hypot(f.velocity.x, f.velocity.y);
      const size = life.lengths[i];
      phase[i] += dt * (3.2 + 0.052 * speed);
      const bend = 0.043 + Math.min(0.086, speed * 0.00094);
      for (let j = 0; j < verts.count; j++) {
        const x = rest.getX(j),
          z = rest.getZ(j),
          u = 0.455 - x;
        const wave = phase[i] - u * 5.3;
        const dz = bend * Math.sin(wave) * u * u;
        const slope = bend * (2 * u * Math.sin(wave) - 5.3 * u * u * Math.cos(wave));
        verts.setXYZ(j, x + slope * z, rest.getY(j) + f.peckAmount * x * 0.14, z + dz);
      }
      verts.needsUpdate = true;
      const y = -28 + Math.sin(life.elapsed * 1.7 + i) * 6 + f.peckAmount * 16;
      mesh.position.copy(pos(f.position.x, f.position.y, y));
      mesh.scale.set(size, size * 1.04, size * 1.09);
      mesh.rotation.set(0, -Math.atan2(Math.sin(heading) * 1.12, Math.cos(heading)), 0);
      shadow.position.copy(mesh.position).add(new V(9, -36, 9));
      shadow.rotation.copy(mesh.rotation);
      shadow.scale.set(size * 0.413, 0.8, size * 0.091);
    });
  };
}

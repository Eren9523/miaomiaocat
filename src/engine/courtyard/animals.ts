import * as T from "three";
import { Ink, V, tau, tint, offset, pos } from "./ink";
import type { PondLife } from "./PondLife";
import type { pondMotion } from "./motion";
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
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\n crown=position;",
            );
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

  scene.scale.setScalar(345);
  head.rotation.x = -0.78;
  let gaze = 0;
  return (life: PondLife, dt: number, tilt: number, moon: boolean, joy = 0) => {
    scene.position.copy(seat(moon));
    scene.position.y += joy * 10;
    scene.rotation.y = (moon ? -0.32 : 0.32) * (1 - 0.74 * joy);
    const arm = moon ? pawB : pawA;
    (moon ? pawA : pawB).rotation.set(-0.21, 0, 0);
    arm.rotation.z = (moon ? -1 : 1) * 0.64 * joy;
    const t = life.elapsed;
    if (!life.fish[gaze] || Math.floor(t / 7) !== Math.floor((t - dt) / 7))
      gaze = (gaze + 1) % life.fish.length;
    const p = life.foods[0]?.position ?? life.fish[gaze].position;
    const v = pos(p.x, p.y).sub(scene.position);
    const yaw = T.MathUtils.clamp(Math.atan2(v.x, Math.max(220, v.z)) - scene.rotation.y, -0.24, 0.24);
    head.rotation.y = T.MathUtils.damp(head.rotation.y, yaw, 2, dt);
    arm.rotation.x = T.MathUtils.damp(
      arm.rotation.x,
      (life.foods.length ? -1.12 : -0.42 + 0.16 * Math.sin(t * 1.1)) - joy * (life.foods.length ? 0.86 : 1.6),
      5,
      dt,
    );
    head.rotation.x = -0.776 + 0.593 * tilt + 0.035 * Math.sin(t * 1.54) + (life.foods.length ? 0.16 : 0);
    head.rotation.z = 0.062 * Math.sin(t * 0.83) + (moon ? -1 : 1) * joy * 0.22;
    head.position.y = 0.63 + 0.004 * Math.sin(t * 2.4);
    tail.rotation.y = 0.46 * Math.sin(t * 1.81) + 0.13 * Math.sin(t * 3) + joy * Math.sin(t * 14) * 0.4;
    const blink = 1 - 0.91 * Math.exp(-(((t % 4.3) - 3.6) ** 2) / 0.006);
    eyes.forEach((o) => (o.scale.y = blink * (1 - 0.87 * T.MathUtils.smoothstep(joy, 0.49, 0.89))));
  };
}

function koiBody(id: number) {
  const ink = new Ink();
  const vermilion = ["#f12f07", "#d92d0f", "#ff9e09", "#3e6060", "#ec5e29", "#d43517", "#ed8e32"][id % 7];
  const pearl = "#fff9eb";
  const red = tint(vermilion),
    white = tint(pearl);
  const calico = id === 1 || id === 5 || id === 3;
  const gold = id === 2 || id === 6;
  // Longitudinal stations from snout through caudal peduncle.
  const breadth = [
    0.009, 0.056, 0.081, 0.094, 0.1, 0.105, 0.104, 0.1, 0.094, 0.086, 0.078, 0.069, 0.058, 0.049, 0.039,
    0.028, 0.024, 0.024, 0.017,
  ];
  const sections = 28;
  const rings = breadth.map((width, i) =>
    Array.from({ length: sections }, (_, j) => {
      const a = (j * tau) / sections,
        u = i / (breadth.length - 1),
        s = Math.sin(a),
        c = Math.cos(a);
      const p = new V(0.455 - u * 0.754, width * c * 1.04, width * s);
      return p;
    }),
  );
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < sections; j++) {
      const k = (j + 1) % sections;
      const a = rings[i - 1][j],
        b = rings[i][j],
        c = rings[i][k],
        d = rings[i - 1][k];
      ink.quad(a, b, c, d, pearl);
    }
  for (const s of [-1, 1]) {
    const eye = new V(0.357, 0.041, 0.07 * s);
    ink.oval(eye, 0.024, 0.023, 0.019, "#ffca77");
    ink.oval(offset(eye, 0.006, 0.008, 0.009 * s), 0.018, 0.018, 0.015, "#192e31", true);
    ink.oval(offset(eye, 0.012, 0.021, 0.016 * s), 0.007, 0.007, 0.007, "#ffffff");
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
          ? new V(-0.411 - u * 0.12 - f * 0.034, 0.012 * f + 0.013 * s * u, s * (0.15 * u + 0.008))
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
          red.clone().lerp(white, 0.06),
          red.clone().lerp(white, k % 2 ? 0.68 : 0.32),
        );
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    const crest = (a: number) =>
      new V(0.215 - 0.41 * a, 0.075 + 0.064 * Math.sin(Math.PI * a) ** 0.68, 0.008 * Math.sin(5 * a));
    ink.triangle(new V(0.04, 0.077, 0), crest(i / 9), crest((i + 1) / 9), vermilion, "#ffdba9", pearl);
  }
  const mesh = ink.object();
  mesh.geometry.computeBoundingSphere();
  const rest = mesh.geometry.getAttribute("position").clone();
  const verts = mesh.geometry.getAttribute("position");
  // Sample the pattern in the resting body, so the patches bend with the fish.
  // Ink emits two triangles (six vertices) per body panel, followed by eyes and fins.
  const body = new Float32Array(rest.count * 4);
  for (let i = 0; i < (rings.length - 1) * sections * 6; i++) {
    body.set([rest.getX(i), rest.getY(i), rest.getZ(i), 1], i * 4);
  }
  mesh.geometry.setAttribute("skin", new T.BufferAttribute(body, 4));
  const paint = mesh.material.onBeforeCompile;
  mesh.material.onBeforeCompile = function (shader, renderer) {
    paint.call(this, shader, renderer);
    shader.uniforms.koiRed = { value: red };
    shader.uniforms.koiSeed = { value: id * 2.31 };
    shader.uniforms.calico = { value: Number(calico) };
    shader.uniforms.gold = { value: Number(gold) };
    shader.vertexShader =
      "attribute vec4 skin; varying vec4 patchCoord;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\npatchCoord=skin;");
    shader.fragmentShader =
      "varying vec4 patchCoord; uniform vec3 koiRed; uniform float koiSeed, calico, gold;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        #include <color_fragment>
        if (patchCoord.w>.5) {
          vec3 p=patchCoord.xyz;
          float wiggle=sin(34.*p.z+19.*p.x+koiSeed)+.28*sin(78.*p.z-53.*p.x);
          float field=sin(24.*p.x+koiSeed+wiggle)+3.8*p.y+.23*cos(p.z*43.+p.x*34.);
          float spot=sin(p.x*31.+3.*p.z+koiSeed*1.7+.59*wiggle)-.43*sin(33.*p.z+29.*p.y);
          float red=mix(smoothstep(.17,.38,field),1.,gold);
          vec3 pigment=mix(vec3(1.,.934,.8),koiRed,red);
          pigment=mix(pigment,vec3(.012,.027,.048),calico*smoothstep(.69,.9,spot));
          float sheen=smoothstep(.078,.111,p.y)*(.09+.07*sin(p.x*35.));
          diffuseColor.rgb=pigment*(.94+.8*p.y)+vec3(.95,.8,.62)*sheen;
        }
      `,
      );
  };
  const shadow = new T.Mesh(
    new T.SphereGeometry(1, 16, 8),
    new T.MeshBasicMaterial({ color: 0x15584e, transparent: true, opacity: 0.33, depthWrite: false }),
  );
  return { mesh, shadow, rest, verts };
}
export function school(
  under: T.Scene,
  garden: T.Group,
  life: PondLife,
  motion: ReturnType<typeof pondMotion>,
) {
  const koi = life.fish.map((_, i) => koiBody(i));
  koi.forEach((k) => under.add(k.mesh, k.shadow));
  // Reuse the same deformed geometry across the refraction and airborne passes.
  const air = koi.map(({ mesh }) => {
    mesh.material.userData.koi = true;
    const twin = mesh.clone();
    twin.visible = false;
    twin.castShadow = false;
    garden.add(twin);
    return twin;
  });
  const phase = koi.map((_, i) => i * 1.9);
  return (dt: number, still: boolean) => {
    life.fish.forEach((f, i) => {
      const { mesh, verts, rest, shadow } = koi[i];
      const u = motion.leap(i, still);
      const flying = u > 0 && u < 1;
      const arc = 4 * u * (1 - u);
      const heading = f.view.rotation;
      const speed = Math.hypot(f.velocity.x, f.velocity.y);
      const size = life.lengths[i] * 1.16;
      phase[i] += dt * (3.2 + 0.052 * speed + 10 * arc);
      const bend = 0.043 + Math.min(0.086, speed * 0.00094);
      for (let j = 0; j < verts.count; j++) {
        const x = rest.getX(j),
          z = rest.getZ(j),
          u = 0.455 - x;
        const wave = phase[i] - u * 5.3;
        const dz = bend * Math.sin(wave) * u * u;
        const slope = bend * (2 * u * Math.sin(wave) - 5.3 * u * u * Math.cos(wave));
        verts.setXYZ(j, x + slope * z, rest.getY(j) + f.peckAmount * x * 0.14 - arc * x * x * 0.46, z + dz);
      }
      verts.needsUpdate = true;
      const y = -28 + Math.sin(life.elapsed * 1.7 + i) * 6 + f.peckAmount * 16 + 155 * arc;
      mesh.position.copy(pos(f.position.x, f.position.y, y));
      mesh.scale.set(size, size * 1.12, size * 1.14);
      const yaw = -Math.atan2(Math.sin(heading) * 1.12, Math.cos(heading));
      const pitch = flying ? Math.atan2(435 * (1 - 2 * u), 164) * Math.min(1, arc * 4) : 0;
      mesh.rotation.set(0, yaw, pitch, "YXZ");
      const twin = air[i];
      twin.visible = flying;
      if (flying) {
        const surge = 47 * Math.sin((u - 0.5) * Math.PI) * Math.min(1, arc * 2.8);
        mesh.position.x += Math.cos(yaw) * surge;
        mesh.position.z -= Math.sin(yaw) * surge;
        twin.position.copy(mesh.position);
        twin.rotation.copy(mesh.rotation);
        twin.scale.copy(mesh.scale);
      }
      mesh.visible = y < 0.54 * size * Math.abs(Math.sin(pitch)) + 0.13 * size;
      motion.cross(i, mesh.position);
      shadow.position.set(mesh.position.x + 9 + arc * 32, -64, mesh.position.z + 9);
      shadow.rotation.set(0, yaw, 0);
      shadow.material.opacity = 0.33 - 0.2 * arc;
      shadow.scale.set(size * 0.413, 0.8, size * 0.091);
    });
  };
}

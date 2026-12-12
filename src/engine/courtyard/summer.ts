import * as T from "three";
import type { Daylight } from "./light";
import { Ink, offset, seeded, tau, V } from "./ink";

// The sky is a dome at infinity. Cloud banks and ridge lines have their own
// silhouettes in 3D so that the garden can be viewed from either side.
function heavens(time: Daylight) {
  const sky = new T.Mesh(
    new T.SphereGeometry(10300, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: time.uniforms,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
        void main() {
          dir = position;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.);
        }`,
      fragmentShader: `varying vec3 dir; uniform vec2 tone; uniform float clock;
        void main(){
          vec3 v=normalize(dir);
          float sky=smoothstep(-.033,.21,v.y);
          vec3 c=mix(vec3(.71,.932,.863),vec3(.061,.374,.83),sky);
          float glow=pow(max(0.,dot(v, normalize(vec3(-.40,.25,-1.)))),9.);
          c=c*(1.-smoothstep(.25,.8,v.y)*.23)+vec3(.095,.055,.017)*glow;
          vec2 sphere=vec2(atan(v.x,-v.z),asin(v.y));
          vec3 dusk=mix(vec3(1.,.483,.201),vec3(.939,.276,.314),smoothstep(.02,.166,v.y));
          dusk=mix(dusk,vec3(.128,.235,.577),smoothstep(.109,.289,v.y));
          c=mix(c,dusk,tone.x);
          vec3 midnight=mix(vec3(.18,.177,.5),vec3(.012,.026,.144),smoothstep(.02,.24,v.y));
          midnight=mix(midnight,vec3(.004,.006,.046),smoothstep(.18,.62,v.y));
          vec2 tile=sphere*39.;
          float id=fract(sin(dot(floor(tile),vec2(74.73,25.8)))*2131.43);
          vec2 xy=abs(fract(tile)-.5-.35*sin(vec2(id*21.,id*53.)));
          float star=(1.-smoothstep(.004,.087,length(xy)))*step(.69,id);
          star+=step(.966,id)*(1.-smoothstep(.014,.229,min(xy.x*5.+xy.y,xy.x+xy.y*5.)));
          c=mix(c,midnight+star*(.67+.33*sin(clock*2.5+75.*id))*vec3(.93,.92,.85),tone.y);
          vec2 delta=sphere-vec2(.225,.141+.011*tone.y);
          float radius=length(delta);
          float disc=1.-smoothstep(.039,.041,radius);
          disc*=mix(1.,smoothstep(.030,.032,length(delta-vec2(.014,.013))),tone.y);
          vec3 beam=mix(vec3(1.,.51,.124),vec3(.21,.4,1.),tone.y);
          c+=beam*(tone.x+tone.y)*(.44*exp(-radius*15.)+.075*exp(-abs(radius-.054)*85.));
          c=mix(c,vec3(1.,.97,.758),disc*(tone.x+tone.y));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -8;
  const vapor = new Ink();
  const rng = seeded(8477);
  for (let i = 0; i < 9; i++) {
    const angle = (i - 4.25) * 0.358;
    const origin = new V(Math.sin(angle) * 7520, 551 + rng() * 338, -Math.cos(angle) * 7520);
    const base = (242 + rng() * 318) * (i === 5 ? 0.54 : 1);
    if (i === 5) origin.y -= 260;
    for (let j = -5; j <= 5; j++) {
      const center = 1 - Math.abs(j) * 0.17;
      const r = base * (0.43 + center * rng() * 1.49);
      const p = offset(origin, j * 202 * Math.cos(angle), r * 0.34, j * 202 * Math.sin(angle));
      vapor.oval(p, r * 1.26, r * 0.93, r, "#fff3d4", true);
      vapor.oval(offset(p, 25, -r * 0.28, 50), r * 1.49, r * 0.37, r * 1.12, "#ffedcf", true);
    }
  }
  const clouds = new T.Mesh(
    vapor.geometry(),
    new T.ShaderMaterial({
      uniforms: time.uniforms,
      vertexShader: `varying vec3 norm;varying float height;
    void main(){norm=normal;height=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec2 tone; varying vec3 norm; varying float height;
    void main(){
      float m=dot(normalize(norm),normalize(vec3(-.55,1.,.43)));
      vec3 col=mix(vec3(.658,.803,.89),vec3(1.,.713,.534),smoothstep(-.15,.18,m));
      col=mix(col,vec3(1.,.84,.581),smoothstep(.28,.49,m));
      col=mix(vec3(.74,.915,.886),col,smoothstep(260.,820.,height));
      col=mix(col,mix(vec3(.74,.235,.26),vec3(1.,.716,.344),smoothstep(-.14,.77,m)),tone.x);
      col=mix(col,mix(vec3(.031,.036,.149),vec3(.19,.223,.517),smoothstep(-.3,.88,m)),tone.y);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  const hills = new Ink();
  for (let j = 0; j < 3; j++) {
    const n = 166;
    const at = (i: number, low: boolean) => {
      const a = (i / n - 0.5) * 3.9;
      const r = 4920 - 954 * j;
      const h =
        216 +
        (2 - j) * 67 +
        93 * Math.sin(9 * a + 2 * j) +
        53 * Math.sin(18 * a + j) +
        27 * Math.cos(37 * a) +
        rng() * 25;
      return new V(Math.sin(a) * r, low ? -330 : h, -Math.cos(a) * r);
    };
    let last = at(0, false);
    for (let k = 1; k <= n; k++) {
      const pt = at(k, false);
      const col = ["#a5d6cd", "#79bec0", "#57999e"][j];
      hills.quad(last, pt, at(k, true), at(k - 1, true), col, col, "#b4dbba", "#b4dbba");
      last = pt;
    }
  }
  const ridge = new T.Mesh(
    hills.geometry(),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
  );
  return { sky, clouds, ridge };
}

// Overlapping scallops in the crown group the leaves into sunlit and cool masses.
function canopy(g: Ink, p: T.Vector3, r: number, rand: () => number, kind = 0) {
  const colors = [
    ["#216856", "#379560", "#63b562", "#a2d760"],
    ["#194f50", "#226c54", "#3e9c6a", "#72b864"],
  ][kind];
  g.oval(p, r * 0.92, r * 0.73, r * 0.89, colors[0], true);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const h = (i / 18) * 0.97 - 0.28;
    const d = r * (0.73 - 0.55 * Math.max(h, 0));
    const q = offset(p, Math.sin(a) * d, h * r, Math.cos(a) * d);
    const radius = (0.29 + rand() * 0.22) * r;
    const color = (h > 0.17 ? 2 : h > -0.14 ? 1 : 0) + (Math.sin(a) < -0.28 ? 1 : 0);
    g.oval(q, radius, radius * (0.72 + 0.24 * rand()), radius, colors[color], true);
    if (r > 110) {
      for (let k = 0; k < 5; k++) {
        const phi = rand() * tau;
        const o = offset(
          q,
          Math.cos(phi) * radius * 0.76,
          radius * (0.28 + 0.3 * rand()),
          Math.sin(phi) * radius * 0.73,
        );
        const size = radius * (0.13 + 0.12 * rand());
        g.oval(o, size * 1.22, size * 0.84, size, colors[Math.min(3, color + 1)]);
      }
    }
  }
}
function tree(g: Ink, x: number, z: number, r: number, kind: number, rand: () => number) {
  const foot = new V(x, 0, z);
  const elbow = offset(foot, -r * 0.16, r * 0.85, 0);
  g.line(foot, elbow, r * 0.154, "#6c4333");
  g.line(elbow, offset(elbow, r * 0.32, r * 0.95, 0), r * 0.113, "#744b35");
  for (const s of [-1, 1]) {
    const joint = offset(elbow, s * r * 0.46, r * 0.44, r * s * 0.14);
    const tip = offset(joint, s * r * 0.18, r * 0.43, 0);
    g.line(elbow, joint, r * 0.085, "#583b32");
    g.line(joint, tip, r * 0.067, "#694231");
    canopy(g, tip, r * 0.65, rand, kind);
  }
  canopy(g, offset(elbow, r * 0.19, r * 1.49, -r * 0.18), r, rand, kind);
}
// Hipped roofs share the same sweeping profile, with a short ridge for the tower.
function roof(g: Ink, center: T.Vector3, half: number, depth: number, rise: number, ridge: number) {
  const point = (side: number, u: number, v: number) => {
    const x = (u * 2 - 1) * (ridge + v * (half - ridge));
    const h = rise * ((1 - v) ** 2 + (2 * u - 1) ** 6 * (0.18 + 0.19 * v));
    return offset(center, x, h, side * depth * v);
  };
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const v = j / 3,
        end = (j + 1) / 3;
      for (let i = 0; i < 8; i++) {
        const l = i / 8,
          r = (i + 1) / 8;
        const a = point(s, l, v),
          b = point(s, r, v),
          c = point(s, r, end),
          d = point(s, l, end);
        g.quad(a, b, c, d, "#374e60", "#374e60", "#597681", "#597681");
        if (j === 2) g.quad(d, c, offset(c, 0, -12, 0), offset(d, 0, -12, 0), "#203847");
      }
      const edge = s > 0 ? 1 : 0;
      const a = point(-1, edge, v),
        b = point(1, edge, v),
        c = point(1, edge, end),
        d = point(-1, edge, end);
      g.quad(a, b, c, d, "#304655");
      for (const sign of [-1, 1]) g.line(point(sign, edge, v), point(sign, edge, end), 4, "#233b4b");
    }
  }
  for (let i = 0; i < 8; i++) g.line(point(1, i / 8, 0), point(1, (i + 1) / 8, 0), 5, "#284653");
}
function village(g: Ink, rand: () => number) {
  for (let i = 0; i < 19; i++) {
    const x = (i - 9) * 323 + rand() * 134;
    const z = -1540 - rand() * 570;
    const y = 105 + rand() * 114;
    const w = 200 + rand() * 175;
    const pt = (dx: number, h: number, dz: number) => new V(x + dx, h, z + dz);
    g.box(pt(0, y * 0.44, 0), w, y, 240, "#fff3d9");
    g.box(pt(0, y * 0.42, 124), w, 12, 12, "#94603f");
    for (const s of [-1, 1]) {
      g.box(pt(s * w * 0.23, y * 0.69, 121), w * 0.191, y * 0.26, 6, "#3e5458");
      g.box(pt(s * w * 0.23, y * 0.69, 127), 5, y * 0.26, 4, "#a46347");
    }
    roof(g, pt(0, y * 0.92, 0), w * 0.5 + 28, 149, 72, w * 0.36);
  }
  const center = 442,
    z = -2210;
  for (let n = 0; n < 3; n++) {
    const y = 104 + n * 148;
    const w = 262 - n * 48;
    const p = new V(center, y, z);
    g.box(offset(p, 0, 68, 0), w, 155, w, "#aa3b25");
    g.box(offset(p, 0, 80, 0), w + 6, 64, w + 6, "#283c44");
    g.box(offset(p, 0, 32, 0), w + 45, 17, w + 45, "#933924");
    for (let i = -2; i <= 2; i++) g.box(offset(p, w * i * 0.24, 76, w * 0.52), 11, 83, 16, "#db5d29");
    roof(g, offset(p, 0, 112, 0), w * 0.5 + 74, w * 0.5 + 74, 101, n === 2 ? 8 : 55);
  }
  g.line(new V(center, 601, z), new V(center, 714, z), 6, "#604533");
  for (let i = 0; i < 5; i++) g.oval(new V(center, 632 + i * 13, z), 18 - 2 * i, 6, 18 - 2 * i, "#edbb55");
}

// Two pairs of tapered wings use the same joint at the thorax.
function skimmer(garden: T.Group) {
  const insect = new T.Group();
  const body = new Ink();
  body.oval(new V(0, 0, -5), 2.7, 2.8, 7, "#a62918", true);
  body.line(new V(), new V(0, -1, 21), 1.55, "#d74621");
  for (const s of [-1, 1]) body.oval(new V(s * 1.8, 0.6, -11), 1.8, 2.2, 2.2, "#492727", true);
  const thorax = body.object();
  thorax.castShadow = false;
  insect.add(thorax);
  const wings = [-1, 1].map((s) => {
    const span = new Ink();
    for (const a of [-1, 1]) {
      const tip = new V(26 * s, 0.3, 9 * a - 3);
      span.blade(new V(0, 0, -4), tip, 4.2, 1.2, "#f3cf89", "#fffce5", 0.72);
      span.oval(tip, 1.8, 0.66, 1.2, "#be5128");
    }
    const wing = new T.Mesh(
      span.geometry(),
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      }),
    );
    insect.add(wing);
    return wing;
  });
  garden.add(insect);
  return (t: number, moon: boolean) => {
    // Pause above one pad before making a short dash to the next.
    const u = Math.tanh(2.8 * Math.cos(0.51 * t));
    insect.position.set(
      (moon ? -1 : 1) * (397 + 94 * u + 14 * Math.sin(1.8 * t)),
      61 + 26 * Math.sin(0.85 * t) + 6 * Math.sin(4 * t),
      -43 + 113 * Math.sin(0.5 * t),
    );
    insect.rotation.set(0.12 * Math.cos(t), 0.6 + Math.sin(0.51 * t) * 1.85, 0.19 * Math.sin(1.3 * t));
    wings[0].rotation.z = 0.22 * Math.sin(t * 48) - 0.22;
    wings[1].rotation.z = -wings[0].rotation.z;
  };
}

function swallows() {
  const ink = new Ink();
  for (const s of [-1, 1]) {
    ink.triangle(new V(), new V(s * 18, 10, -3), new V(s * 7, 2, 7), "#335d67");
    ink.triangle(new V(s * 18, 10, -3), new V(s * 28, 4, -7), new V(s * 12, 6, 3), "#335d67");
    ink.triangle(new V(), new V(s * 5, 1, 13), new V(-s * 2, 1, 5), "#335d67");
  }
  const birds = new T.InstancedMesh(
    ink.geometry(),
    new T.MeshBasicMaterial({ color: 0x3c6364, side: T.DoubleSide, fog: false }),
    5,
  );
  birds.frustumCulled = false;
  return birds;
}
export function summerGarden(scene: T.Scene, garden: T.Group, time: Daylight) {
  const { sky, clouds, ridge } = heavens(time);
  const birds = swallows();
  const hover = skimmer(garden);
  const horizon = new T.Group();
  horizon.add(sky, clouds, ridge, birds);
  scene.add(horizon);
  const distant = new Ink(),
    near = new Ink(),
    rand = seeded(92863);
  village(distant, rand);
  for (let i = 0; i < 33; i++) {
    const x = (i - 16) * 142,
      z = -1210 + rand() * 330;
    const r = 52 + rand() * 69;
    if (i % 4 === 0) tree(distant, x, z, r, (i / 4) % 2, rand);
    else canopy(distant, new V(x, 64, z), r, rand, i % 2);
  }
  for (const s of [-1, 1]) {
    tree(near, s * 847, -460, 163, 0, rand);
    tree(near, s * 1025, -806, 178, 0, rand);
    for (let i = 0; i < 9; i++) {
      const a = -1.26 + i * 0.25;
      const x = s * (825 + rand() * 80) * Math.cos(a);
      if (Math.abs(x) < 460 && a < 0) continue;
      canopy(
        near,
        new V(x, 52, (684 + rand() * 104) * Math.sin(a)),
        55 + rand() * 65,
        rand,
        i % 3 === 1 ? 1 : 0,
      );
    }
  }
  // Enclose the lateral views too. These smaller tree groups are visible on a wide lens.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = (1110 + rand() * 340) * s;
      const z = -675 + 193 * i;
      if (i % 3 === 0) tree(distant, x, z, 105 + rand() * 69, 1, rand);
      else canopy(near, new V(x, 83, z), 105 + rand() * 46, rand, i % 2);
    }
  }
  const far = distant.object();
  far.receiveShadow = far.castShadow = false;
  horizon.add(far);
  const edge = near.object();
  edge.receiveShadow = false;
  const spring = { value: 0 };
  const paint = edge.material.onBeforeCompile;
  edge.material.onBeforeCompile = function (shader, renderer) {
    paint.call(this, shader, renderer);
    shader.uniforms.spring = spring;
    shader.fragmentShader =
      "uniform float spring;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec3 leaf=diffuseColor.rgb;
      float bloom = spring*step(leaf.r,leaf.g)*smoothstep(164.,225.,brush.y);
      vec3 blush=mix(vec3(.417,.106,.153),vec3(1.,.486,.502),smoothstep(.08,.5,leaf.g));
      blush=mix(blush,vec3(1.,.812,.691),smoothstep(.5,.75,leaf.g));
      diffuseColor.rgb=mix(leaf,blush,bloom);
    `,
      );
    shader.vertexShader =
      "uniform float breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      transformed.x+=smoothstep(140.,450.,position.y)*sin(breeze+position.z*.006+position.x*.005)*6.;
    `,
      );
    shader.uniforms.breeze = breeze;
  };
  const breeze = { value: 0 };
  garden.add(edge);
  const dummy = new T.Object3D();
  return {
    horizon,
    update(t: number, camera: T.Camera, moon: boolean) {
      spring.value = moon ? 1 : 0;
      breeze.value = t * 0.83;
      const { x, y } = time.tone;
      ridge.material.color.setRGB(1 + x * 0.45 - y * 0.83, 1 - x * 0.39 - y * 0.77, 1 - x * 0.19 - y * 0.49);
      birds.visible = y < 0.58;
      hover(t, moon);
      sky.position.copy(camera.position);
      clouds.position.x = Math.sin(t * 0.018) * 420;
      for (let i = 0; i < birds.count; i++) {
        const u = (0.32 + t * 0.015 + i * 0.026) % 1;
        dummy.position.set(
          (u - 0.5) * 4700,
          636 + Math.sin(i * 5) * 34 + 20 * Math.sin(2 * i + t * 0.67),
          -2180 + 95 * i,
        );
        dummy.rotation.set(0.1, moon ? 0.17 : -0.22, 0.12 * Math.sin(i + t));
        dummy.scale.set(1, 1 + Math.sin(2 * i + t * 4) * 0.62, 1);
        dummy.updateMatrix();
        birds.setMatrixAt(i, dummy.matrix);
      }
      birds.instanceMatrix.needsUpdate = true;
    },
  };
}

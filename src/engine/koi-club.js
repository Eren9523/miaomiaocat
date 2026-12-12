import * as T from "three";

// All GPU resources and events belong to this single visit to the pond.
export function mountClub(host, consumeFood, openWish, fallback) {
  const controller = new AbortController(),
    { signal } = controller;
  const select = (id) => host.querySelector("#" + id),
    canvas = host.querySelector("canvas");
  const listen = (target, event, fn) => target.addEventListener(event, fn, { signal });
  let frame = 0;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-9, 9, 5, -5, 0.1, 120);
  const { sin, cos, PI, sqrt, pow, atan2 } = Math,
    tau = 2 * PI,
    mix = (a, b, t) => a + (b - a) * t;
  let seed = 9604;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ink = "#10102b",
    red = "#ff522b",
    orange = "#ff9a2e",
    cream = "#fffbeb",
    pink = "#ffbbda",
    sun = "#ffdc29";
  const materials = new Map();
  function mat(color, opacity = 1) {
    const id = color + opacity;
    if (!materials.has(id))
      materials.set(
        id,
        new T.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
          side: T.DoubleSide,
          depthWrite: opacity === 1,
        }),
      );
    return materials.get(id);
  }
  function add(p, mesh, x = 0, y = 0, z = 0) {
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  }
  function group(parent, ...args) {
    return add(parent, new T.Group(), ...args);
  }
  function mesh(p, geo, col, ...args) {
    return add(p, new T.Mesh(geo, typeof col === "string" ? mat(col) : col), ...args);
  }
  const sphere = new T.SphereGeometry(1, 28, 16),
    circle = new T.CircleGeometry(1, 48);
  function ell(p, col, x, y, z, a, b, c) {
    const node = mesh(p, sphere, col, x, y, z);
    node.scale.set(a, b, c);
    return node;
  }
  function disc(p, col, x, y, z, a, b = a) {
    const obj = mesh(p, circle, col, x, y, z);
    obj.rotation.x = -PI / 2;
    obj.scale.set(a, b, 1);
    return obj;
  }
  function line(p, pts, r, col) {
    const curve = new T.CatmullRomCurve3(pts.map((a) => new T.Vector3(...a)));
    return mesh(p, new T.TubeGeometry(curve, 14, r, 6), col);
  }
  function ring(p, x, y, z, r, w, col) {
    const m = mesh(p, new T.RingGeometry(r - w, r, 48), col, x, y, z);
    m.rotation.x = -PI / 2;
    return m;
  }
  const palette = [
    ["#162bca", "#3155ff", "#488bff", "#8bebff"],
    ["#004c93", "#008aa3", "#09bcb1", "#97ffc8"],
    ["#362099", "#693de6", "#b460ed", "#ffb0ce"],
  ];
  const clock = { value: 0 },
    colors = palette[0].map((c) => ({ value: new T.Color(c) }));
  const floor = new T.ShaderMaterial({
    uniforms: { time: clock, base: colors[0], mid: colors[1], light: colors[2], foam: colors[3] },
    vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time;uniform vec3 base,mid,light,foam;varying vec2 p;
 void main(){
 float t=time*.44;
 vec2 v=p+vec2(.32*sin(p.y*1.9+t),.18*sin(p.x*1.8+t));
 float field=.52+.21*sin(v.x*.52+t*.37+sin(v.y*.79+t))+.13*sin(v.y*1.4+v.x*.5+t)+.14*cos(v.x*1.24-v.y*.57-t*.4);
 vec3 c=mix(base,mid,smoothstep(-.2,.63,field));
 c=mix(c,light,.13*smoothstep(.56,.58,field)+.25*smoothstep(.72,.73,field));
 c=mix(c,foam,.28*(smoothstep(.775,.787,field)-smoothstep(.788,.80,field)));
 float a=sin(v.y*9.+v.x*.76+sin(v.x*2.8+t)+t)*.5+.5;
 float b=sin(v.y*7.9-v.x*.28-sin(v.x*2.8+t)+t)*.5+.5;
 c=mix(c,foam,.30*smoothstep(1.966,1.997,a+b));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
  });
  mesh(scene, new T.PlaneGeometry(110, 110), floor, 0, -0.94, 0).rotation.x = -PI / 2;
  const shade = mat("#07127b", 0.37);
  let H,
    W,
    angle = 0.15,
    angleTarget = 0.15,
    tilt = 1.16,
    tiltTarget = tilt,
    time = 0,
    paused = false,
    swatch = 0,
    total = 0;
  const plants = [],
    swimmers = [],
    glints = [],
    bubbles = [];
  const nature = group(scene);
  function petal(p, rot, x, y, z, L, half, arch, col) {
    const geo = new T.PlaneGeometry(1, 1, 8, 14),
      pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const s = pos.getX(i) * 2,
        u = 0.5 - pos.getY(i);
      pos.setXYZ(
        i,
        u * L,
        arch * (u * u * 0.78 + 0.22 * u) + half * s * s * 0.32 * sin(PI * u),
        s * half * pow(Math.max(0, sin(PI * u)), 0.73),
      );
    }
    const m = mesh(p, geo, col, x, y, z);
    m.rotation.y = rot;
    return m;
  }
  function lily(x, z, scale, bloom) {
    const root = group(nature, x, 0.08, z);
    root.rotation.y = rnd() * 6;
    root.scale.setScalar(scale);
    const round = new T.CircleGeometry(1, 72, 0.26, tau - 0.43);
    const l = mesh(root, round, rnd() < 0.43 ? "#4ce9b3" : "#b6f33e");
    l.rotation.x = -PI / 2;
    mesh(root, round, mat(ink, 0.32), 0.04, -0.06, 0.08).rotation.x = -PI / 2;
    disc(root, shade, 0.18, -0.78 / scale, 0.32, 1.02);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.81 + 0.63;
      line(
        root,
        [
          [0, 0.013, 0],
          [0.46 * cos(a), 0.021, -0.46 * sin(a)],
          [0.87 * cos(a + 0.08), 0.023, -0.87 * sin(a + 0.08)],
        ],
        0.011,
        mat("#0e925c", 0.53),
      );
    }
    disc(root, "#feff84", 0, 0.03, 0, 0.083);
    if (bloom) {
      const lotus = group(root, 0, 0.06, 0.01);
      lotus.scale.setScalar(0.82);
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 8; k++) {
          const a = (tau * k) / 8 + j * 0.38;
          petal(
            lotus,
            a,
            0,
            j * 0.075,
            0,
            0.94 - j * 0.213,
            0.271 - j * 0.035,
            0.26 + j * 0.18,
            ["#ff70a2", "#ffb3d3", "#fff6ed"][j],
          );
        }
      ell(lotus, sun, 0, 0.57, 0, 0.21, 0.19, 0.21);
      for (let j = 0; j < 11; j++)
        ell(
          lotus,
          "#fff991",
          cos(j * 2.4) * sqrt(j) * 0.063,
          0.746 - j * 0.007,
          sin(j * 2.4) * sqrt(j) * 0.063,
          0.036,
          0.05,
          0.036,
        );
    }
    plants.push([root, rnd() * tau]);
  }
  const cluster = (x, z, r) => {
    lily(x, z, r, true);
    lily(x + r * 1.08, z - r * 1.06, 0.59 * r, false);
    lily(x - 0.99 * r, z + r * 0.95, 0.52 * r, false);
    lily(x - r * 1.38, z - 0.53 * r, 0.37 * r, false);
  };
  function starShape() {
    const s = new T.Shape();
    s.moveTo(0, -1);
    s.quadraticCurveTo(0.08, -0.08, 0.79, 0);
    s.quadraticCurveTo(0.08, 0.08, 0, 1);
    s.quadraticCurveTo(-0.08, 0.08, -0.79, 0);
    s.quadraticCurveTo(-0.08, -0.08, 0, -1);
    return new T.ShapeGeometry(s);
  }
  const glint = starShape();
  function decorate() {
    for (const node of nature.children)
      node.traverse((m) => {
        if (m.isMesh && m.geometry !== sphere && m.geometry !== circle && m.geometry !== glint)
          m.geometry.dispose();
      });
    nature.clear();
    plants.length = glints.length = bubbles.length = 0;
    cluster(0.327 * W, -0.37 * H, Math.min(W * 0.122, 1.13));
    cluster(-0.455 * W, 0.185 * H, Math.min(W * 0.159, 1.22));
    lily(0.191 * W, 0.565 * H, 1.22, false);
    lily(-0.172 * W, -0.552 * H, 1.14, false);
    lily(0.493 * W, -0.002 * H, 0.791, false);
    for (let i = 0; i < 35; i++) {
      const x = (rnd() - 0.5) * 1.1 * W,
        z = (rnd() - 0.5) * 1.15 * H;
      const a = mesh(nature, glint, i % 3 ? cream : sun, x, 0.23, z);
      a.rotation.x = -PI / 2;
      glints.push([a, rnd() * 0.15 + 0.06, rnd() * 9]);
    }
    for (let i = 0; i < 26; i++) {
      const x = (rnd() - 0.5) * W,
        z = (rnd() - 0.5) * H;
      const obj = group(nature, x, 0.105, z);
      const r = 0.057 + rnd() * 0.119;
      ring(obj, 0, 0, 0, r, 0.014, mat("#ccfeff", 0.66));
      disc(obj, "#ecffff", -0.32 * r, 0.02, -0.36 * r, r * 0.23);
      bubbles.push([obj, rnd() * 7, x, z]);
    }
  }
  const patterns = [
    [cream, red, orange],
    ["#ffb524", "#ff5927", "#fff0aa"],
    [cream, ink, red],
    [ink, sun, cream],
    [cream, "#ff6a8f", "#ffaf67"],
    [red, cream, sun],
  ];
  function koi(idx, phase, size, ringSize, speed) {
    const [body, patchColor, fin] = patterns[idx];
    const base = group(scene),
      k = group(base),
      bits = [];
    // Model cross-sections along the spine. All fins, the tail and the markings bend with it.
    const geom = new T.PlaneGeometry(1, 1, 60, 40),
      pos = geom.attributes.position;
    const tones = [];
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5,
        a = (pos.getY(i) + 0.5) * tau;
      const radius = 0.07 * u + 0.576 * pow(Math.max(0, sin(PI * pow(u, 0.69))), 0.54) * (1 - 0.69 * u);
      const z = radius * cos(a),
        y = radius * 0.81 * sin(a),
        x = 1.29 - 2.41 * u;
      pos.setXYZ(i, x, y, z);
      tones.push(u, z, sin(a));
    }
    geom.setAttribute("skinCoord", new T.Float32BufferAttribute(tones, 3));
    mesh(
      k,
      geom,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: {
          body: { value: new T.Color(body) },
          patchColor: { value: new T.Color(patchColor) },
          fin: { value: new T.Color(fin) },
          tricolor: { value: idx === 2 },
        },
        vertexShader: `attribute vec3 skinCoord;varying vec3 coord;
 void main(){coord=skinCoord;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 coord;uniform vec3 patchColor,body,fin;uniform bool tricolor;
 float spot(float x,float y,float lengthX,float lengthY){
 vec2 d=(coord.xy-vec2(x,y))/vec2(lengthX,lengthY);
 return 1.-smoothstep(.96,1.04,dot(d,d));}
 void main(){
 float p=max(spot(.165,.019,.112,.252),spot(.406,.23,.136,.36));
 p=max(p,max(spot(.491,.02,.078,.219),spot(.699,-.187,.117,.27)));
 p=max(p,smoothstep(.89,.90,coord.x));
 vec3 c=mix(body,patchColor,p*smoothstep(-.22,-.18,coord.z));
 if(tricolor)c=mix(c,fin,max(spot(.27,-.28,.086,.24),spot(.597,.156,.088,.127))*step(.0,coord.z));
 c*=.69+.13*smoothstep(-.1,-.06,coord.z)+.18*smoothstep(.46,.5,coord.z);
 float shine=max(spot(.332,-.167,.075,.017),spot(.245,-.153,.013,.019));
 c=mix(c,vec3(1.),shine*.76*smoothstep(.55,.65,coord.z));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
      }),
    );
    for (const dir of [-1, 1]) {
      const v = group(k, -1.03, 0.015, 0);
      const fan = petal(v, PI + dir * 0.535, 0, 0, 0, 1.08, 0.207, dir * 0.05, patchColor);
      fan.scale.z = 1.23;
      petal(v, PI + dir * 0.51, 0, 0.015, 0, 0.747, 0.131, 0.055, fin);
      line(
        v,
        [
          [0, 0.03, 0],
          [-0.35, 0.061, dir * 0.167],
          [-0.718, 0.078, dir * 0.43],
        ],
        0.014,
        cream,
      );
      bits.push({ v, x: -1.03, z: 0, dir, tail: true });
      const side = group(k, 0.524, 0.025, dir * 0.257);
      petal(side, PI + dir * 0.968, 0, 0, 0, 0.82, 0.27, -0.11, fin);
      for (let j = -1; j < 2; j++)
        line(
          side,
          [
            [0, 0.021, 0],
            [-0.28 + j * 0.103, 0.022, dir * 0.32],
            [-0.39 + j * 0.088, -0.018, dir * 0.54],
          ],
          0.013,
          cream,
        );
      bits.push({ v: side, x: 0.524, z: 0.257 * dir, dir });
      const finback = petal(k, PI + dir * 0.735, -0.41, 0.01, 0.212 * dir, 0.49, 0.151, -0.07, patchColor);
      bits.push({ v: finback, x: -0.41, z: 0.212 * dir, dir, back: true });
      const eye = group(k, 0.899, 0.18, 0.286 * dir);
      ell(eye, ink, 0, 0.024, 0, 0.179, 0.149, 0.15);
      ell(eye, cream, 0.004, 0.069, dir * 0.009, 0.16, 0.142, 0.13);
      ell(eye, ink, 0.045, 0.139, 0.024 * dir, 0.094, 0.108, 0.084);
      ell(eye, "white", 0.086, 0.233, 0.036 * dir, 0.033, 0.028, 0.032);
      ell(k, "#ff8090", 0.698, 0.179, dir * 0.365, 0.097, 0.031, 0.041);
      line(
        k,
        [
          [1.18, 0.01, dir * 0.175],
          [1.288, 0.031, dir * 0.29],
          [1.241, 0.067, dir * 0.408],
        ],
        0.016,
        fin,
      );
    }
    const dorsal = petal(k, PI, 0.452, 0.339, 0, 1.18, 0.081, -0.112, fin);
    dorsal.rotation.z = -0.087;
    const mouth = ell(k, ink, 1.272, 0.031, 0, 0.044, 0.05, 0.093);
    const shadow = disc(base, shade, 0, -0.85, 0.3, 1.38 * size, 0.39 * size);
    const orig = pos.array.slice();
    function wiggle(t) {
      const sway = (x) => {
        const u = Math.max(0, (0.72 - x) / 1.85);
        return u * u * 0.384 * sin(t - 4 * u);
      };
      for (let i = 0; i < pos.count; i++) {
        const x = orig[i * 3];
        pos.setZ(i, orig[i * 3 + 2] + sway(x));
      }
      pos.needsUpdate = true;
      bits.forEach(({ v, x, z, dir, tail, back }) => {
        v.position.z = z + sway(x);
        if (tail) v.rotation.y = 0.53 * sin(t - 4.32);
        else if (!back) {
          v.rotation.y = dir * 0.245 * sin(t * 1.2);
          v.rotation.x = dir * 0.19 * cos(t * 1.22);
        }
      });
      k.rotation.z = 0.023 * cos(t * 0.6);
      mouth.scale.y = 0.045 + 0.028 * sin(t);
    }
    swimmers.push({ base, k, shadow, phase, size, ringSize, speed, wiggle, x: 0, z: 0, yaw: 0 });
  }
  koi(0, 0.47, 1.245, 0.55, 0.171);
  koi(1, 2.79, 0.84, 0.73, -0.23);
  koi(2, 4.845, 1.02, 0.78, 0.186);
  koi(3, 1.92, 0.705, 0.925, 0.16);
  koi(4, 6.21, 0.682, 1, -0.16);
  koi(5, 4.04, 0.743, 0.394, -0.19);
  const food = [],
    wakes = [];
  function ripple(x, z, large = false) {
    const obj = group(scene, x, 0.26, z);
    const material = new T.MeshBasicMaterial({
      color: "#faffff",
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    const a = ring(obj, 0, 0, 0, 1, 0.018, material),
      b = ring(obj, 0, 0, 0, 0.73, 0.012, material);
    wakes.push({ obj, material, a, b, t: time, large });
  }
  const vertical = () => innerWidth / innerHeight <= 1;
  const sizeFactor = () => Math.min(1.12, W / 8.53);
  function orbit(f, t) {
    const a = f.phase + t * f.speed;
    return [W * (vertical() ? 0.348 : 0.406) * f.ringSize * cos(a), H * 0.381 * f.ringSize * sin(a)];
  }
  function updateFish(f, i, dt, instant = false) {
    const [x, z] = orbit(f, time),
      [x1, z1] = orbit(f, time + 0.05);
    const r = dt * 2.17;
    let ax = x,
      az = z,
      dx = x1 - x,
      dz = z1 - z,
      feeding = false;
    let best = Infinity,
      crumb;
    for (const item of food) {
      const dd = Math.hypot(item.x - f.x, item.z - f.z);
      if (dd < best) {
        best = dd;
        crumb = item;
      }
    }
    const size = f.size * sizeFactor();
    if (crumb && best < 6.8 * sizeFactor() + 0.8) {
      const aim = atan2(f.z - crumb.z, f.x - crumb.x);
      ax = crumb.x + cos(aim) * size * 1.08;
      az = crumb.z + sin(aim) * size * 1.08;
      dx = crumb.x - f.x;
      dz = crumb.z - f.z;
      feeding = true;
      if (best < 1.27 * size && time - crumb.t > 0.72 && cos(f.yaw + atan2(dz, dx)) > 0.67) {
        scene.remove(crumb.mesh);
        food.splice(food.indexOf(crumb), 1);
        ripple(crumb.x, crumb.z);
      }
    }
    for (const g of swimmers)
      if (g !== f && !instant) {
        const d = Math.hypot(f.x - g.x, f.z - g.z),
          need = (g.size + f.size) * sizeFactor() * (feeding ? 0.75 : 0.968);
        if (d < need && d > 0.01) {
          ax += ((f.x - g.x) / d) * (need - d) * 1.3;
          az += ((f.z - g.z) / d) * (need - d) * 1.3;
        }
      }
    if (instant) {
      f.x = x;
      f.z = z;
      f.yaw = -atan2(dz, dx);
    }
    if (!feeding && Math.hypot(f.x - x, f.z - z) > 0.77) {
      dx = ax - f.x;
      dz = az - f.z;
    }
    let delta = -atan2(dz, dx) - f.yaw;
    f.yaw += atan2(sin(delta), cos(delta)) * Math.min(1, dt * 4.1);
    let factor = Math.min(r, ((feeding ? 3.9 : 3.6) * dt) / Math.max(0.01, Math.hypot(f.x - ax, f.z - az)));
    f.x = mix(f.x, ax, factor);
    f.z = mix(f.z, az, factor);
    f.base.position.set(f.x, 0, f.z);
    f.base.rotation.y = f.yaw;
    f.k.scale.setScalar(size);
    f.k.position.y = -0.17 + 0.093 * sin(time * 2.3 + i * 2) + 0.031 * i;
    f.shadow.scale.set(1.59 * size, 0.411 * size, 1);
    f.wiggle((feeding ? 1.1 : 1) * (time * (3.8 + i * 0.12) + i * 3));
  }
  function resize() {
    const ar = innerWidth / innerHeight;
    H = ar <= 1 ? Math.min(16, 7.45 / ar) : Math.min(13, 17 / ar);
    W = H * ar;
    camera.left = -W * 0.5;
    camera.right = W * 0.5;
    camera.top = H * 0.5;
    camera.bottom = -H * 0.5;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.85));
    renderer.setSize(innerWidth, innerHeight, false);
    decorate();
    swimmers.forEach((f, i) => updateFish(f, i, 0, true));
  }
  const ray = new T.Raycaster(),
    surface = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const paw = select("paw"),
    play = select("pause"),
    eye = select("eye");
  function toggle(state) {
    paused = state;
    const label = paused ? "继续" : "暂停";
    play.setAttribute("aria-label", label);
    play.title = label;
    play
      .querySelector("path")
      .setAttribute("d", paused ? "M6 3L24 14L6 25Z" : "M5 4H11V24H5ZM17 4H23V24H17Z");
    host.classList.toggle("halt", paused);
  }
  let happyTimer, notify;
  function feed(u = 0.52, v = 0.52, k = 5) {
    if (!consumeFood()) return;
    if (paused) toggle(false);
    ray.setFromCamera(new T.Vector2(2 * u - 1, 1 - 2 * v), camera);
    const hit = new T.Vector3();
    ray.ray.intersectPlane(surface, hit);
    const { x, z } = hit;
    ripple(x, z, true);
    for (let i = 0; i < k; i++) {
      const a = (tau * i) / k + 0.5,
        r = rnd() * 0.69;
      const b = ell(
        scene,
        i % 2 ? sun : "#ff762e",
        x + cos(a) * r,
        0.23,
        z + sin(a) * r,
        0.091,
        0.082,
        0.091,
      );
      food.push({ t: time, x: b.position.x, z: b.position.z, mesh: b });
    }
    while (food.length > 40) scene.remove(food.shift().mesh);
    total++;
    const notice = select("ripple");
    notice.textContent = ["YUM!", "+1", "MEOW!"][total % 3];
    notice.style.left = Math.max(18, Math.min(82, u * 100)) + "%";
    notice.style.top = Math.max(27, v * 100) + "%";
    notify?.cancel();
    notify = notice.animate(
      [
        { transform: "translate(-50%,-50%) scale(.25) rotate(-12deg)", opacity: 0 },
        { transform: "translate(-50%,-155%) scale(1.22) rotate(7deg)", opacity: 1, offset: 0.27 },
        { transform: "translate(-50%,-206%) scale(1) rotate(-7deg)", opacity: 1, offset: 0.66 },
        { transform: "translate(-50%,-275%) scale(.86) rotate(-12deg)", opacity: 0 },
      ],
      { duration: 1210, easing: "ease-out" },
    );
    paw.classList.add("happy");
    clearTimeout(happyTimer);
    happyTimer = setTimeout(() => paw.classList.remove("happy"), 990);
  }
  let drag = null;
  listen(canvas, "pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, a: angleTarget, b: tiltTarget, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  listen(window, "pointermove", (e) => {
    paw.style.setProperty("--x", (e.clientX / innerWidth - 0.78) * 22 + "px");
    paw.style.setProperty("--y", (e.clientY / innerHeight - 0.79) * 23 + "px");
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 7) drag.moved = true;
    if (drag.moved) {
      rest = 0;
      angleTarget = drag.a - (dx / innerWidth) * 2.7;
      tiltTarget = Math.max(0.6, Math.min(1.48, drag.b + (dy / innerHeight) * 1.4));
    }
  });
  listen(canvas, "pointerup", (e) => {
    if (!e.isPrimary) return;
    if (drag && !drag.moved) {
      const bounds = canvas.getBoundingClientRect();
      const u = (e.clientX - bounds.left) / bounds.width,
        v = (e.clientY - bounds.top) / bounds.height;
      ray.setFromCamera(new T.Vector2(2 * u - 1, 1 - 2 * v), camera);
      const leaves = plants.map(([leaf]) => leaf);
      const hit = ray.intersectObjects(leaves, true).find(({ object }) => !object.material.transparent);
      if (hit) {
        let node = hit.object;
        while (node.parent !== nature) node = node.parent;
        openWish(leaves.indexOf(node));
      } else feed(u, v);
    }
    drag = null;
  });
  listen(canvas, "pointercancel", () => (drag = null));
  play.onclick = () => toggle(!paused);
  eye.onclick = () => {
    rest = 0;
    const close = eye.getAttribute("aria-pressed") === "false";
    eye.setAttribute("aria-pressed", close);
    tiltTarget = close ? 0.72 : 1.16;
    angleTarget = close ? -0.46 : 0.15;
  };
  const scatter = () => feed(0.5 + 0.14 * sin(total * 3.7), 0.47 + 0.085 * cos(total * 2.5));
  paw.onclick = () => feed(0.61, 0.64, 10);
  select("pal").onclick = () => {
    rest = 0;
    swatch = (swatch + 1) % 3;
    host.style.setProperty("--accent", palette[swatch][1]);
    host.style.setProperty("--pink", [pink, "#ffdc40", "#86ffc2"][swatch]);
  };
  listen(window, "resize", () => {
    rest = 0;
    resize();
  });
  resize();
  toggle(matchMedia("(prefers-reduced-motion: reduce)").matches);
  let last = performance.now(),
    next = 1;
  let rest = 0;
  function loop(now) {
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused && rest > 1.65) {
      frame = requestAnimationFrame(loop);
      return;
    }
    rest += step;
    const f = 1 - Math.exp(-6 * step);
    angle = mix(angle, angleTarget, f);
    tilt = mix(tilt, tiltTarget, f);
    colors.forEach(({ value }, i) => value.lerp(new T.Color(palette[swatch][i]), f));
    camera.position.set(28 * cos(tilt) * sin(angle), 28 * sin(tilt), 28 * cos(tilt) * cos(angle));
    camera.lookAt(0, 0, 0);
    if (!paused) {
      rest = 0;
      time += step;
      clock.value = time;
      swimmers.forEach((fish, i) => updateFish(fish, i, step));
      if (time > next) {
        const fish = swimmers[Math.floor(rnd() * 6)];
        ripple(fish.x, fish.z);
        next = time + 0.95;
      }
      plants.forEach(([m, t]) => {
        m.position.y = 0.11 + 0.052 * sin(time * 1.78 + t);
        m.rotation.z = 0.062 * sin(time * 1.46 + t);
        m.rotation.x = 0.07 * cos(time * 1.24 + t);
      });
      glints.forEach(([m, r, t]) => {
        m.scale.setScalar(r * (0.11 + pow(0.5 + 0.5 * sin(t + time * 3), 3)));
        m.rotation.z = t + 0.23 * time;
      });
      bubbles.forEach(([m, t, x, z]) => {
        m.position.x = x + 0.2 * sin(time * 0.56 + t);
        m.position.z = z + 0.21 * cos(time + t);
        m.scale.setScalar(0.6 + 0.46 * sin(time * 1.6 + t));
      });
      for (let i = food.length - 1; i >= 0; i--) {
        const item = food[i],
          u = time - item.t;
        item.mesh.position.y = 0.2 + Math.max(0, 1 - u * 3) ** 2 * 2 + 0.05 * sin(time * 6 + i);
        if (u > 6) {
          scene.remove(item.mesh);
          food.splice(i, 1);
        }
      }
      for (let i = wakes.length - 1; i >= 0; i--) {
        const l = wakes[i],
          u = (time - l.t) / 1.86;
        l.obj.scale.setScalar(0.12 + (l.large ? 2.23 : 1.26) * sqrt(u));
        l.material.opacity = (1 - u) ** 2;
        if (u >= 1) {
          scene.remove(l.obj);
          l.material.dispose();
          l.a.geometry.dispose();
          l.b.geometry.dispose();
          wakes.splice(i, 1);
        }
      }
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  }

  listen(canvas, "webglcontextlost", fallback);
  let failed = false;
  renderer.debug.onShaderError = () => {
    failed = true;
  };
  function destroy() {
    controller.abort();
    cancelAnimationFrame(frame);
    clearTimeout(happyTimer);
    notify?.cancel();
    play.onclick = eye.onclick = paw.onclick = select("pal").onclick = null;
    const geos = new Set([sphere, glint, circle]),
      mats = new Set(materials.values());
    scene.traverse((obj) => {
      if (obj.isMesh) {
        geos.add(obj.geometry);
        mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    renderer.dispose();
  }
  try {
    loop(performance.now());
    if (failed) throw Error("Koi program could not render");
  } catch (error) {
    destroy();
    throw error;
  }
  return { scatter, destroy };
}

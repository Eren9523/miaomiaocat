import * as T from "three";
export const V = T.Vector3,
  tau = 2 * Math.PI;
export const pos = (x: number, y: number, h = 0) => new V(x - 724, h, (y - 543) * 1.12);
export const up = new V(0, 1, 0);
export const offset = (v: T.Vector3, x: number, y: number, z: number) => v.clone().add(new V(x, y, z));
export const tint = (color: string) => new T.Color(color);
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
type Color = T.Color | string;
const unitBox = new T.BoxGeometry();
const ball = new T.SphereGeometry(1, 9, 6);
const bud = new T.SphereGeometry(1, 6, 4);
const rod = new T.CylinderGeometry(1, 1, 1, 8);
const normal = new V(),
  q = new T.Quaternion();
const toColor = (c: Color) => (typeof c === "string" ? tint(c) : c);

// Combine the strokes of a plant or a building into one draw. Colour washes
// follow the surface in world space, so they stay put when the camera moves.
export class Ink {
  private points: number[] = [];
  private colors: number[] = [];
  private normals: number[] = [];
  private faces: number[] = [];
  private vertex(p: T.Vector3, n: T.Vector3, c: T.Color) {
    this.points.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(c.r, c.g, c.b);
  }
  triangle(a: T.Vector3, b: T.Vector3, c: T.Vector3, ca: Color, cb = ca, cc = cb) {
    const i = this.points.length / 3;
    T.Triangle.getNormal(a, b, c, normal);
    this.vertex(a, normal, toColor(ca));
    this.vertex(b, normal, toColor(cb));
    this.vertex(c, normal, toColor(cc));
    this.faces.push(i, i + 1, i + 2);
  }
  quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, ca: Color, cb = ca, cc = cb, cd = cc) {
    this.triangle(a, b, d, ca, cb, cd);
    this.triangle(b, c, d, cb, cc, cd);
  }
  form(g: T.BufferGeometry, center: T.Vector3, scale: T.Vector3, c: Color, rotation?: T.Quaternion) {
    const { position, normal: n } = g.attributes,
      col = toColor(c),
      p = new V();
    const start = this.points.length / 3;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).multiply(scale);
      normal.fromBufferAttribute(n, i).divide(scale).normalize();
      if (rotation) {
        p.applyQuaternion(rotation);
        normal.applyQuaternion(rotation);
      }
      this.vertex(p.add(center), normal, col);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) this.faces.push(start + g.index.getX(i));
    } else for (let i = 0; i < position.count; i++) this.faces.push(start + i);
  }
  box(p: T.Vector3, w: number, h: number, d: number, c: Color, angle = 0) {
    this.form(unitBox, p, new V(w, h, d), c, q.setFromAxisAngle(up, angle));
  }
  oval(p: T.Vector3, w: number, h: number, d: number, c: Color, fine = false) {
    this.form(fine ? ball : bud, p, new V(w, h, d), c);
  }
  line(a: T.Vector3, b: T.Vector3, r: number, c: Color) {
    const v = b.clone().sub(a),
      len = v.length();
    if (len > 0.001)
      this.form(rod, a.clone().lerp(b, 0.5), new V(r, len, r), c, q.setFromUnitVectors(up, v.normalize()));
  }
  // Folded, tapered leaf / petal. The elevated central vein catches the light.
  blade(a: T.Vector3, b: T.Vector3, width: number, lift: number, root: Color, tip: Color, bend = 0.52) {
    const axis = b.clone().sub(a);
    const cross = new V(-axis.z, 0, axis.x).normalize().multiplyScalar(width);
    const mid = a.clone().lerp(b, bend);
    mid.y += lift;
    const l = mid.clone().sub(cross),
      r = mid.clone().add(cross);
    mid.y += width * 0.26;
    const wash = toColor(root).clone().lerp(toColor(tip), 0.52);
    this.triangle(a, l, mid, root, wash, tip);
    this.triangle(a, mid, r, root, tip, wash);
    this.triangle(l, b, mid, wash, tip, tip);
    this.triangle(mid, b, r, tip, tip, wash);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.faces);
    return g;
  }
  object() {
    const obj = new T.Mesh(this.geometry(), paint());
    obj.castShadow = obj.receiveShadow = true;
    return obj;
  }
}

export function paint() {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 brush;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nbrush=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 brush;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec2 p=brush.xz+brush.y*vec2(.47,.69);
      float wash=sin(.046*p.x+sin(p.y*.11))*sin(.082*p.y)+.53*sin(dot(p,vec2(.263,.12)));
      float paper=fract(52.982*fract(dot(floor(p*1.23),vec2(.06711,.00583))))-.5;
      outgoingLight *= 1.+.025*wash+.044*paper;
      outgoingLight+=vec3(.011,.013,.011);
      #include <opaque_fragment>
    `,
      );
  };
  return mat;
}

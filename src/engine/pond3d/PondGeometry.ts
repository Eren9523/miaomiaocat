import * as THREE from "three";
import { isPondWater, POND_WIDTH, POND_DEPTH, PondSimulation } from "./PondSimulation";

export function pondGrid(sim: PondSimulation, bed = false) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j < sim.rows; j++) {
    for (let i = 0; i < sim.cols; i++) {
      const u = i / (sim.cols - 1), v = j / (sim.rows - 1);
      const x = (u - .5) * POND_WIDTH, z = (v - .5) * POND_DEPTH;
      positions.push(x, bed ? -sim.depthAt(x, z) : 0, z);
      uvs.push(u, v);
    }
  }
  for (let j = 0; j < sim.rows - 1; j++) {
    for (let i = 0; i < sim.cols - 1; i++) {
      const a = j * sim.cols + i, c = a + sim.cols;
      indices.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function bankPoint(angle: number, inset = 0) {
  let lo = 0, hi = 6;
  for (let i = 0; i < 16; i++) {
    const r = (lo + hi) / 2;
    if (isPondWater(Math.cos(angle) * r, Math.sin(angle) * r)) lo = r;
    else hi = r;
  }
  return new THREE.Vector3(Math.cos(angle) * (lo + inset), 0, Math.sin(angle) * (lo + inset));
}

export function roundedStone(seed: number) {
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const shape = 1 + .12 * Math.sin(x * 4 + seed) * Math.sin(z * 3 - seed * 2) + .08 * Math.cos(y * 6 + x * 3 + seed);
    position.setXYZ(i, x * shape, y * shape, z * shape);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function lotusGeometry(radius: number, seed: number) {
  const segments = 80, rings = 12;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  // Small natural cleft and a raised, gently scalloped edge. Unlike a sprite,
  // this shallow bowl has its own normal, highlights and a real occluding depth.
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i <= segments; i++) {
      const a = .14 + i / segments * (Math.PI * 2 - .28);
      const edge = 1 + .035 * Math.sin(a * 7 + seed) + .02 * Math.cos(a * 13);
      const x = Math.cos(a) * r * radius * edge;
      const z = Math.sin(a) * r * radius * edge;
      const y = .025 + .065 * r * r + .025 * Math.sin(a * 3 + seed) * r * r;
      positions.push(x, y, z);
      uvs.push(.5 + x / (radius * 2.1), .5 - z / (radius * 2.1));
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i, c = a + segments + 1;
      indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function streamGeometry(points: THREE.Vector3[], width: number, outlet = false) {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j <= 40; j++) {
    const t = j / 40, p = curve.getPoint(t), tangent = curve.getTangent(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      const w = width * (outlet ? 1.45 - t * .65 : .82 + t * .36) * (1 + .045 * Math.sin(t * 17));
    for (let i = 0; i <= 8; i++) {
      const u = i / 8, q = p.clone().addScaledVector(side, (u - .5) * w);
      q.y += Math.sin(u * Math.PI) * .012;
      positions.push(q.x, q.y, q.z); uvs.push(u, t);
    }
  }
  for (let j = 0; j < 40; j++) for (let i = 0; i < 8; i++) {
    const a = j * 9 + i;
    indices.push(a, a + 9, a + 1, a + 1, a + 9, a + 10);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export function grassGeometry(seed: number) {
  const positions: number[] = [], indices: number[] = [];
  for (let blade = 0; blade < 13; blade++) {
    const a = blade * 2.399 + seed, height = .28 + .45 * (.5 + .5 * Math.sin(blade * 12 + seed));
    const baseX = Math.cos(a) * .12, baseZ = Math.sin(a) * .12;
    const index = positions.length / 3;
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, width = .024 * (1 - t);
      const x = baseX + Math.cos(a) * t * t * .3, z = baseZ + Math.sin(a) * t * t * .3;
      positions.push(x - Math.sin(a) * width, t * height, z + Math.cos(a) * width,
        x + Math.sin(a) * width, t * height, z - Math.cos(a) * width);
    }
    for (let j = 0; j < 6; j++) { const k = index + j * 2; indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export function petalGeometry() {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j <= 12; j++) for (let i = 0; i <= 8; i++) {
    const t = j / 12, u = i / 8;
    const w = Math.sin(t * Math.PI) * .14;
    positions.push((u * 2 - 1) * w, t * t * .25 + Math.pow(u * 2 - 1, 2) * .045, t * .5);
    uvs.push(u, t);
  }
  for (let j = 0; j < 12; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; indices.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));g.setIndex(indices);g.computeVertexNormals();return g;
}

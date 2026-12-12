import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { CausticTerrain } from "./CausticTerrain";

/** Low sandy margin with separate weathered stones, all outside the same
 * signed water boundary. Geometries are merged to keep shoreline draw cost low. */
export function createCausticBanks(terrain: CausticTerrain, texture: THREE.Texture, depth: number) {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [], materials: THREE.Material[] = [];
  const apron = new THREE.PlaneGeometry(4, 3, 160, 120).rotateX(-Math.PI / 2);
  const positions = apron.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const d = -terrain.sample(positions.getX(i), positions.getZ(i));
    positions.setY(i, depth - 0.008 + 0.02 * Math.exp(-(((d - 0.04) / 0.07) ** 2)));
  }
  apron.computeVertexNormals(); geometries.push(apron);
  const soil = new THREE.MeshStandardMaterial({ color: 0xc1bba2, roughness: 1, transparent: true, depthWrite: false });
  soil.onBeforeCompile = shader => {
    shader.uniforms.uShore = { value: texture };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uShore; varying vec3 vGround;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float s = texture2D(uShore, vGround.xz / vec2(4.0, 3.0) + 0.5).r;
        float aa = max(fwidth(s), 0.001);
        float outer = -0.11 - 0.016 * sin(vGround.x * 12.0 + sin(vGround.z * 19.0));
        diffuseColor.a *= (1.0 - smoothstep(-aa, aa, s)) * smoothstep(outer - 0.025, outer + 0.025, s);
        if (diffuseColor.a < 0.01) discard;
        diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.065, -s));
      `);
  };
  soil.customProgramCacheKey = () => "caustic-sandy-shore-v2";
  const earth = new THREE.Mesh(apron, soil); earth.receiveShadow = true; earth.renderOrder = 0;
  group.add(earth); materials.push(soil);

  let seed = 86791;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rocks: THREE.BufferGeometry[] = [], accepted: { x: number; z: number; radius: number }[] = [];
  const ico = new THREE.IcosahedronGeometry(1, 3);
  ico.deleteAttribute("uv"); ico.deleteAttribute("normal");
  const base = mergeVertices(ico, 0.0001); ico.dispose();
  for (let attempt = 0; attempt < 10000 && accepted.length < 54; attempt++) {
    const x = (random() - 0.5) * 3.95, z = (random() - 0.5) * 2.96;
    const s = terrain.sample(x, z);
    if (s > -0.065 || s < -0.20) continue;
    const radius = Math.min(-s * 0.98, 0.065 + random() * 0.13);
    if (accepted.some(p => Math.hypot(p.x - x, p.z - z) < (p.radius + radius) * 0.94)) continue;
    accepted.push({ x, z, radius });
    const geometry = base.clone(), position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    const aspect = 0.7 + random() * 0.42, rise = 0.40 + random() * 0.42;
    const angle = random() * Math.PI, phase = random() * 12, cos = Math.cos(angle), sin = Math.sin(angle);
    const shade = random(), mossy = random() < 0.28;
    const stone = new THREE.Color().setRGB(0.24 + shade * 0.17, 0.28 + shade * 0.15, 0.27 + shade * 0.10);
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i), py = position.getY(i), pz = position.getZ(i);
      // Broad chipped planes, small roughness: no repetitive stripes or equal beads.
      const uneven = 0.91 + 0.075 * Math.sin(px * 5 + pz * 3 + phase) * Math.sin(py * 4 - phase) +
        0.025 * Math.sin(px * 17 + pz * 13 + py * 9 + phase);
      const rx = Math.max(-0.83, Math.min(0.88, px)) * radius * uneven;
      const rz = Math.max(-0.91, Math.min(0.8, pz)) * radius * aspect * uneven;
      position.setXYZ(i, x + cos * rx + sin * rz, depth + 0.025 + Math.min(py, 0.76) * radius * rise * uneven, z - sin * rx + cos * rz);
      const speckle = 0.93 + 0.07 * Math.sin(px * 41 + py * 27 + pz * 33 + phase);
      const wet = THREE.MathUtils.smoothstep(py, -0.45, 0.15);
      const colour = stone.clone().multiplyScalar(speckle * (0.72 + 0.28 * wet));
      if (mossy) {
        const patch = THREE.MathUtils.smoothstep(Math.sin(px * 5 + phase) * Math.sin(pz * 4 - phase) + py * 0.2, 0.25, 0.7);
        colour.lerp(new THREE.Color(0x69794a), patch * 0.28);
      }
      colors.set([colour.r, colour.g, colour.b], i * 3);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals(); rocks.push(geometry);
  }
  base.dispose();
  if (rocks.length) {
    const merged = mergeGeometries(rocks); rocks.forEach(g => g.dispose()); geometries.push(merged);
    const stoneMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
    materials.push(stoneMaterial);
    const stones = new THREE.Mesh(merged, stoneMaterial); stones.castShadow = true; stones.receiveShadow = true; group.add(stones);
  }
  return { group, geometries, materials };
}

import * as THREE from "three";

export type ArtRegion = readonly [number, number, number, number];

// Source art is immutable. UV regions select independent paintings from the
// original 1448 x 1086 atlases; motion remains in world space.
export function artGeometry(region: ArtRegion, width: number, depth: number, crown = 0) {
  const [x, y, w, h] = region;
  const geometry = new THREE.PlaneGeometry(width, depth, 12, 12);
  geometry.rotateX(-Math.PI / 2);
  const uv = geometry.attributes.uv, p = geometry.attributes.position;
  geometry.setAttribute("artLocalUv", uv.clone());
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    p.setY(i, crown * Math.max(0, 1 - Math.pow((u - .5) * 2, 2) - Math.pow((v - .5) * 2, 2)));
    uv.setXY(i, (x + u * w) / 1448, 1 - (y + (1 - v) * h) / 1086);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function paintedMaterial(map: THREE.Texture) {
  return new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: .025,
    side: THREE.DoubleSide, toneMapped: false, depthWrite: true });
}

export const STONES: ArtRegion[] = [
  [363, 25, 156, 137], [742, 104, 128, 110], [893, 857, 154, 145],
  [558, 946, 136, 109], [1128, 800, 142, 147], [635, 45, 112, 108],
];

// The legacy base has no separate stone layer. Remove its teal water at
// runtime, retaining the pale mineral painting and its irregular silhouette.
export function paintedStoneMaterial(map: THREE.Texture) {
  const material = paintedMaterial(map);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 artLocalUv; varying vec2 vArtLocalUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvArtLocalUv=artLocalUv;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vArtLocalUv;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      float mineral = smoothstep(.70, .94, sampledDiffuseColor.r / max(.001, sampledDiffuseColor.g));
      vec2 edge = (vArtLocalUv-.5)*2.;
      float silhouette = 1.-smoothstep(.91,1.0,dot(edge,edge));
      diffuseColor.a *= mineral*silhouette;
    `);
  };
  material.customProgramCacheKey = () => "painted-stone-water-mask-v1";
  return material;
}

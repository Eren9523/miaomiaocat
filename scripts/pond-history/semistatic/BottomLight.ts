import * as THREE from "three";
import { makeLightPixels } from "./light-texture.mjs";

export function createBottomLight() {
  const texture = new THREE.DataTexture(makeLightPixels(), 512, 512, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const bottomLightShader = `
float sunPatch(vec2 position) {
  vec2 shadow = position - uLight.xz * (uDepth / max(uLight.y, 0.2)) * 1.7;
  float canopy = 0.68 * noise(shadow * 1.4 + vec2(7.1, 2.8))
    + 0.32 * noise(shadow * 3.1 + vec2(2.3, 9.7));
  return smoothstep(0.34, 0.58, canopy);
}
float bottomLight(vec2 position) {
  vec2 base = position * 0.48;
  float phase = uLightTime * 0.16;
  vec2 bend = 0.032 * vec2(
    sin(base.y * 19.7 + phase + 0.6 * sin(base.x * 11.1)) + 0.35 * sin(base.x * 13.1 - phase * 0.61),
    cos(base.x * 17.3 - phase * 0.73 + 0.6 * sin(base.y * 10.2)) + 0.35 * sin(base.y * 15.2 + phase * 0.52));
  vec2 slowDrift = uLightTime * vec2(0.0023, -0.0016);
  float broad = texture2D(uBottomLight, base + bend + slowDrift).r;
  vec2 detail = mat2(0.8, -0.6, 0.6, 0.8) * base * 1.39;
  float fine = texture2D(uBottomLight, detail - bend * 0.65 - slowDrift * 0.62).g;
  return broad * 0.78 + fine * 0.26;
}
vec3 floorColor(vec3 position) {
  vec3 sunlight = exp(-ABSORB * uDepth / max(uLight.y, 0.3)) * uLight.y * 0.98;
  float addedLight = bottomLight(position.xz) * sunPatch(position.xz)
    * uCausticOn * clamp(uLightStrength, 0.0, 2.0);
  vec3 incoming = sunlight * (1.0 + addedLight);
  return sand(position.xz) / PI * (uLightCol * incoming + uAmb * exp(-ABSORB * uDepth * 1.5));
}
`;

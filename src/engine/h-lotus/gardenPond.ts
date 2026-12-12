import { Filter, GlProgram } from "pixi.js";
import { pondFilterVertex } from "./PondColorFilter";

// Leave the earlier composition available for visual comparisons.
export function isLayeredBed(search: string) {
  return new URLSearchParams(search).get("lotusBed") !== "baked";
}

export function pondFishLength(width: number, index: number, mobile: boolean) {
  const longest = Math.min(153, Math.max(68, width * (mobile || width < 540 ? 0.202 : 0.15)));
  const ratios = [1, 0.86, 0.68, 0.79, 0.62, 0.94, 0.73];
  return longest * ratios[index % ratios.length];
}

// Keep a vermilion-and-white lead, a calico companion and one gold koi.
// The rest of the shoal can use any of the remaining patterns.
export function selectKoi<T extends { key: string }>(pool: T[], count: number) {
  const candidates = [...pool];
  const chosen: T[] = [];
  for (const group of [[0, 7], [1, 4, 8, 9], [10, 6]]) {
    if (chosen.length >= count) break;
    const at = candidates.findIndex(entry => group.some(id => entry.key === "fish." + id));
    if (at >= 0) chosen.push(...candidates.splice(at, 1));
  }
  return chosen.concat(candidates.slice(0, Math.max(0, count - chosen.length)));
}

// Run once on the rotated, head-right texture. The lighting travels with the
// articulated spine and the transparent fins interpolate against the water.
export class KoiPigmentFilter extends Filter {
  constructor() {
    super({ glProgram: GlProgram.from({ vertex: pondFilterVertex, fragment: `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
void main() {
  vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  vec4 ink = texture(uTexture, vTextureCoord);
  vec3 pigment = ink.rgb / max(ink.a, 0.0001);
  float side = abs(uv.y - 0.5);
  float girth = 0.055 + 0.093 * smoothstep(0.24, 0.57, uv.x);
  float flank = smoothstep(0.025, girth, side);
  float fin = max(smoothstep(girth, girth+0.068, side), 1.0-smoothstep(0.12,0.31,uv.x));
  float vermilion = smoothstep(0.12,0.48,pigment.r-pigment.g);
  pigment.gb *= 1.0 - vermilion * 0.24;
  pigment *= mix(vec3(1.05,1.025,0.99),vec3(0.62,0.77,0.81),flank);
  float ridge = exp(-pow(abs(uv.y - 0.48)*28.0,2.0)) * smoothstep(0.27,0.68,uv.x);
  pigment += ridge * vec3(0.16,0.13,0.09);
  float alpha = ink.a * (0.99 - 0.38 * fin);
  finalColor = vec4(min(pigment,vec3(1.0)) * alpha, alpha);
}` }) });
  }
}

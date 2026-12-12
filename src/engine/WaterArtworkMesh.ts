import { Mesh, MeshGeometry, Shader, Texture } from "pixi.js";

const vertex = `
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vUv;
out vec4 vColor;
void main() {
  vUv = aUV;
  vColor = uColor * uWorldColorAlpha;
  vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
}`;

const fragment = `
in vec2 vUv;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPond;
uniform sampler2D uWaterMask;
uniform sampler2D uBank;
uniform float uPreserveBank;
uniform vec2 uDetailRadius;
uniform float uDetailStrength;
vec4 wetSample(vec2 uv, vec4 centre) {
  // Do not pull pale stone pixels into the water near the bank.
  return mix(centre, texture(uPond, uv), texture(uWaterMask, uv).a);
}
void main() {
  vec4 original = texture(uPond, vUv);
  vec2 d = uDetailRadius;
  vec4 broad = original * 0.25;
  broad += wetSample(vUv + vec2(d.x, 0.0), original) * 0.125;
  broad += wetSample(vUv - vec2(d.x, 0.0), original) * 0.125;
  broad += wetSample(vUv + vec2(0.0, d.y), original) * 0.125;
  broad += wetSample(vUv - vec2(0.0, d.y), original) * 0.125;
  broad += wetSample(vUv + d, original) * 0.0625;
  broad += wetSample(vUv + vec2(-d.x, d.y), original) * 0.0625;
  broad += wetSample(vUv + vec2(d.x, -d.y), original) * 0.0625;
  broad += wetSample(vUv - d, original) * 0.0625;
  // Retain the original depth and shore colours; reduce only fine baked detail.
  float wet = texture(uWaterMask, vUv).a;
  vec4 water = mix(original, broad, wet * uDetailStrength);
  if (uPreserveBank > 0.5) {
    vec4 bank = texture(uBank, vUv);
    vec3 bankRgb = bank.rgb / max(bank.a, 0.001);
    // Fish bounds exclude the two channels. Identify their teal paint from
    // the ORIGINAL art, so generated bank changes cannot move the shoreline.
    float channel = smoothstep(0.025, 0.10, bankRgb.g - bankRgb.r)
                  * smoothstep(0.01, 0.065, bankRgb.b - bankRgb.r);
    float coverage = max(wet, channel) * smoothstep(0.05, 0.95, water.a);
    vec3 rgb = mix(bankRgb, water.rgb / max(water.a, 0.001), coverage);
    // Original alpha owns the entire pond silhouette, including both ports.
    finalColor = vec4(rgb * bank.a, bank.a) * vColor;
  } else {
    finalColor = water * wet * vColor;
  }
}`;

/** Replaces the existing refracted sprite, sharing its displacement filters. */
export class WaterArtworkMesh {
  readonly view: Mesh<MeshGeometry, Shader>;
  private readonly geometry: MeshGeometry;
  private readonly shader: Shader;

  constructor(base: Texture, mask: Texture, detailStrength = 0.6, registeredBank?: Texture) {
    this.geometry = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.shader = Shader.from({
      gl: { vertex, fragment },
      resources: {
        uPond: base.source,
        uWaterMask: mask.source,
        uBank: (registeredBank ?? base).source,
        detailUniforms: {
          uPreserveBank: { value: registeredBank ? 1 : 0, type: "f32" },
          uDetailRadius: { value: new Float32Array([4 / 1448, 4 / 1086]), type: "vec2<f32>" },
          uDetailStrength: { value: detailStrength, type: "f32" },
        },
      },
    });
    this.view = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.view.eventMode = "none";
  }

  setRect(rect: { x: number; y: number; w: number; h: number }) {
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w, rect.h);
  }

  destroy() {
    this.view.destroy();
    this.geometry.destroy();
    this.shader.destroy();
  }
}

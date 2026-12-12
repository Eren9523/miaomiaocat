import { Mesh, MeshGeometry, Shader, Texture, UniformGroup, type Sprite } from "pixi.js";

import type { Point } from "../accepted-h/fishBehavior";

export type PortRect = { x: number; y: number; w: number; h: number };

const vertex = `
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vLocal;
out vec4 vColor;
void main() {
  vLocal = vec2(aUV.x * 2.0 - 1.0, mix(-1.25, 1.9, aUV.y));
  vColor = uColor * uWorldColorAlpha;
  vec3 position = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragment = `
in vec2 vLocal;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPond;
uniform sampler2D uWaterMask;
uniform vec2 uOrigin;
uniform vec2 uAcross;
uniform vec2 uDownstream;
uniform float uTime;
uniform float uOutlet;
uniform float uDefinition;
uniform sampler2D uInteraction;
uniform vec2 uWaveOrigin;
uniform vec2 uWaveAcross;
uniform vec2 uWaveDownstream;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}

float channelWater(vec4 color) {
  vec3 rgb = color.rgb / max(color.a, 0.001);
  return smoothstep(0.025, 0.10, rgb.g - rgb.r)
       * smoothstep(0.01, 0.065, rgb.b - rgb.r) * color.a;
}

void main() {
  vec2 waveUv = uWaveOrigin + vLocal.x * uWaveAcross + vLocal.y * uWaveDownstream;
  vec2 wave = texture(uInteraction, waveUv).rg - vec2(128.0 / 255.0);
  float coupling = (1.0 - uOutlet) * smoothstep(0.3, 1.0, vLocal.y);
  float y = vLocal.y + wave.y * coupling * 0.12;
  float inletWidth = mix(0.39, 0.53, smoothstep(0.65, 1.3, y));
  float outletWidth = mix(0.83, 0.34, smoothstep(-1.15, 0.2, y));
  float halfWidth = mix(inletWidth, outletWidth, uOutlet);
  float centre = sin(y * 3.8 - uTime * 1.1) * 0.014;
  float across = (vLocal.x - centre + wave.x * coupling * 0.12) / halfWidth;
  float side = 1.0 - smoothstep(0.72, 1.0, abs(across));
  float head = mix(smoothstep(-0.25, 0.05, y), smoothstep(-1.2, -0.6, y), uOutlet);
  float tail = 1.0 - smoothstep(mix(0.95, 1.0, uOutlet), mix(1.6, 1.85, uOutlet), y);
  vec2 uv = uOrigin + vLocal.x * uAcross + y * uDownstream;
  vec4 original = texture(uPond, uv);
  float wet = max(texture(uWaterMask, uv).a, channelWater(original));
  float mask = side * head * tail * wet;

  float inletTravel = log(1.0 + max(y, 0.0) * 2.2) * 2.9;
  float outletTravel = (y < 0.0 ? y * 3.5 : log(1.0 + y * 2.0) * 1.75);
  float travel = mix(inletTravel, outletTravel, uOutlet) - uTime * mix(2.2, 1.15, uOutlet);
  float grain = noise(vec2(across * 7.0, travel));
  float bend = noise(vec2(across * 3.0 + 12.0, travel * 0.7));
  float stream = across * 12.0 + bend * 1.6 + 0.42 * sin(travel * 2.8 + across * 4.2);
  float filament = pow(max(0.0, sin(stream)), 7.0);
  float broken = smoothstep(0.32, 0.78, grain);
  float glint = filament * broken;

  vec2 offset = uAcross * (bend - 0.5) * 0.045
              + uDownstream * sin(travel * 3.0 + across * 5.0) * 0.018
              + (uAcross * wave.x + uDownstream * wave.y) * coupling * 0.24;
  vec4 shifted = texture(uPond, uv + offset * side);
  float safeSample = max(texture(uWaterMask, uv + offset * side).a, channelWater(shifted));
  vec4 water = mix(original, shifted, safeSample * 0.8);
  vec3 rgb = water.rgb / max(water.a, 0.001);
  vec3 sky = vec3(0.89, 0.99, 0.96);
  float edge = smoothstep(0.58,0.74,abs(across)) * (1.0 - smoothstep(0.74,0.91,abs(across)));
  float refraction = 0.5 + 0.5 * sin(stream - 0.9);
  rgb *= mix(vec3(0.90,1.03,1.04), vec3(1.04,1.10,1.09),refraction);
  rgb = mix(rgb, sky, (glint * 0.39 + edge * broken * 0.21) * uDefinition);

  // A signed square avoids the undefined result of pow(negative, 2.0) on mobile.
  float fall = (y - 0.89 + across * across * 0.075 + (bend - 0.5) * 0.085) / 0.092;
  float landing = exp(-fall * fall);
  float flecks = smoothstep(0.56, 0.8, noise(vec2(across * 13.0, uTime * 2.4)));
  rgb = mix(rgb, sky, landing * (0.10 + flecks * 0.36) * (1.0 - uOutlet) * uDefinition);
  float alpha = mask * water.a * mix(0.86, 0.24 + 0.41 * glint, smoothstep(0.74, 1.36, y));
  if (uOutlet > 0.5) {
    alpha *= glint * 0.18 * uDefinition;
    rgb = vec3(0.88, 0.95, 0.91);
  }
  finalColor = vec4(rgb * alpha, alpha) * vColor;
}`;


export class PortWaterMaterial {
  readonly view: Mesh<MeshGeometry, Shader>;
  private readonly geometry: MeshGeometry;
  private readonly uniforms = new UniformGroup({
    uWaveOrigin: { value: new Float32Array(2), type: "vec2<f32>" },
    uWaveAcross: { value: new Float32Array(2), type: "vec2<f32>" },
    uWaveDownstream: { value: new Float32Array(2), type: "vec2<f32>" },
    uTime: { value: 0, type: "f32" },
    uOutlet: { value: 0, type: "f32" },
    uDefinition: { value: 1, type: "f32" },
    uOrigin: { value: new Float32Array(2), type: "vec2<f32>" },
    uAcross: { value: new Float32Array(2), type: "vec2<f32>" },
    uDownstream: { value: new Float32Array(2), type: "vec2<f32>" },
  });
  private readonly shader: Shader;
  private mouth: Point = { x: 0, y: 0 };
  private direction: Point = { x: 0, y: 1 };
  private width = 1;

  constructor(base: Texture, waterMask: Texture, outlet: boolean, definition = 1, private readonly interaction: Sprite) {
    this.uniforms.uniforms.uOutlet = outlet ? 1 : 0;
    this.uniforms.uniforms.uDefinition = Math.max(0, Math.min(2, definition));
    this.geometry = new MeshGeometry({
      positions: new Float32Array([-1, -1.25, 1, -1.25, 1, 1.9, -1, 1.9]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.shader = Shader.from({
      gl: { vertex, fragment },
      resources: {
        portUniforms: this.uniforms,
        uPond: base.source,
        uInteraction: interaction.texture.source,
        uWaterMask: waterMask.source,
      },
    });
    this.view = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.view.eventMode = "none";
  }

  setPlacement(mouth: Point, direction: Point, width: number, rect: PortRect) {
    this.mouth = { ...mouth };
    this.direction = { ...direction };
    this.width = width;
    const u = this.uniforms.uniforms;
    u.uOrigin.set([(mouth.x - rect.x) / rect.w, (mouth.y - rect.y) / rect.h]);
    u.uAcross.set([direction.y * width / rect.w, -direction.x * width / rect.h]);
    u.uDownstream.set([direction.x * width / rect.w, direction.y * width / rect.h]);
  }

  update(elapsed: number) {
    const uniforms = this.uniforms.uniforms;
    const width = Math.max(1, this.interaction.width);
    const height = Math.max(1, this.interaction.height);
    uniforms.uWaveOrigin.set([(this.mouth.x - this.interaction.x) / width, (this.mouth.y - this.interaction.y) / height]);
    uniforms.uWaveAcross.set([this.direction.y * this.width / width, -this.direction.x * this.width / height]);
    uniforms.uWaveDownstream.set([this.direction.x * this.width / width, this.direction.y * this.width / height]);
    uniforms.uTime = elapsed;
  }

  destroy() {
    this.view.destroy();
    this.geometry.destroy();
    this.shader.destroy();
  }
}

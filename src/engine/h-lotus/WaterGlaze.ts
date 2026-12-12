import { Mesh, MeshGeometry, Shader, UniformGroup, type Sprite, type Texture } from "pixi.js";
import { sunlightCloudGLSL, type SunWeather } from "./sunlightField";
import type { WaterRect } from "./waterDomain";

const vertex = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 vUv;
void main() {
  vUv = aUV;
  vec3 position = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 finalColor;
uniform sampler2D uMask;
uniform sampler2D uSurface;
uniform sampler2D uInteraction;
uniform vec4 uSurfaceRect;
uniform vec4 uInteractionRect;
uniform float uTime;
uniform float uWeather;
${sunlightCloudGLSL}
void main() {
  float wet = texture(uMask, vUv).a;
  vec2 surfaceUv = uSurfaceRect.xy + vUv * uSurfaceRect.zw;
  vec2 interactionUv = uInteractionRect.xy + vUv * uInteractionRect.zw;
  vec2 flow = texture(uSurface, surfaceUv).rg - 0.5;
  vec2 impulse = texture(uInteraction, interactionUv).rg - vec2(128.0 / 255.0);
  vec3 normal = normalize(vec3(flow * 0.32 + impulse * 0.68, 1.0));
  vec3 eye = normalize(vec3(0.0, -0.46, 1.0));
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(normal, eye)), 5.0);
  vec3 halfLight = normalize(vec3(-0.12, 0.06, 1.0));
  float glint = pow(max(0.0, dot(normal, halfLight)), 180.0);
  float sun = sunlightAt(vUv, uTime, uWeather);
  // Break the sky reflection along the same wave slopes that refract the bed.
  vec2 skyUv = vUv + normal.xy * 0.18;
  float sky = smoothstep(0.48,0.77,cloudNoise(skyUv * vec2(6.0,4.5) + vec2(uTime * 0.017,3.8)));
  float crest = smoothstep(0.045,0.34,length(impulse));
  float sparkle = pow(max(0.0,dot(normal,halfLight)), 1200.0);
  // Short, wind-broken reflections through the open part of the canopy.
  // Offset with the ripple field, so a passing tail scatters the highlights.
  vec2 wind = (vUv + flow * 0.013 + impulse * 0.032) * vec2(49.0,139.0);
  wind.y += sin(wind.x * 0.84 + uTime * 0.73) * 0.66 + wind.x * 0.19;
  float reach = 1.0 - smoothstep(0.10, 0.40, abs(vUv.x - 0.42 + (vUv.y - 0.48)*0.48));
  float streaks = cloudNoise(wind + vec2(0.29, -0.52) * uTime);
  float flash = smoothstep(0.78, 0.99, streaks) * reach * sun;
  float alpha = wet * (min(0.055, fresnel * 0.32 + sky * sun * 0.048)
    + 0.27 * crest * smoothstep(-0.08,0.15,impulse.y - impulse.x)
    + 0.23 * sparkle * sun * sky + 0.24 * flash);
  vec3 reflected = mix(vec3(0.64, 0.87, 0.96), vec3(1.0, 1.0, 0.90), max(max(crest, flash),glint * sun));
  finalColor = vec4(reflected * alpha, alpha);
}`;

export class WaterGlaze {
  readonly view: Mesh<MeshGeometry, Shader>;
  private rect: WaterRect = { x: 0, y: 0, w: 1, h: 1 };
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  private readonly uniforms = new UniformGroup({
    uTime: { value: 0, type: "f32" },
    uWeather: { value: 0, type: "f32" },
    uSurfaceRect: { value: new Float32Array(4), type: "vec4<f32>" },
    uInteractionRect: { value: new Float32Array(4), type: "vec4<f32>" },
  });
  private readonly shader: Shader;

  constructor(mask: Texture, private readonly surface: Sprite, private readonly interaction: Sprite) {
    this.shader = Shader.from({ gl: { vertex, fragment }, resources: { opticsUniforms: this.uniforms, uMask: mask.source, uSurface: surface.texture.source, uInteraction: interaction.texture.source } });
    this.view = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.view.eventMode = "none";
  }

  resize(rect: WaterRect) {
    this.rect = rect;
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w, rect.h);
  }

  update(elapsed: number) {
    this.uniforms.uniforms.uTime = elapsed;
    this.mapSprite(this.surface, this.uniforms.uniforms.uSurfaceRect);
    this.mapSprite(this.interaction, this.uniforms.uniforms.uInteractionRect);
  }

  setWeather(weather: SunWeather) {
    this.uniforms.uniforms.uWeather = weather === "clouds" ? 0 : weather === "clear" ? 1 : 2;
  }

  destroy() {
    this.view.destroy();
    this.geometry.destroy();
    this.shader.destroy();
  }

  private mapSprite(sprite: Sprite, target: Float32Array) {
    target.set([(this.rect.x - sprite.x) / Math.max(1, sprite.width), (this.rect.y - sprite.y) / Math.max(1, sprite.height), this.rect.w / Math.max(1, sprite.width), this.rect.h / Math.max(1, sprite.height)]);
  }
}

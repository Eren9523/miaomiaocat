import { Filter, GlProgram, Matrix, UniformGroup, type FilterSystem, type Sprite, type Texture } from "pixi.js";
import { pondFilterVertex } from "./PondColorFilter";
import type { WaterRect } from "./waterDomain";

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uInteraction;
uniform sampler2D uSurface;
uniform sampler2D uDepth;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
uniform vec4 uPondRect;
uniform vec4 uWaveFrame;
uniform mat3 uWaveMatrix;
uniform mat3 uSurfaceMatrix;
void main() {
  vec2 waveUv = (uWaveMatrix * vec3(vTextureCoord, 1.0)).xy;
  vec2 surfaceUv = (uSurfaceMatrix * vec3(vTextureCoord, 1.0)).xy;
  vec2 world = waveUv * uWaveFrame.zw + uWaveFrame.xy;
  vec2 pondUv = (world - uPondRect.xy) / uPondRect.zw;
  vec2 wave = texture(uInteraction, waveUv).rg - vec2(128.0 / 255.0);
  vec2 flow = texture(uSurface, surfaceUv).rg - vec2(0.5);
  float edge = smoothstep(0.018, 0.05, texture(uDepth, pondUv).r);
  vec2 displacement = (wave * 30.0 + flow * vec2(9.0, 12.0)) * edge;
  vec4 original = texture(uTexture, vTextureCoord);
  vec4 shifted = texture(uTexture, clamp(vTextureCoord + displacement * uInputSize.zw, uInputClamp.xy, uInputClamp.zw));
  vec3 color = shifted.a >= max(0.01, original.a * 0.98) ? shifted.rgb / shifted.a : original.rgb / max(original.a, 0.0001);
  finalColor = vec4(color * original.a, original.a);
}`;

export class ShoreRefractionFilter extends Filter {
  private readonly mapping: UniformGroup<
    Record<"uPondRect" | "uWaveFrame", { value: Float32Array; type: "vec4<f32>" }> &
    Record<"uWaveMatrix" | "uSurfaceMatrix", { value: Matrix; type: "mat3x3<f32>" }>
  >;

  constructor(depth: Texture, private readonly surface: Sprite, private readonly interaction: Sprite) {
    const mapping = new UniformGroup({
      uPondRect: { value: new Float32Array([0, 0, 1, 1]), type: "vec4<f32>" },
      uWaveFrame: { value: new Float32Array([0, 0, 1, 1]), type: "vec4<f32>" },
      uWaveMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
      uSurfaceMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
    });
    super({ glProgram: GlProgram.from({ vertex: pondFilterVertex, fragment }), resources: { mapping, uDepth: depth.source, uSurface: surface.texture.source, uInteraction: interaction.texture.source }, padding: 28 });
    this.mapping = mapping;
  }

  resize(rect: WaterRect) {
    this.mapping.uniforms.uPondRect.set([rect.x, rect.y, rect.w, rect.h]);
    this.update();
  }

  update() {
    this.mapping.uniforms.uWaveFrame.set([this.interaction.x, this.interaction.y, Math.max(1, this.interaction.width), Math.max(1, this.interaction.height)]);
  }

  apply(manager: FilterSystem, input: Texture, output: Texture, clearMode: boolean) {
    manager.calculateSpriteMatrix(this.mapping.uniforms.uWaveMatrix, this.interaction);
    manager.calculateSpriteMatrix(this.mapping.uniforms.uSurfaceMatrix, this.surface);
    manager.applyFilter(this, input, output, clearMode);
  }
}

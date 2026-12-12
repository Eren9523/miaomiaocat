import { Filter, GlProgram, UniformGroup } from "pixi.js";
import { normalizeSceneColor, sceneColorMatrix, type SceneColor } from "./sceneColor";

export const pondFilterVertex = `
in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * uOutputFrame.zw * uInputSize.zw;
}`;
const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uRed;
uniform vec4 uGreen;
uniform vec4 uBlue;
uniform vec4 uTone;
void main() {
  vec4 pixel = texture(uTexture, vTextureCoord);
  vec4 source = vec4(pixel.rgb / max(pixel.a, 0.0001), 1.0);
  vec3 color = vec3(dot(uRed, source), dot(uGreen, source), dot(uBlue, source));
  if (abs(uTone.x) > 0.0001) {
    vec3 axis = normalize(vec3(1.0));
    color = color * cos(uTone.x) + cross(axis, color) * sin(uTone.x) + axis * dot(axis, color) * (1.0 - cos(uTone.x));
  }
  float brightness = clamp(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float shadow = 1.0 - smoothstep(0.08, 0.6, brightness);
  float highlight = smoothstep(0.45, 0.95, brightness);
  color += vec3(uTone.y * shadow + uTone.z * highlight) * 0.22;
  color = pow(max(color, vec3(0.0)), vec3(1.0 / uTone.w));
  finalColor = vec4(color * pixel.a, pixel.a);
}`;

type GradeUniforms = Record<"uRed" | "uGreen" | "uBlue" | "uTone", { value: Float32Array; type: "vec4<f32>" }>;

export class PondColorFilter extends Filter {
  private readonly grade: UniformGroup<GradeUniforms>;

  constructor() {
    const grade = new UniformGroup({
      uRed: { value: new Float32Array([1, 0, 0, 0]), type: "vec4<f32>" },
      uGreen: { value: new Float32Array([0, 1, 0, 0]), type: "vec4<f32>" },
      uBlue: { value: new Float32Array([0, 0, 1, 0]), type: "vec4<f32>" },
      uTone: { value: new Float32Array([0, 0, 0, 1]), type: "vec4<f32>" },
    });
    super({ glProgram: GlProgram.from({ vertex: pondFilterVertex, fragment }), resources: { grade } });
    this.grade = grade;
  }

  setColor(input: Partial<SceneColor>) {
    const value = normalizeSceneColor(input);
    const matrix = sceneColorMatrix(value);
    this.grade.uniforms.uRed.set([matrix[0], matrix[1], matrix[2], matrix[4]]);
    this.grade.uniforms.uGreen.set([matrix[5], matrix[6], matrix[7], matrix[9]]);
    this.grade.uniforms.uBlue.set([matrix[10], matrix[11], matrix[12], matrix[14]]);
    this.grade.uniforms.uTone.set([value.hue * Math.PI / 180, value.shadows, value.highlights, value.gamma]);
  }
}

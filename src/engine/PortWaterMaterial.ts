import { Mesh, MeshGeometry, Shader, Texture, UniformGroup } from "pixi.js";

import type { Point } from "./fishBehavior";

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
  // The activity mask intentionally excludes the spillway where fish cannot
  // swim. In this small channel quad, teal paint identifies that extra water;
  // warm stone and green moss fail the blue-minus-red test.
  return smoothstep(0.025, 0.10, rgb.g - rgb.r)
       * smoothstep(0.01, 0.065, rgb.b - rgb.r) * color.a;
}

void main() {
  float y = vLocal.y;
  // Inlet: a short sheet spreads at its landing. Outlet: an upstream fan
  // contracts into the notch, then carries a narrow current out of the pond.
  float inletWidth = mix(0.39, 0.53, smoothstep(0.65, 1.3, y));
  float outletWidth = mix(0.83, 0.34, smoothstep(-1.15, 0.2, y));
  float halfWidth = mix(inletWidth, outletWidth, uOutlet);
  float centre = sin(y * 3.8 - uTime * 1.1) * 0.014;
  float across = (vLocal.x - centre) / halfWidth;
  float side = 1.0 - smoothstep(0.72, 1.0, abs(across));
  float head = mix(smoothstep(-0.25, 0.05, y), smoothstep(-1.2, -0.6, y), uOutlet);
  float tail = 1.0 - smoothstep(mix(0.95, 1.0, uOutlet), mix(1.6, 1.85, uOutlet), y);
  vec2 uv = uOrigin + vLocal.x * uAcross + y * uDownstream;
  vec4 original = texture(uPond, uv);
  float wet = max(texture(uWaterMask, uv).a, channelWater(original));
  float mask = side * head * tail * wet;

  // Features travel downstream while the opening stays still.
  // Equal phase intervals spread farther apart as flow accelerates. A broad
  // outlet fan moves slowly; its narrow throat carries the faster current.
  float inletTravel = log(1.0 + max(y, 0.0) * 2.2) * 2.9;
  float outletTravel = (y < 0.0 ? y * 3.5 : log(1.0 + y * 2.0) * 1.75);
  float travel = mix(inletTravel, outletTravel, uOutlet) - uTime * mix(2.2, 1.15, uOutlet);
  float grain = noise(vec2(across * 7.0, travel));
  float bend = noise(vec2(across * 3.0 + 12.0, travel * 0.7));
  float filament = pow(max(0.0, sin(across * 13.0 + bend * 2.1)), 6.0);
  float broken = smoothstep(0.32, 0.78, grain);
  float glint = filament * broken;

  // Refract the existing watercolor locally; no tinted overlay slab. The
  // alpha water mask keeps displaced samples off the stone lips.
  vec2 offset = uAcross * (bend - 0.5) * 0.045
              + uDownstream * sin(travel * 3.0 + across * 5.0) * 0.018;
  vec4 shifted = texture(uPond, uv + offset * side);
  float safeSample = max(texture(uWaterMask, uv + offset * side).a, channelWater(shifted));
  vec4 water = mix(original, shifted, safeSample * 0.8);
  vec3 rgb = water.rgb / max(water.a, 0.001);
  rgb *= 1.0 - broken * filament * 0.06;
  rgb = mix(rgb, vec3(0.88, 0.95, 0.91), glint * mix(0.32, 0.2, uOutlet) * uDefinition);

  // Broken glints at the inlet landing. The outlet has no impact/splash head.
  float landing = exp(-pow((y - 0.91) / 0.075, 2.0));
  float flecks = smoothstep(0.56, 0.8, noise(vec2(across * 13.0, uTime * 2.4)));
  rgb = mix(rgb, vec3(0.91, 0.96, 0.92), landing * flecks * 0.27 * (1.0 - uOutlet) * uDefinition);
  float alpha = mask * water.a;
  finalColor = vec4(rgb * alpha, alpha) * vColor;
}`;

/** Shares the pond's WebGL context and existing textures; no canvas uploads. */
export class PortWaterMaterial {
  readonly view: Mesh<MeshGeometry, Shader>;
  private readonly geometry: MeshGeometry;
  private readonly uniforms = new UniformGroup({
    uTime: { value: 0, type: "f32" },
    uOutlet: { value: 0, type: "f32" },
    uDefinition: { value: 1, type: "f32" },
    uOrigin: { value: new Float32Array(2), type: "vec2<f32>" },
    uAcross: { value: new Float32Array(2), type: "vec2<f32>" },
    uDownstream: { value: new Float32Array(2), type: "vec2<f32>" },
  });
  private readonly shader: Shader;

  constructor(base: Texture, waterMask: Texture, outlet: boolean, definition = 1) {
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
        uWaterMask: waterMask.source,
      },
    });
    this.view = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.view.eventMode = "none";
  }

  setPlacement(mouth: Point, direction: Point, width: number, rect: PortRect) {
    const u = this.uniforms.uniforms;
    u.uOrigin.set([(mouth.x - rect.x) / rect.w, (mouth.y - rect.y) / rect.h]);
    // Container local +x is right of the downstream axis.
    u.uAcross.set([direction.y * width / rect.w, -direction.x * width / rect.h]);
    u.uDownstream.set([direction.x * width / rect.w, direction.y * width / rect.h]);
  }

  update(elapsed: number) {
    this.uniforms.uniforms.uTime = elapsed;
  }

  destroy() {
    this.view.destroy();
    this.geometry.destroy();
    // Programs are cached/shared by both ports. Textures have existing owners.
    this.shader.destroy();
  }
}

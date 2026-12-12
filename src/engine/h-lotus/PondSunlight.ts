import { Mesh, MeshGeometry, RenderTexture, Shader, Texture, UniformGroup, type Renderer } from "pixi.js";
import { LIGHT_LENSES, LIGHT_MAP_HEIGHT, LIGHT_MAP_WIDTH, LIGHT_PATTERN_SCALE, SUNLIGHT_MOTION, makeLightGrid, sunlightBedGLSL, sunlightCloudGLSL, type SunWeather } from "./sunlightField";
import { normalizeOptics, OPTICAL_DEPTH, SUN_FOCUS, waterOpticsGLSL, type WaterOptics } from "./waterOptics";

const transform = `
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
`;

const photonVertex = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
${transform}
uniform float uTime;
uniform vec2 uPatternScale;
out vec2 vSource;
vec2 lens(vec2 point, vec2 frequency, float amplitude, float phase) {
  return frequency * amplitude * cos(dot(point, frequency) + phase);
}
void main() {
  vSource = aUV;
  vec2 point = aUV * uPatternScale;
  float time = uTime * ${SUNLIGHT_MOTION.caustics.toFixed(2)};
  vec2 offset = ${LIGHT_LENSES.map(component => `lens(point, vec2(${component.horizontal.toFixed(6)}, ${component.vertical.toFixed(6)}), ${component.amplitude.toFixed(6)}, time * ${component.speed.toFixed(6)} + ${component.phase.toFixed(6)})`).join("\n              + ")};
  vec2 target = aPosition + offset / uPatternScale * vec2(${LIGHT_MAP_WIDTH}.0, ${LIGHT_MAP_HEIGHT}.0);
  vec3 projected = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(target, 1.0);
  gl_Position = vec4(projected.xy, 0.0, 1.0);
}`;

const photonFragment = `#version 300 es
precision highp float;
in vec2 vSource;
out vec4 finalColor;
void main() {
  vec2 horizontal = dFdx(vSource);
  vec2 vertical = dFdy(vSource);
  float density = abs(horizontal.x * vertical.y - horizontal.y * vertical.x) * ${LIGHT_MAP_WIDTH * LIGHT_MAP_HEIGHT}.0;
  float encoded = min(density, 16.0) / 16.0;
  finalColor = vec4(vec3(encoded), 1.0);
}`;

const vertex = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
${transform}
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vUv;
out vec4 vColor;
void main() {
  vUv = aUV;
  vColor = uColor * uWorldColorAlpha;
  vec3 projected = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(projected.xy, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uLightMap;
uniform sampler2D uBed;
uniform sampler2D uDepth;
uniform sampler2D uShadows;
uniform float uDepthEnabled;
uniform float uTime;
uniform float uStrength;
uniform float uWeather;
uniform float uCausticsEnabled;
uniform float uOpticalDepth;
uniform float uSunFocus;
${sunlightCloudGLSL}
${sunlightBedGLSL}
${waterOpticsGLSL}
void main() {
  vec2 bedUv = vUv;
  vec2 lightUv = vUv;
  float bedDepth = texture(uDepth, vUv).r;
  float focusCoverage = uDepthEnabled > 0.5 ? smoothstep(0.018, 0.075, bedDepth) : 1.0;
  vec2 texel = vec2(1.0 / ${LIGHT_MAP_WIDTH}.0, 1.0 / ${LIGHT_MAP_HEIGHT}.0);
  float density = texture(uLightMap, lightUv).r * 0.5;
  density += (texture(uLightMap, lightUv + vec2(texel.x, 0.0)).r
            + texture(uLightMap, lightUv - vec2(texel.x, 0.0)).r
            + texture(uLightMap, lightUv + vec2(0.0, texel.y)).r
            + texture(uLightMap, lightUv - vec2(0.0, texel.y)).r) * 0.125;
  float focus = max(0.0, density * 16.0 - 1.15);
  vec2 spread = texel * 3.5;
  float broadDensity = (texture(uLightMap, lightUv + vec2(spread.x, 0.0)).r
                      + texture(uLightMap, lightUv - vec2(spread.x, 0.0)).r
                      + texture(uLightMap, lightUv + vec2(0.0, spread.y)).r
                      + texture(uLightMap, lightUv - vec2(0.0, spread.y)).r) * 4.0;
  float broadFocus = max(0.0, broadDensity - 1.0);
  float shoulder = 0.62 * (1.0 - exp(-broadFocus * 0.65));
  float core = 5.2 * pow(1.0 - exp(-focus * 0.44), 1.15);
  vec2 penumbra = texel * (0.8 + bedDepth * 2.2);
  float shadow = texture(uShadows, lightUv).a * 0.4;
  shadow += (texture(uShadows, lightUv + vec2(penumbra.x, 0.0)).a
           + texture(uShadows, lightUv - vec2(penumbra.x, 0.0)).a
           + texture(uShadows, lightUv + vec2(0.0, penumbra.y)).a
           + texture(uShadows, lightUv - vec2(0.0, penumbra.y)).a) * 0.15;
  float sunMask = sunlightAt(lightUv, uTime, uWeather) * clamp(1.0 - shadow * 1.7, 0.0, 1.0);
  vec2 focusedLight = vec2(core, shoulder) * uStrength * uCausticsEnabled * focusCoverage;
  vec4 bed = texture(uBed, bedUv);
  // Filter only the submerged pigment. The koi, water glints and flowers
  // remain full resolution. Sample premultiplied colors at the bank.
  vec2 grain = vec2(2.6, 2.6) / vec2(textureSize(uBed, 0));
  vec4 wash = (texture(uBed, bedUv + grain) + texture(uBed, bedUv - grain)
            + texture(uBed, bedUv + vec2(grain.x, -grain.y))
            + texture(uBed, bedUv + vec2(-grain.x, grain.y))) * 0.25;
  vec4 mineral = mix(bed, wash, 0.72 * focusCoverage);
  vec3 albedo = mineral.rgb / max(mineral.a, 0.0001);
  vec3 color = illuminateBed(albedo, sunMask, focusedLight);
  if (uDepthEnabled > 0.5) {
    float sharpFocus = max(0.0, density * 16.0 - 1.05);
    // Soft roll-off keeps the caustic cores translucent in shallow water.
    float peakEnergy = 1.65 * (1.0 - exp(-0.82 * sharpFocus));
    float softEnergy = 0.12 * (1.0 - exp(-broadFocus * 0.65));
    float focusEnergy = (peakEnergy + softEnergy) * uSunFocus * uStrength * uCausticsEnabled * focusCoverage;
    float opticalDistance = bedDepth * uOpticalDepth;
    vec3 radiance = opticalBedRadiance(albedo, opticalDistance, sunMask, focusEnergy);
    float canopy = smoothstep(0.1, 0.68, length((vUv - vec2(0.42, 0.38)) * vec2(1.13,1.0)));
    float dapple = cloudNoise(vUv * 9.0 + vec2(0.0, uTime * 0.022));
    float shade = canopy * (0.40 + 0.60 * dapple);
    radiance *= mix(vec3(0.84,1.08,1.03), vec3(0.25,0.59,0.66),shade);
    radiance += vec3(0.004,0.018,0.021) * bedDepth;
    radiance *= 1.0 - min(0.56, shadow * 1.15);
    color = displayWaterRadiance(radiance);
  }
  float silhouette = texture(uBed, vUv).a;
  finalColor = vec4(color * silhouette, silhouette) * vColor;
}`;

export class PondSunlight {
  readonly view: Mesh<MeshGeometry, Shader>;
  private readonly uniforms = new UniformGroup({
    uTime: { value: 0, type: "f32" },
    uStrength: { value: 1, type: "f32" },
    uWeather: { value: 0, type: "f32" },
    uCausticsEnabled: { value: 1, type: "f32" },
    uDepthEnabled: { value: 0, type: "f32" },
    uOpticalDepth: { value: Number(OPTICAL_DEPTH.initial), type: "f32" },
    uSunFocus: { value: Number(SUN_FOCUS.initial), type: "f32" },
    uPatternScale: { value: new Float32Array(LIGHT_PATTERN_SCALE), type: "vec2<f32>" },
  });
  private readonly lightMap = RenderTexture.create({ width: LIGHT_MAP_WIDTH, height: LIGHT_MAP_HEIGHT, scaleMode: "linear", antialias: true });
  private readonly photonGeometry = new MeshGeometry(makeLightGrid());
  private readonly photonShader = Shader.from({ gl: { vertex: photonVertex, fragment: photonFragment }, resources: { lightUniforms: this.uniforms } });
  private readonly photons = new Mesh({ geometry: this.photonGeometry, shader: this.photonShader });
  private readonly geometry = new MeshGeometry({
    positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  private readonly shader: Shader;

  constructor(private readonly renderer: Renderer, bed: Texture, private readonly depth: Texture | null = null, shadows: Texture = Texture.EMPTY) {
    this.uniforms.uniforms.uDepthEnabled = Number(Boolean(depth));
    this.shader = Shader.from({ gl: { vertex, fragment }, resources: { lightUniforms: this.uniforms, uLightMap: this.lightMap.source, uBed: bed.source, uDepth: (depth ?? bed).source, uShadows: shadows.source } });
    this.view = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.view.eventMode = "none";
    this.photons.blendMode = "add";
    this.photons.eventMode = "none";
  }

  setCausticsEnabled(enabled: boolean) {
    this.uniforms.uniforms.uCausticsEnabled = Number(enabled);
  }

  setDepthEnabled(enabled: boolean) {
    this.uniforms.uniforms.uDepthEnabled = Number(enabled && Boolean(this.depth));
  }

  setOptics(value: WaterOptics) {
    const optics = normalizeOptics(value);
    this.uniforms.uniforms.uOpticalDepth = optics.depth;
    this.uniforms.uniforms.uSunFocus = optics.focus;
  }

  setWeather(weather: SunWeather) {
    this.uniforms.uniforms.uWeather = weather === "clouds" ? 0 : weather === "clear" ? 1 : 2;
  }

  resize(rect: { x: number; y: number; w: number; h: number }) {
    this.view.position.set(rect.x, rect.y);
    this.view.scale.set(rect.w, rect.h);
  }

  update(elapsed: number) {
    this.uniforms.uniforms.uTime = elapsed;
    this.renderer.render({ container: this.photons, target: this.lightMap, clear: true, clearColor: [0, 0, 0, 0] });
  }

  destroy() {
    this.view.destroy();
    this.photons.destroy();
    this.photonGeometry.destroy();
    this.photonShader.destroy();
    this.geometry.destroy();
    this.shader.destroy();
    this.lightMap.destroy(true);
  }
}

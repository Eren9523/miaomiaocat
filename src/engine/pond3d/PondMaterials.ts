import * as THREE from "three";

// Texture nodes include both domain endpoints. Manual bilinear interpolation
// matches PondSimulation.sample(), even without OES_texture_float_linear.
const fieldSampling = /* glsl */ `
uniform sampler2D uField;
uniform vec2 uTexel;
vec4 sampleField(vec2 p) {
  vec2 grid=clamp(p,0.0,1.0)*(1.0/uTexel-1.0);
  vec2 base=(floor(grid)+.5)*uTexel;
  vec2 f=fract(grid);
  return mix(mix(texture2D(uField,base),texture2D(uField,base+vec2(uTexel.x,0)),f.x),
    mix(texture2D(uField,base+vec2(0,uTexel.y)),texture2D(uField,base+uTexel),f.x),f.y);
}`;

// One shared height texture drives water geometry, refraction and the normal
// inspection. Plants sample the same simulation on the CPU, not a second clock.
export const waterVertex = /* glsl */ `
${fieldSampling}
varying vec2 vPondUv;
varying vec3 vWorld;
void main() {
  vPondUv = uv;
  vec3 p = position;
  p.y += sampleField(uv).r;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

export const waterFragment = /* glsl */ `
${fieldSampling}
uniform sampler2D uUnderwater;
uniform sampler2D uDepth;
uniform vec2 uResolution;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
uniform float uTime;
uniform float uInspect;
varying vec2 vPondUv;
varying vec3 vWorld;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
}
void main() {
  vec4 field = sampleField(vPondUv);
  if (field.b < .5) discard;
  vec2 stepUv=uTexel/(1.0-uTexel);
  float dx = (sampleField(vPondUv+vec2(stepUv.x,0)).r - sampleField(vPondUv-vec2(stepUv.x,0)).r) / (24.0*stepUv.x);
  float dz = (sampleField(vPondUv+vec2(0,stepUv.y)).r - sampleField(vPondUv-vec2(0,stepUv.y)).r) / (18.0*stepUv.y);
  vec3 normal = normalize(vec3(-dx, 1.0, -dz));
  if (uInspect > .5) { gl_FragColor = vec4(normal*.5+.5,1); return; }
  vec2 screen = gl_FragCoord.xy / uResolution;
  vec3 viewNormal = (viewMatrix * vec4(normal-vec3(0,1,0),0)).xyz;
  vec2 bentUv = clamp(screen + viewNormal.xy * .065, vec2(.001), vec2(.999));
  // Reject samples of the dry bank: refraction must not pull rocks into water.
  float sampledDepth = texture2D(uDepth, bentUv).x;
  vec4 viewPoint = uInverseProjection * vec4(bentUv*2.0-1.0, sampledDepth*2.0-1.0, 1.0);
  vec3 worldPoint = (uCameraWorld * vec4(viewPoint.xyz/viewPoint.w,1)).xyz;
  vec2 bedUv=worldPoint.xz/vec2(12.0,9.0)+.5;
  if (worldPoint.y > .015 || sampleField(bedUv).b < .5) {
    bentUv = screen;
    sampledDepth = texture2D(uDepth,bentUv).x;
    viewPoint = uInverseProjection * vec4(bentUv*2.0-1.0,sampledDepth*2.0-1.0,1.0);
    worldPoint = (uCameraWorld*vec4(viewPoint.xyz/viewPoint.w,1.0)).xyz;
  }
  float distanceInWater = max(.02, vWorld.y - min(worldPoint.y, -.02));
  vec3 transmission = exp(-vec3(.40,.12,.10)*distanceInWater);
  vec3 bed = texture2D(uUnderwater, bentUv).rgb;
  vec3 water = bed*transmission + vec3(.045,.18,.155)*(1.0-transmission);
  vec3 eye = normalize(cameraPosition-vWorld);
  float fresnel = .025 + .975*pow(1.0-max(dot(normal,eye),0.0),5.0);
  // A quiet, broad sky canopy reflection, not a white mirror or tiled sparkle.
  vec3 reflected = reflect(-eye,normal);
  float canopy = smoothstep(.38,.75,noise(reflected.xz*3.7+vWorld.xz*.12+vec2(1.4,2.8)));
  vec3 sky = mix(vec3(.56,.67,.63), vec3(.12,.22,.16), canopy*.8);
  water = mix(water, sky, clamp(fresnel*.75,0.0,.22));
  vec3 sun = normalize(vec3(-.45,1.0,.3));
  float glint = pow(max(dot(normal,normalize(sun+eye)),0.0),210.0);
  water += vec3(.8,.74,.52)*glint*.24;
  // Broad reflected light reacts to the same slopes as refraction. It makes a
  // low-amplitude passing ripple legible without drawing decorative ring sprites.
  float waveLight=clamp((-dx*.6+dz*.8)*.55,-.014,.018);
  water+=vec3(.54,.63,.48)*waveLight;
  float shore = 1.0-smoothstep(.04,.24,field.g);
  water += vec3(.04,.052,.04)*shore;
  gl_FragColor = vec4(water,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Art-directed, low-contrast caustics; the distortion reads the real wave
 * normals. This is an approximation, not a photon/CFD solver. */
export function bedMaterial(field: THREE.DataTexture, time: { value: number }) {
  return new THREE.ShaderMaterial({
    uniforms: { uField: { value: field }, uTime: time, uTexel: { value: new THREE.Vector2(1/field.image.width,1/field.image.height) } },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld;
      void main(){ vUv=uv; vWorld=(modelMatrix*vec4(position,1)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1); }`,
    fragmentShader: /* glsl */ `
      ${fieldSampling}
      uniform float uTime;
      varying vec2 vUv; varying vec3 vWorld;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
      void main(){
        vec4 f=sampleField(vUv); if(f.b<.5)discard;
        vec2 p=vWorld.xz;
        float sand=noise(p*3.0)*.7+noise(p*23.0)*.22+noise(p*110.0)*.08;
        float depth=f.g;
        vec3 col=mix(vec3(.22,.32,.245),vec3(.038,.155,.132),smoothstep(.1,.72,depth));
        col += (sand-.5)*.037;
        // Small submerged mineral grains, with irregular centres and soft edges.
        // Their contrast recedes with depth instead of covering the pool in noise.
        vec2 cell=floor(p*25.), local=fract(p*25.);
        float nearest=2., mineral=0.;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
          vec2 id=cell+vec2(float(i),float(j));
          vec2 offset=vec2(hash(id),hash(id+41.7));
          float d=length(vec2(float(i),float(j))+offset-local);
          if(d<nearest){nearest=d;mineral=hash(id+19.4);}
        }
        float grains=(smoothstep(.50,.10,nearest)-.45)*(mineral*.6+.4);
        col+=vec3(.11,.12,.085)*grains*mix(.7,.18,smoothstep(.12,.65,depth));
        vec2 grad=vec2(sampleField(vUv+vec2(.0105,0)).r-f.r, sampleField(vUv+vec2(0,.014)).r-f.r);
        vec2 q=p*7.8+grad*20.;
        float a=sin(q.x+sin(q.y*.9+uTime*.28));
        float b=sin(q.y+sin(q.x*.8-uTime*.23));
        float light=pow(max(0.,1.-abs(a+b)*.7),14.);
        float lightArea=smoothstep(.32,.82,noise(p*.42+1.3));
        col+=vec3(.10,.15,.12)*light*lightArea*.22;
        gl_FragColor=vec4(col,1);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Mineral/moss colour is tied to rock local position, so nothing scrolls on
 * land. MeshStandardMaterial still supplies real geometry lighting/shadows. */
export function rockMaterial(color: THREE.ColorRepresentation) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: .97 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vStone;");
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvStone=position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vStone;
      float stoneNoise(vec3 p) {return fract(sin(dot(p,vec3(12.9898,78.233,35.425)))*43758.5453);}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float grain=stoneNoise(floor(vStone*105.));
      float strata=sin(vStone.x*5.+sin(vStone.z*6.)+vStone.y*9.);
      diffuseColor.rgb*=.87+.14*grain+.06*strata;
      float moss=smoothstep(.05,.65,vStone.y)*smoothstep(.15,.8,sin(vStone.x*5.+vStone.z*8.));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.84,.48),moss*.42);`);
  };
  return material;
}

export function leafTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const fill = ctx.createRadialGradient(236,228,15,256,256,260);
  fill.addColorStop(0,"#82a467"); fill.addColorStop(.48,"#668d54"); fill.addColorStop(1,"#466b45");
  ctx.fillStyle=fill; ctx.fillRect(0,0,512,512);
  for(let i=0;i<23;i++){
    const a=i*Math.PI*2/23;
    ctx.strokeStyle="rgba(211,218,151,.25)"; ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(256,256);ctx.quadraticCurveTo(256+Math.cos(a+.045)*125,256+Math.sin(a+.045)*125,256+Math.cos(a)*255,256+Math.sin(a)*255);ctx.stroke();
    for(let j=1;j<6;j++){
      const r=j*39;
      ctx.strokeStyle="rgba(203,218,157,.12)";ctx.lineWidth=.85;
      ctx.beginPath();ctx.moveTo(256+Math.cos(a)*r,256+Math.sin(a)*r);
      ctx.quadraticCurveTo(256+Math.cos(a+.10)*(r+22),256+Math.sin(a+.10)*(r+22),256+Math.cos(a+.21)*(r+34),256+Math.sin(a+.21)*(r+34));ctx.stroke();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

export function shadowTexture() {
  const c=document.createElement("canvas");c.width=c.height=64;
  const ctx=c.getContext("2d")!;
  const g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,"rgba(19,36,25,.48)");g.addColorStop(.4,"rgba(19,36,25,.27)");g.addColorStop(1,"rgba(19,36,25,0)");
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
}

export const streamVertex = /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1);}`;
export const streamFragment = /* glsl */ `
uniform float uTime; uniform float uOutlet;
varying vec2 vUv;
void main(){
  float edge=smoothstep(0.,.12,vUv.x)*smoothstep(0.,.12,1.-vUv.x);
  float ribbon=pow(.5+.5*sin(vUv.x*23.+sin(vUv.y*5.-uTime*2.3)*2.),18.);
  float travel=pow(.5+.5*sin(vUv.y*17.-uTime*6.+sin(vUv.x*9.)*2.),14.);
  float broken=smoothstep(.15,.8,.5+.5*sin(vUv.y*7.-uTime*2.1+vUv.x*5.));
  float falling=(1.-uOutlet)*smoothstep(.35,.7,vUv.y);
  vec3 c=mix(vec3(.18,.30,.24),vec3(.72,.84,.72),ribbon*.32+travel*broken*.5+falling*.18);
  float endFade=smoothstep(0.,.09,vUv.y)*smoothstep(0.,.14,1.-vUv.y);
  float alpha=edge*endFade*(.24+ribbon*.21+travel*broken*.21+falling*.18)*(1.-uOutlet*.15);
  gl_FragColor=vec4(c,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

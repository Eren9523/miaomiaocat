import * as THREE from "three";

export const shoreEdge = (x: number) => -1.25 + .23 * Math.sin(x * 1.15) + .065 * Math.sin(x * 3.2);
export function shoreHeight(x: number, z: number) {
  const d = z - shoreEdge(x);
  const t = THREE.MathUtils.smoothstep(d, -.42, .95);
  return .23 * (1-t) - .74 * t + .028 * Math.sin(x*2.1+z) * Math.sin(z*2.7);
}

export const sharedWave = /* glsl */ `
uniform sampler2D uField;
uniform float uTime;
float wave(vec2 p) {
  vec2 grid=(clamp(p/vec2(12.,9.)+.5,0.,1.))*vec2(95.,71.);
  vec2 base=(floor(grid)+.5)/vec2(96.,72.);
  vec2 f=fract(grid), texel=1./vec2(96.,72.);
  return mix(mix(texture2D(uField,base).r,texture2D(uField,base+vec2(texel.x,0)).r,f.x),
    mix(texture2D(uField,base+vec2(0,texel.y)).r,texture2D(uField,base+texel).r,f.x),f.y);
}
`;

export const studyWaterVertex = /* glsl */ `
${sharedWave}
uniform mat4 textureMatrix;
varying vec4 vMirror;
varying vec3 vWorld;
void main() {
  vec3 p=position;
  vec3 w=(modelMatrix*vec4(p,1.)).xyz;
  p.z+=wave(w.xz);
  vMirror=textureMatrix*vec4(p,1.);
  vWorld=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`;

export const studyWaterFragment = /* glsl */ `
${sharedWave}
uniform sampler2D tDiffuse;
uniform sampler2D uBelow;
uniform sampler2D uDepth;
uniform vec2 uResolution;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
varying vec4 vMirror;
varying vec3 vWorld;
vec3 unproject(vec2 uv){
  float depth=texture2D(uDepth,uv).r;
  vec4 p=uInverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
  return (uCameraWorld*vec4(p.xyz/p.w,1.)).xyz;
}
void main(){
  float e=.025;
  vec2 slope=vec2(wave(vWorld.xz+vec2(e,0))-wave(vWorld.xz-vec2(e,0)),
    wave(vWorld.xz+vec2(0,e))-wave(vWorld.xz-vec2(0,e)))/(2.*e);
  // Small capillary motion is subordinate to the shared interaction field.
  slope+=vec2(sin(vWorld.x*6.+vWorld.z*3.+uTime*.8),cos(vWorld.z*7.-vWorld.x*2.-uTime*.65))*.006;
  vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
  vec2 screen=gl_FragCoord.xy/uResolution;
  vec3 below=unproject(screen);
  float thickness=max(0.,vWorld.y-below.y);
  vec3 vn=(viewMatrix*vec4(normal-vec3(0,1,0),0)).xyz;
  vec2 bend=clamp(screen+vn.xy*.10*smoothstep(0.,.3,thickness),.001,.999);
  vec3 bent=unproject(bend);
  if(bent.y>vWorld.y+.008){bend=screen;bent=below;}
  thickness=max(0.,vWorld.y-bent.y);
  vec3 transmission=exp(-vec3(.72,.24,.19)*thickness*1.5);
  vec3 color=texture2D(uBelow,bend).rgb*transmission+vec3(.025,.105,.084)*(1.-transmission);
  vec2 mirrorUv=vMirror.xy/vMirror.w+slope*.035;
  vec3 reflection=texture2D(tDiffuse,clamp(mirrorUv,.001,.999)).rgb;
  vec3 eye=normalize(cameraPosition-vWorld);
  float fresnel=.045+.955*pow(1.-max(dot(normal,eye),0.),5.);
  color=mix(color,reflection,clamp(fresnel,0.,.85));
  // A thin contact meniscus follows scene depth; no decorative rings on land.
  float contact=(1.-smoothstep(.006,.035,thickness))*step(.001,thickness);
  color=mix(color,color*.74,contact*.33);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Genuine albedo/normal/roughness maps, with a world-space wet band. */
export function stoneSurface(maps: THREE.Texture[], time: {value:number}, field: THREE.Texture, detail: {value:number}) {
  const material=new THREE.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughnessMap:maps[2],
    roughness:.94,normalScale:new THREE.Vector2(.65,.65),color:"#b4b2a2",envMapIntensity:.65});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTime=time; shader.uniforms.uField={value:field}; shader.uniforms.uDetail=detail;
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStoneWorld; varying vec3 vStoneNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvStoneWorld=(modelMatrix*vec4(position,1.)).xyz;vStoneNormal=normalize(transpose(inverse(mat3(modelMatrix)))*normal);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vStoneWorld; varying vec3 vStoneNormal; uniform float uDetail;\n${sharedWave}`)
      .replace('#include <map_fragment>',`
        vec3 triplanar=pow(abs(normalize(vStoneNormal)),vec3(5.));triplanar/=dot(triplanar,vec3(1.));
        vec3 st=vStoneWorld*.65;
        vec4 sampledDiffuseColor=texture2D(map,st.yz)*triplanar.x+texture2D(map,st.xz)*triplanar.y+texture2D(map,st.xy)*triplanar.z;
        diffuseColor*=sampledDiffuseColor;
      `)
      .replace('#include <color_fragment>',`#include <color_fragment>
        float waterY=wave(vStoneWorld.xz);
        float wet=1.-smoothstep(waterY+.025,waterY+.10,vStoneWorld.y);
        diffuseColor.rgb*=mix(1.,.48,wet);
      `)
      .replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness;
        float scannedRoughness=texture2D(roughnessMap,st.yz).g*triplanar.x+texture2D(roughnessMap,st.xz).g*triplanar.y+texture2D(roughnessMap,st.xy).g*triplanar.z;
        roughnessFactor=mix(roughnessFactor*scannedRoughness,.24,wet*.88);`)
      .replace('#include <normal_fragment_maps>',`
        vec3 nx=texture2D(normalMap,st.yz).xyz*2.-1.;
        vec3 ny=texture2D(normalMap,st.xz).xyz*2.-1.;
        vec3 nz=texture2D(normalMap,st.xy).xyz*2.-1.;
        nx.xy*=.45;ny.xy*=.45;nz.xy*=.45;
        vec3 triNormal=normalize(vec3(nx.z*sign(vStoneNormal.x),nx.x,nx.y)*triplanar.x+
          vec3(ny.x,ny.z*sign(vStoneNormal.y),ny.y)*triplanar.y+
          vec3(nz.x,nz.y,nz.z*sign(vStoneNormal.z))*triplanar.z);
        normal=normalize((viewMatrix*vec4(triNormal,0.)).xyz);
      `);
  };
  return material;
}

export function leafSurface() {
  const material=new THREE.MeshPhysicalMaterial({color:"#527341",roughness:.5,side:THREE.DoubleSide,
    clearcoat:.18,clearcoatRoughness:.38,envMapIntensity:.7});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vLeaf;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLeaf=position.xz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vLeaf;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float r=length(vLeaf)/.62, a=atan(vLeaf.y,vLeaf.x);
        float vein=pow(.5+.5*cos(a*23.+sin(r*9.+a*3.)*.10),65.);
        float fine=pow(.5+.5*sin(r*148.+sin(a*23.)*4.),30.);
        diffuseColor.rgb*=.80+.19*(1.-r)+.08*sin(a*3.+r*7.);
        diffuseColor.rgb+=vec3(.025,.035,.009)*vein*smoothstep(.07,.23,r);
        diffuseColor.rgb+=vec3(.008,.010,.003)*fine;
      `);
  };
  return material;
}

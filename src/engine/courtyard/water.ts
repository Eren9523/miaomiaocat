import * as T from "three";
import { Wash } from "./wash";
import type { PondLife } from "./PondLife";

const vertexShader = `
  varying vec3 world;
  varying vec2 lookup;
  uniform float seconds;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    p.y+=.65*sin(p.z*.032+seconds*1.6)+.34*sin(p.x*.064-seconds);
    world=p.xyz;
    lookup=vec2(p.x/1448.,p.z/(1086.*1.12))+.5;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const fragmentShader = `
  varying vec3 world;
  varying vec2 lookup;
  uniform sampler2D submerged,mirror,wake;
  uniform vec2 resolution;
  uniform float seconds;
  uniform vec2 inlet;
  uniform vec2 outlet;
  float line(float x,float k){return smoothstep(1.-k,1.,x);}
  vec3 flow(vec2 p,float time){
    vec3 a=vec3(dot(p,vec2(.049,.021)),dot(p,vec2(-.029,.063)),dot(p,vec2(.022,.093)));
    return sin(a+vec3(-time,time*.77,time*1.22)+.91*sin(a.zxy*.61+time*.43));
  }
  void main(){
    vec2 uv=gl_FragCoord.xy/resolution;
    vec2 p=world.xz;
    float t=seconds*.77;
    vec2 impulses=texture2D(wake,lookup).rg-vec2(128./255.);
    vec3 current=flow(p,t);
    vec3 detail=flow(p*2.72,-t*1.55);
    vec2 v=p-inlet;
    float r=length(v);
    float ring=sin(r*.31-t*8.9+current.y*.36)*exp(-r*.017);
    vec2 normal=(current.xy+.38*detail.yz)*.54+impulses*16.+ring*normalize(v+.01)*3.;
    vec2 delta=normal*vec2(.0015,.0023);
    vec3 below=texture2D(submerged,uv+delta).rgb;
    vec4 reflected=texture2D(mirror,uv-delta*4.).rgba;
    vec3 sky=mix(vec3(.74,.9,.94),vec3(.96,.97,.95),.5+.5*sin(p.x*.017+current.y*.6));
    vec3 glint=reflected.rgb+sky*(1.-reflected.a);
    // Low-contrast moving focal lines and intermittent streaks along wave crests.
    vec3 a=flow(p*.83+current.xy*6.,t*.69);
    float net=max(0.,1.-abs(a.x+a.y*.65+a.z*.27));
    float focus=net*net*net*net;
    float sun=line(current.y*.44+current.z*.38+detail.x*.22,.046);
    float sparkle=line(detail.y*.46+detail.z*.34+current.x*.28,.047);
    float ripples=clamp(length(impulses)*2.1,0.,.38);
    float depth=clamp(1.-dot(p/vec2(771.,599.),p/vec2(771.,599.)),0.,1.);
    vec3 c=mix(below,vec3(.04,.49,.49),.035+depth*.04);
    c*=1.+.16*focus+.058*a.x+.024*detail.b;
    c=mix(c,glint,.032+reflected.a*.18+.019*current.x);
    c+=vec3(.95,.99,.92)*(.32*sun+.38*sparkle+.067*line(a.x,.027)*line(a.y,.38)+ripples+.32*max(0.,ring));
    c+=vec3(.7,.86,.87)*(.19*exp(-length(p-outlet)*.015)+.35*exp(-r*.051));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

// A reflected camera is equivalent to reflecting the garden through y=0.
// Render only the geometry above the water into the reduced reflection buffer.
export class ClearWater {
  private wash = new Wash();
  private below = new T.WebGLRenderTarget(1, 1);
  private reflection = new T.WebGLRenderTarget(1, 1);
  private wake: T.CanvasTexture;
  readonly mesh;
  private last = -1;
  constructor(life: PondLife) {
    this.wake = new T.CanvasTexture(life.waves.displacement.texture.source.resource as HTMLCanvasElement);
    this.wake.flipY = false;
    this.wake.generateMipmaps = false;
    this.wake.minFilter = T.LinearFilter;
    const point = (p: { x: number; y: number }) => new T.Vector2(p.x - 724, (p.y - 543) * 1.12);
    const material = new T.ShaderMaterial({
      uniforms: {
        resolution: { value: new T.Vector2() },
        seconds: { value: 0 },
        submerged: { value: this.below.texture },
        mirror: { value: this.reflection.texture },
        wake: { value: this.wake },
        inlet: { value: point(life.flow.inlet) },
        outlet: { value: point(life.flow.outlet) },
      },
      vertexShader,
      fragmentShader,
    });
    this.mesh = new T.Mesh(new T.PlaneGeometry(2400, 2100, 96, 80).rotateX(-Math.PI / 2), material);
    this.mesh.name = "清池";
  }
  cacheShadows(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    this.mesh.visible = false;
    renderer.setRenderTarget(this.reflection);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.mesh.visible = true;
  }
  setSpring(impact: T.Vector3) {
    this.mesh.material.uniforms.inlet.value.set(impact.x, impact.z);
    this.last = -1;
  }
  resize(w: number, h: number) {
    this.below.setSize(w, h);
    this.wash.resize(w, h);
    this.reflection.setSize(Math.ceil(w * 0.45), Math.ceil(h * 0.45));
    this.mesh.material.uniforms.resolution.value.set(w, h);
    this.last = -1;
  }
  render(
    renderer: T.WebGLRenderer,
    camera: T.Camera,
    under: T.Scene,
    scene: T.Scene,
    garden: T.Group,
    t: number,
    moving: boolean,
  ) {
    this.mesh.material.uniforms.seconds.value = t;
    this.wake.needsUpdate = true;
    renderer.setRenderTarget(this.below);
    renderer.render(under, camera);
    if (moving || t - this.last > 0.1) {
      this.last = t;
      this.mesh.visible = false;
      garden.scale.y = -1;
      renderer.setRenderTarget(this.reflection);
      renderer.render(scene, camera);
      garden.scale.y = 1;
      this.mesh.visible = true;
    }
    renderer.setRenderTarget(this.wash.buffer);
    renderer.render(scene, camera);
    this.wash.render(renderer);
  }
  destroy() {
    this.wash.destroy();
    this.below.dispose();
    this.reflection.dispose();
    this.wake.dispose();
  }
}

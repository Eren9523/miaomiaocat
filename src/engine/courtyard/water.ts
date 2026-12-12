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
  uniform vec2 tone;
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
    vec2 normal=(current.xy+.38*detail.yz)*.42+impulses*12.+ring*normalize(v+.01)*3.;
    vec2 delta=normal*vec2(.00072,.0011);
    vec3 below=texture2D(submerged,uv+delta).rgb;
    vec4 reflected=texture2D(mirror,uv-delta*6.).rgba;
    vec3 sky=mix(vec3(.25,.63,.92),vec3(.88,.98,.96),.5+.5*sin(p.x*.017+current.y*.6));
    vec3 glint=reflected.rgb+sky*(1.-reflected.a);
    // Low-contrast moving focal lines and intermittent streaks along wave crests.
    vec3 a=flow(p*.83+current.xy*6.,t*.69);
    float net=max(0.,1.-abs(a.x+a.y*.65+a.z*.27));
    float focus=net*net*net*net;
    float sun=line(current.y*.44+current.z*.38+detail.x*.22,.029);
    float sparkle=line(detail.y*.46+detail.z*.34+current.x*.28,.032);
    float ripples=clamp(length(impulses)*2.1,0.,.38);
    float depth=clamp(1.-dot(p/vec2(771.,599.),p/vec2(771.,599.)),0.,1.);
    // The bed is cool even in the shallows. Preserve the warm and ivory koi markings.
    float pigment=1.-smoothstep(.004,.135,below.g-below.r);
    vec3 c=mix(below,vec3(.021,.42,.49),.049+depth*.084);
    c*=1.+.116*focus+.04*a.x+.011*detail.b;
    c=mix(c,glint,.045+reflected.a*.106+.018*current.x);
    c+=vec3(.9,1.,1.)*(.44*sun+.45*sparkle+.073*line(a.x,.033)*line(a.y,.4)+ripples+.29*max(0.,ring));
    c+=vec3(.7,.89,.97)*(.12*exp(-length(p-outlet)*.015)+.35*exp(-r*.051));
    c=mix(c,below*vec3(1.,.975,.98),pigment*.84);
    // A moving ribbon under the sun and moon, broken by the same waves as the reflections.
    vec3 viewRay=normalize(cameraPosition-world);
    float lane=(viewRay.x+.258+normal.x*.071)*10.;
    float shimmer=exp(-lane*lane)*smoothstep(.6,1.3,sin(p.y*.216+current.x*1.8+t*.6)+.64*detail.y)*(.68+.32*current.y);
    vec3 dusk=c*vec3(1.02,.85,.78)+vec3(.024,.007,.021);
    dusk+=vec3(1.,.524,.14)*(.48*shimmer+.083*exp(-lane*lane*.41))*(1.-pigment);
    vec3 night=c*mix(vec3(.032,.18,.45),vec3(.88,.79,1.),pigment)+vec3(.002,.007,.05);
    night+=vec3(.4,.86,1.)*(.39*shimmer+.039*focus+.52*sun+.55*sparkle+.82*ripples)*(1.-pigment);
    c=mix(c,dusk,tone.x);
    c=mix(c,night,tone.y);
    // Short-lived sun stars in world space. The glints stay on the pond during a pan.
    vec2 cell=p/vec2(103.,108.);
    float seed=fract(dot(floor(cell),vec2(.7521,.4593)));
    vec2 d=abs(fract(cell)-.5-.31*sin(vec2(87.,33.)*seed+current.y*.063));
    float star=pow(max(0.,sin(seed*71.+seconds*(1.31+seed))),19.);
    float crossRay=min(d.x*7.5+d.y,d.y*7.5+d.x);
    c+=vec3(1.,.96,.75)*star*(1.-smoothstep(.045,.154,crossRay))*(1.-pigment);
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
  constructor(life: PondLife, tone: T.Vector2) {
    this.wake = new T.CanvasTexture(life.waves.displacement.texture.source.resource as HTMLCanvasElement);
    this.wake.flipY = false;
    this.wake.generateMipmaps = false;
    this.wake.minFilter = T.LinearFilter;
    const point = (p: { x: number; y: number }) => new T.Vector2(p.x - 724, (p.y - 543) * 1.12);
    const material = new T.ShaderMaterial({
      uniforms: {
        tone: { value: tone },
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
    horizon: T.Group,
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
      horizon.visible = false;
      garden.scale.y = -1;
      renderer.setRenderTarget(this.reflection);
      renderer.render(scene, camera);
      horizon.visible = true;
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

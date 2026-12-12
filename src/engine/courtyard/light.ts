import * as T from "three";
import { pos, seeded } from "./ink";

export type TimeOfDay = "day" | "dusk" | "night";
export function sceneTime(): TimeOfDay {
  const value = new URLSearchParams(window.location.search).get("light");
  return value === "day" || value === "night" ? value : "dusk";
}

// Two blend weights, shared only by materials owned by this instance.
// Keeping the blend continuous allows quick successive taps to reverse a transition.
export class Daylight {
  readonly tone = new T.Vector2();
  readonly clock = { value: 0 };
  readonly uniforms = { tone: { value: this.tone }, clock: this.clock };
  private readonly target = new T.Vector2();
  private readonly start = new T.Vector2();
  private change = 0;
  constructor() {
    this.choose(sceneTime());
    this.tone.copy(this.target);
  }
  choose(key: TimeOfDay) {
    this.start.copy(this.tone);
    this.target.set(key === "dusk" ? 1 : 0, key === "night" ? 1 : 0);
    this.change = 0;
  }
  tick(dt: number, still: boolean) {
    this.clock.value += dt;
    this.change = Math.min(1, this.change + (still ? 1 : dt * 0.84));
    const u = this.change;
    this.tone.lerpVectors(this.start, this.target, u * u * (3 - 2 * u));
  }
  bind(obj: T.Object3D) {
    obj.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial && !o.material.userData.koi)
        o.material.userData.tone = this.tone;
    });
  }
}

// Point sprites have a hard bright centre and an additive coloured halo.
// Project the glow from world positions so it follows the lamp even during an orbit.
export function lanternLight(garden: T.Group, time: Daylight) {
  const rng = seeded(671);
  const count = 84;
  const points = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3);
  points.setAttribute("position", positions);
  const lamp = new T.Points(
    points,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { ...time.uniforms, height: { value: 900 } },
      vertexShader: `
       uniform float height,clock;
       uniform vec2 tone;
       varying float bright,lantern;
       void main(){
         float id=float(gl_VertexID);
         lantern=1.-step(.5,id);
         vec4 eye=modelViewMatrix*vec4(position,1.);
         float flicker=.5+.5*cos(id*173.21+clock*(1.4+fract(id*.435)));
         bright=(tone.x*.44+tone.y*.78)*mix(.08+.92*flicker*flicker,.86+.08*flicker,lantern);
         eye.z+=lantern*52.;
         gl_Position=projectionMatrix*eye;
         gl_PointSize=clamp(height*projectionMatrix[1][1]*mix(10.+11.*flicker,160.,lantern)/max(1.,-eye.z),1.,270.);
       }`,
      fragmentShader: `
       varying float bright,lantern;
       void main(){
         float r=length(gl_PointCoord-.5)*2.;
         float light=pow(max(0.,1.-r),3.);
         vec3 fire=vec3(1.,.83,.24)*light+vec3(1.,.99,.72)*(1.-smoothstep(.045,.17,r));
         gl_FragColor=vec4(mix(fire,vec3(1.,.37,.066)*light,lantern)*bright,1.);
       }`,
    }),
  );
  lamp.frustumCulled = false;
  garden.add(lamp);
  const flight = Array.from({ length: count }, () => [
    rng() * 1450 - 725,
    rng() * 154 + 15,
    rng() * 830 - 480,
    rng() * 6.28,
  ]);
  const courtyard = pos(414, 172, 323),
    bridge = pos(487, 134, 388);
  return (moon: boolean, height: number, still: boolean) => {
    const t = still ? 0 : time.clock.value;
    lamp.visible = time.tone.lengthSq() > 0.001;
    if (!lamp.visible) return;
    lamp.material.uniforms.height.value = height;
    const p = moon ? courtyard : bridge;
    positions.setXYZ(0, p.x, p.y, p.z);
    for (let i = 1; i < count; i++) {
      const [x, y, z, k] = flight[i];
      positions.setXYZ(
        i,
        x + 37 * Math.sin(k + t * 0.46),
        y + 13 * Math.cos(k + t * 1.12) + 10 * Math.sin(t * 0.55 + 2 * k),
        z + 24 * Math.sin(k * 5 + t * 0.37),
      );
    }
    positions.needsUpdate = true;
  };
}

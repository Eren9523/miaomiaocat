import { Sprite, Texture } from "pixi.js";

import type { Point } from "./fishBehavior";

/**
 * Procedural "waterfall inflow" rendered by a raw WebGL fragment shader into a
 * small offscreen canvas, then shown as a Pixi Texture (same offscreen-canvas
 * pattern WaterRipples uses — no Pixi shader plumbing).
 *
 * Adapted from the Water Lab shader: water strands (scrolling fbm), a churn +
 * expanding rings where the inflow disperses into the pond, foam, and a depth
 * shade. It renders in flow-local space — v runs 0 (mouth) -> 1 (downstream) —
 * so the caller rotates the sprite to the actual inlet flow direction.
 *
 * Output is PREMULTIPLIED (rgb * a, a) so it composites cleanly over the pond.
 */

// Flip V so canvas TOP (texture v=0) is the mouth (shader yy=0) and the image
// runs downstream toward the bottom — the sprite is anchored at the mouth and
// rotated so its local +y points along the inlet flow direction.
const VERT = `attribute vec2 aPos;varying vec2 vUv;
void main(){vUv=vec2(aPos.x*0.5+0.5,0.5-aPos.y*0.5);gl_Position=vec4(aPos,0.0,1.0);}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uTime,uSpeed,uDensity,uTurb,uFoam,uBright,uDepth,uAlpha;
uniform vec3 uDeep,uMid,uLite,uWhite;

vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.0-1.0;}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
  return mix(mix(dot(hash2(i),f),dot(hash2(i+vec2(1,0)),f-vec2(1,0)),u.x),
             mix(dot(hash2(i+vec2(0,1)),f-vec2(0,1)),dot(hash2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int k=0;k<4;k++){v+=a*vnoise(p);p*=2.02;a*=0.5;}return v;}

void main(){
  float x=vUv.x;
  float yy=vUv.y;                      // 0 mouth -> 1 downstream (sprite rotated to flow)

  // Tapered tongue: narrow at the gap, fans only slightly downstream (a near-
  // parallel pour reads as a spout, not a wide fan), soft edges.
  float halfW=mix(0.10,0.17,pow(clamp(yy,0.0,1.0),0.85));
  float centre=0.5
    +0.018*fbm(vec2(yy*5.2-uTime*0.18,3.7))
    +0.009*sin(yy*9.0-uTime*0.65);
  float wob=0.014*fbm(vec2(yy*8.0-uTime*0.24,7.1));
  float dcol=abs(x-centre)-(halfW+wob);
  float aa=0.07;                       // broad feather: no hard rectangular sides
  float colMask=1.0-smoothstep(-aa,aa,dcol);
  // Fade the head and tail so neither end has a hard cut across the tongue.
  colMask*=smoothstep(0.0,0.09,yy)*(1.0-smoothstep(0.68,1.0,yy));

  // The tongue is just the tapered column now — the old bright dispersion bulb at
  // the tail read as a glowing green arrowhead, so it's gone; the tail fades out.
  float mask=colMask;
  float edgeFade=smoothstep(0.0,0.05,halfW-abs(x-0.5));

  // Water strands.
  float turbX=uTurb*(fbm(vec2(x*5.0,yy*3.0-uTime*0.35))-0.5)*(0.6+yy);
  vec2 sp=vec2((x+turbX)*uDensity, yy*uDensity*0.34-uTime*uSpeed*6.0);
  float bse=clamp((0.6*fbm(sp)+0.4*fbm(sp*vec2(1.9,1.0)+11.0))*0.5+0.5,0.0,1.0);
  float crest=smoothstep(0.55,0.90,bse);
  float shade=1.0-smoothstep(0.20,0.60,bse);
  float lum=clamp(bse*uBright,0.0,1.0);
  lum=mix(0.5,lum,colMask); crest*=colMask; shade*=colMask;

  // Churn + expanding rings where the inflow meets the pond.
  float band=1.0-smoothstep(0.0,0.06,abs(yy-0.72));
  float wide=1.0-smoothstep(0.05,0.34,abs(x-0.5));
  float churn=smoothstep(0.45,0.85,fbm(vec2(x*20.0,uTime*1.5)+7.0))*band*wide;
  float r=length((vec2(x,yy)-vec2(0.5,0.73))*vec2(1.0,2.6));
  float rn=0.02*fbm(vec2(atan(yy-0.73,x-0.5)*3.0,uTime));
  float rings=0.0;
  for(int i=0;i<3;i++){
    float ph=fract(uTime*0.40+float(i)*0.34);
    rings+=(1.0-smoothstep(0.0,0.032,abs(r-(ph*0.30+rn))))*(1.0-ph);
  }
  rings*=(1.0-smoothstep(0.0,0.34,r))*step(0.64,yy)*0.08;

  float lip=(1.0-smoothstep(0.0,0.12,yy))*edgeFade;
  float bub=smoothstep(0.45,0.9,fbm(vec2(x*20.0,yy*16.0-uTime*0.9)));
  float impact=(1.0-smoothstep(0.0,0.10,abs(yy-0.72)))*bub*edgeFade;
  float foam=clamp(lip*0.8+churn*1.2+impact*0.5,0.0,1.0)*uFoam;

  vec3 c=mix(uDeep,uMid,smoothstep(0.05,0.5,lum));
  c=mix(c,uLite,smoothstep(0.5,0.95,lum));
  c+=uLite*crest*0.14;
  c=mix(c,uDeep*0.55,shade*uDepth*0.70);
  c*=0.95+0.09*vnoise(vUv*vec2(200.0,220.0));
  c+=uLite*rings*0.7;
  c=mix(c,uWhite,foam*0.4);

  // Translucent so the pond's jade crackle shows THROUGH the pour instead of it
  // sitting on top as an opaque teal slab.
  gl_FragColor=vec4(c*mask, mask)*uAlpha;    // premultiplied
}`;

type Uniforms = Record<string, WebGLUniformLocation | null>;

export class InletWaterShader {
  readonly texture: Texture;
  /** The sprite the caller adds to the scene (on top of the existing port). */
  readonly view: Sprite;

  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext | null;
  private readonly program: WebGLProgram | null = null;
  private readonly uniforms: Uniforms = {};
  private readonly aspect: number;
  private ok = false;

  constructor(width = 160, height = 256) {
    this.aspect = height / width;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
    this.texture = Texture.from(this.canvas);
    // The offscreen context writes premultiplied colour; tell Pixi not to
    // premultiply again on upload.
    this.texture.source.alphaMode = "premultiplied-alpha";
    this.view = new Sprite(this.texture);
    this.view.anchor.set(0.5, 0.06); // mouth sits just past the sprite's top edge
    this.view.eventMode = "none";
    this.view.alpha = 0.3;

    const gl = this.gl;
    if (gl) {
      try {
        const compile = (type: number, src: string) => {
          const s = gl.createShader(type);
          if (!s) throw new Error("shader");
          gl.shaderSource(s, src);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "compile");
          return s;
        };
        const prog = gl.createProgram();
        if (!prog) throw new Error("program");
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
        gl.useProgram(prog);
        this.program = prog;

        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(prog, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        for (const name of ["uTime", "uSpeed", "uDensity", "uTurb", "uFoam", "uBright", "uDepth", "uAlpha", "uDeep", "uMid", "uLite", "uWhite"]) {
          this.uniforms[name] = gl.getUniformLocation(prog, name);
        }
        // Darker, less saturated than the Water-Lab preset so the strands sit
        // just a touch brighter than the jade pond instead of glowing mint at
        // the edges.
        gl.uniform3f(this.uniforms.uDeep, 0.16, 0.31, 0.28);
        gl.uniform3f(this.uniforms.uMid, 0.4, 0.59, 0.53);
        gl.uniform3f(this.uniforms.uLite, 0.74, 0.86, 0.79);
        gl.uniform3f(this.uniforms.uWhite, 0.92, 0.97, 0.94);
        // Params from the tuned "写意水彩" preset, toned down to blend into the
        // jade pond rather than glow as a saturated teal slab.
        gl.uniform1f(this.uniforms.uSpeed, 0.3);
        gl.uniform1f(this.uniforms.uDensity, 40);
        gl.uniform1f(this.uniforms.uTurb, 0.035);
        gl.uniform1f(this.uniforms.uFoam, 0.38);
        gl.uniform1f(this.uniforms.uBright, 1.06);
        gl.uniform1f(this.uniforms.uDepth, 0.82);
        gl.uniform1f(this.uniforms.uAlpha, 0.26);

        gl.viewport(0, 0, width, height);
        gl.disable(gl.BLEND); // write premultiplied colour straight to the canvas
        gl.clearColor(0, 0, 0, 0);
        this.ok = true;
      } catch (error) {
        console.error("[KoiPond] inlet water shader failed to build", error);
        this.ok = false;
      }
    }
  }

  /**
   * Place the tongue at the inlet mouth, oriented along the flow direction.
   * `worldWidth` is the on-screen width of the tongue's widest span.
   */
  setPlacement(mouth: Point, dir: Point, worldWidth: number) {
    const len = Math.max(0.0001, Math.hypot(dir.x, dir.y));
    const fx = dir.x / len;
    const fy = dir.y / len;
    this.view.position.set(mouth.x, mouth.y);
    // Align the sprite's local +y (down) with the flow direction.
    this.view.rotation = -Math.atan2(fx, fy);
    // Uniform scale (keeps the churn rings circular). `worldWidth` is the sprite
    // width; height follows the canvas aspect so the pour stays short.
    this.view.width = worldWidth;
    this.view.height = worldWidth * this.aspect;
  }

  update(timeSeconds: number) {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    gl.useProgram(this.program);
    gl.uniform1f(this.uniforms.uTime, timeSeconds);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.texture.source.update();
  }

  destroy() {
    this.view.destroy();
    this.texture.destroy(true);
  }
}

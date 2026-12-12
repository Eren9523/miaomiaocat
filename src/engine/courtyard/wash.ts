import * as T from "three";

// Narrow ink accents belong on the shadow side of a silhouette.
// We operate on the resolved linear colour buffer so thin blades stay legible.
const fragmentShader = `
 varying vec2 p;
 uniform sampler2D image;
 uniform vec2 texel;
 float value(vec3 c){return dot(c, vec3(.25,.6,.15));}
 void main(){
   vec3 c=texture2D(image,p).rgb;
   vec2 d=texel*1.02;
   vec3 a=texture2D(image,p+vec2(d.x,0.)).rgb;
   vec3 b=texture2D(image,p-vec2(d.x,0.)).rgb;
   vec3 e=texture2D(image,p+vec2(0.,d.y)).rgb;
   vec3 f=texture2D(image,p-vec2(0.,d.y)).rgb;
   float edge=max(length(a-b),length(e-f));
   float v=value(c), border=max(max(value(a),value(b)),max(value(e),value(f)))-v;
   float ink=smoothstep(.17,.69,edge)*smoothstep(.036,.36,border)*smoothstep(.12,.45,value(a+b+e+f)*.25);
   c=mix(c,(a+b+e+f)*.25,.09);
   c=mix(vec3(value(c)),c,1.07);
   c=c*vec3(1.015,1.,.984)+vec3(.007,.010,.015);
   c=mix(c,vec3(.014,.037,.043),ink*.51*(1.-smoothstep(.22,.65,v)));
   vec2 uv=p-.5;
   c*=1.-smoothstep(.077,.57,dot(uv,uv))*.24;
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }
`;

export class Wash {
  readonly buffer = new T.WebGLRenderTarget(1, 1, { samples: 2 });
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private shader = new T.ShaderMaterial({
    uniforms: { image: { value: this.buffer.texture }, texel: { value: new T.Vector2() } },
    vertexShader: "varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  private surface = new T.Mesh(new T.PlaneGeometry(2, 2), this.shader);
  constructor() {
    this.scene.add(this.surface);
  }
  resize(w: number, h: number) {
    this.buffer.setSize(w, h);
    this.shader.uniforms.texel.value.set(1 / w, 1 / h);
  }
  render(renderer: T.WebGLRenderer) {
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
  destroy() {
    this.shader.dispose();
    this.surface.geometry.dispose();
    this.buffer.dispose();
  }
}

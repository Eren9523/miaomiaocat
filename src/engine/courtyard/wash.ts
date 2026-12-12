import * as T from "three";

// Derive edge colour, pigment accumulation and an irregular paper edge from
// the current moving view. No background, vignette texture or rim artwork.
const fragmentShader = `
 varying vec2 p;
 uniform sampler2D image;
 uniform vec2 texel;
 float hash(vec2 v){
   vec3 p3=fract(vec3(v.xyx)*.1031);
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 v){
   vec2 k=floor(v);vec2 f=fract(v);f=f*f*(3.-2.*f);
   return mix(mix(hash(k),hash(k+vec2(1.,0.)),f.x),mix(hash(k+vec2(0.,1.)),hash(k+vec2(1.,1.)),f.x),f.y);
 }
 float lum(vec3 v){return dot(v,vec3(.28,.56,.16));}
 void main(){
   vec2 sheet=p*vec2(1200.,900.);
   float fiber=hash(gl_FragCoord.xy)-.5;
   float grain=noise(sheet*.42)-.5;
   float stain=noise(sheet*.078)-.5;
   float pulp=stain+.4*grain+.43*(noise(sheet*.18)-.5);
   vec2 uv=p+vec2(pulp,grain+.6*stain)*min(texel,vec2(.0014))*.68;
   vec3 c=texture2D(image,uv).rgb;
   vec2 o=texel*1.27;
   vec3 a=texture2D(image,uv+vec2(o.x,0.)).rgb;
   vec3 b=texture2D(image,uv-vec2(o.x,0.)).rgb;
   vec3 d=texture2D(image,uv+vec2(0.,o.y)).rgb;
   vec3 e=texture2D(image,uv-vec2(0.,o.y)).rgb;
   vec3 average=(a+b+d+e)*.25;
   float contrast=abs(lum(a-b))+abs(lum(d-e));
   float line=smoothstep(.09,.76,contrast)*(.69+.29*pulp);
   c=mix(c,average,.09);
   // Lift pale washes toward warm paper, leaving the ink of eyes and scales.
   float value=lum(c);
   float green=clamp((c.g-c.r)*2.,0.,1.);
   float pale=.032+.091*smoothstep(.08,.85,value);
   vec3 rice=vec3(1.,.941,.819);
   c=mix(c,rice,pale*(.98-green*.39));
   float pigment=1.-smoothstep(.02,.23,c.g-c.r)*smoothstep(.02,.14,c.b-c.r)*.87;
   c*=1.+(fiber*.091+grain*.099+pulp*.083)*pigment;
   c=mix(c,vec3(.063,.034,.018),line*.6);
   vec2 r=abs(2.*p-1.);
   float dist=pow(pow(r.x,4.2)+pow(r.y,4.2),1./4.2);
   float edge=dist+.052*(noise(sheet*.022)-.5)+.049*pulp+.024*fiber;
   float alpha=(1.-smoothstep(.922,1.006,edge))*(1.-smoothstep(.978,1.,max(r.x,r.y)));
   gl_FragColor=vec4(c,alpha);
   #include <colorspace_fragment>
   gl_FragColor.rgb*=alpha;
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

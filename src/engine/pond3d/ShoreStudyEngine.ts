import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { PondSimulation } from "./PondSimulation";
import { PondFrameClock } from "./PondFrameClock";
import { streamGeometry } from "./PondGeometry";
import { streamFragment, streamVertex } from "./PondMaterials";
import { leafSurface, shoreHeight, stoneSurface, studyWaterFragment, studyWaterVertex } from "./ShoreStudyMaterials";

type Options={signal:AbortSignal;onError:(message:string)=>void};

/** A local material/space acceptance scene. It intentionally has no fish,
 * account state, repeated bank ring, or dependencies on the rejected art atlas. */
export class ShoreStudyEngine {
  private readonly renderer:THREE.WebGLRenderer;
  private readonly scene=new THREE.Scene();
  private readonly camera=new THREE.PerspectiveCamera(37,1,.08,60);
  private readonly below=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true});
  private readonly sim=new PondSimulation();
  private readonly field:THREE.DataTexture;
  private readonly water:Reflector;
  private readonly time={value:0};
  private readonly detail={value:0};
  private readonly textures=new Set<THREE.Texture>();
  private readonly above=new THREE.Group();
  private readonly clock=new PondFrameClock();
  private readonly sun=new THREE.DirectionalLight("#fff2d5",1.6);
  private readonly observer:ResizeObserver;
  private leaf:THREE.Mesh|null=null;
  private frame=0;
  private paused=true;
  private waterEnabled=true;
  private dirty=true;
  private disposed=false;
  private timer=0;
  private pmrem:THREE.WebGLRenderTarget|null=null;
  private pointerStart:{x:number;y:number}|null=null;

  static async create(host:HTMLElement,options:Options){
    if(options.signal.aborted)throw new DOMException('Cancelled','AbortError');
    const engine=new ShoreStudyEngine(host,options);
    let timer=0;
    let cancel=()=>{};
    try {
      await Promise.race([engine.load(),new Promise<never>((_,reject)=>{
        cancel=()=>{engine.destroy();reject(new DOMException('Cancelled','AbortError'));};
        options.signal.addEventListener('abort',cancel,{once:true});
        timer=window.setTimeout(()=>{engine.destroy();reject(new Error('材质加载超时，请重试。'));},30000);
      })]);
      if(options.signal.aborted)throw new DOMException('Cancelled','AbortError');
      engine.resize();engine.render();engine.clock.reset(performance.now());
      engine.frame=requestAnimationFrame(engine.animate);
      return engine;
    }catch(error){engine.destroy();throw error;}
    finally{clearTimeout(timer);options.signal.removeEventListener('abort',cancel);}
  }

  private constructor(private readonly host:HTMLElement,private readonly options:Options){
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=.95;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.debug.onShaderError=(gl,program,_vertex,fragment)=>{
      console.error(gl.getProgramInfoLog(program),gl.getShaderInfoLog(fragment));
      throw new Error('局部样片的材质编译失败。');
    };
    this.renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y';
    this.renderer.domElement.setAttribute('role','img');
    this.renderer.domElement.setAttribute('aria-label','石岸与浅水局部样片，包含露出、半浸和水下石头以及一片荷叶');
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(2.6,5.5,6.8);this.camera.lookAt(0,-.1,-.15);this.camera.updateMatrixWorld();
    this.below.depthTexture=new THREE.DepthTexture(1,1);
    this.field=new THREE.DataTexture(this.sim.heights,this.sim.cols,this.sim.rows,THREE.RedFormat,THREE.FloatType);
    this.field.minFilter=this.field.magFilter=THREE.NearestFilter;this.field.needsUpdate=true;this.textures.add(this.field);
    this.water=new Reflector(new THREE.PlaneGeometry(16,16,128,128),{
      textureWidth:600,textureHeight:600,clipBias:.002,multisample:0,
      shader:{name:'Shore water',uniforms:{tDiffuse:{value:null},color:{value:new THREE.Color()},textureMatrix:{value:new THREE.Matrix4()},
        uField:{value:null},uTime:this.time,uBelow:{value:null},uDepth:{value:null},
        uResolution:{value:new THREE.Vector2(1,1)},uInverseProjection:{value:this.camera.projectionMatrixInverse},uCameraWorld:{value:this.camera.matrixWorld}},
        vertexShader:studyWaterVertex,fragmentShader:studyWaterFragment}
    });
    // Reflector clones uniforms: restore the shared clock and field references.
    (this.water.material as THREE.ShaderMaterial).uniforms.uTime=this.time;(this.water.material as THREE.ShaderMaterial).uniforms.uField.value=this.field;
    (this.water.material as THREE.ShaderMaterial).uniforms.uBelow.value=this.below.texture;(this.water.material as THREE.ShaderMaterial).uniforms.uDepth.value=this.below.depthTexture;
    (this.water.material as THREE.ShaderMaterial).uniforms.uInverseProjection.value=this.camera.projectionMatrixInverse;
    (this.water.material as THREE.ShaderMaterial).uniforms.uCameraWorld.value=this.camera.matrixWorld;
    this.water.rotation.x=-Math.PI/2;this.scene.add(this.water,this.above);
    this.scene.add(new THREE.HemisphereLight('#e5eae1','#636553',.8));
    this.sun.position.set(-3.5,7,2);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);
    Object.assign(this.sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.5,far:20});
    this.sun.shadow.bias=-.0003;this.sun.shadow.normalBias=.025;this.sun.shadow.radius=3;
    this.scene.add(this.sun);
    this.observer=new ResizeObserver(this.resize);this.observer.observe(host);
    this.renderer.domElement.addEventListener('pointerdown',this.onDown);
    this.renderer.domElement.addEventListener('pointerup',this.onUp);
    this.renderer.domElement.addEventListener('pointercancel',this.onCancel);
    this.renderer.domElement.addEventListener('webglcontextlost',this.onLost);
    document.addEventListener('visibilitychange',this.onVisibility);
  }

  private async load(){
    const loader=new THREE.TextureLoader();
    const paths=['/assets/koi-pond/shore-study/rock_boulder_dry_diff_1k.jpg',
      '/assets/koi-pond/shore-study/rock_boulder_dry_nor_gl_1k.jpg','/assets/koi-pond/shore-study/rock_boulder_dry_rough_1k.jpg',
      '/assets/koi-pond/shore-study/gravelly_sand_diff_1k.jpg'];
    const mapsPromise=Promise.all(paths.map(async(path,index)=>{
      const map=await loader.loadAsync(path);
      if(this.disposed){map.dispose();throw new DOMException('Cancelled','AbortError');}
      if(index===0||index===3)map.colorSpace=THREE.SRGBColorSpace;
      map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
      this.textures.add(map);return map;
    }));
    const envPromise=new HDRLoader().loadAsync('/assets/koi-pond/shore-study/chinese_garden_1k.hdr').then(map=>{
      if(this.disposed){map.dispose();throw new DOMException('Cancelled','AbortError');}
      map.mapping=THREE.EquirectangularReflectionMapping;this.textures.add(map);return map;
    });
    const [maps,environment]=await Promise.all([mapsPromise,envPromise]);
    const generator=new THREE.PMREMGenerator(this.renderer);
    this.pmrem=generator.fromEquirectangular(environment);generator.dispose();
    this.scene.environment=this.pmrem.texture;this.scene.environmentIntensity=.65;
    this.scene.background=environment;this.scene.backgroundIntensity=.55;this.scene.backgroundBlurriness=.08;
    this.scene.environmentRotation.y=this.scene.backgroundRotation.y=.7;
    this.buildTerrain(maps);this.buildRocks(maps);this.buildLeaf();this.buildInlet();
  }

  private buildTerrain(maps:THREE.Texture[]){
    const geometry=new THREE.PlaneGeometry(20,20,180,180);geometry.rotateX(-Math.PI/2);
    const p=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,shoreHeight(x,z));uv.setXY(i,x*.55,z*.55);}
    geometry.computeVertexNormals();
    const material=new THREE.MeshStandardMaterial({map:maps[3],color:'#c5c4a9',roughness:1,normalMap:maps[1],normalScale:new THREE.Vector2(.055,.055),envMapIntensity:.3});
    material.onBeforeCompile=shader=>{
      shader.uniforms.uDetail=this.detail;shader.uniforms.uTime=this.time;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBed;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvBed=position;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 vBed; uniform float uDetail; uniform float uTime;
        float grain(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          float damp=1.-smoothstep(-.06,.17,vBed.y);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.65,.57),damp);
          float sand=grain(floor(vBed.xz*270.));
          diffuseColor.rgb*=1.+(sand-.5)*.10*uDetail;
          vec2 q=vBed.xz*13.;
          float lines=pow(max(0.,1.-abs(sin(q.x+sin(q.y+uTime*.2))+sin(q.y-sin(q.x-uTime*.17)))*.8),18.);
          diffuseColor.rgb+=vec3(.08,.09,.06)*lines*.24*uDetail*step(vBed.y,-.08);
        `);
    };
    const terrain=new THREE.Mesh(geometry,material);terrain.receiveShadow=true;this.scene.add(terrain);
  }

  private rockGeometry(seed:number){
    const geometry=new THREE.SphereGeometry(1,64,40);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const f=1+.055*Math.sin(x*4+seed)*Math.sin(z*4-seed)+.025*Math.cos(y*8+x*3);
      // Rounded, weathered block with a broad sloping top, not a bumpy sphere.
      const shape=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.72);
      p.setXYZ(i,shape(x)*f,Math.min(shape(y)*.87,.64+x*.20-z*.12+Math.sin(x*4)*.045)*f,shape(z)*f);
    }
    geometry.computeVertexNormals();return geometry;
  }

  private buildRocks(maps:THREE.Texture[]){
    const material=stoneSurface(maps,this.time,this.field,this.detail);
    const rocks=[{p:[-1.35,.31,-1.43],s:[.96,.70,.73],yaw:.24},
      {p:[.63,-.10,-.83],s:[.79,.54,.69],yaw:-.36},
      {p:[1.28,-.59,1.04],s:[.60,.25,.44],yaw:.51}];
    rocks.forEach(({p,s,yaw},i)=>{
      const rock=new THREE.Mesh(this.rockGeometry(i*3.2),material);
      rock.position.set(p[0],p[1],p[2]);rock.scale.set(s[0],s[1],s[2]);rock.rotation.y=yaw;
      rock.castShadow=rock.receiveShadow=true;this.scene.add(rock);
    });
    // A few embedded chips support the bank/bed transition, never an even ring.
    [[-2.35,-.05,-.86],[-2.1,-.20,-.52],[1.8,-.31,-.22],[1.93,-.16,-.54],[-.1,-.58,.31]].forEach((p,i)=>{
      const chip=new THREE.Mesh(this.rockGeometry(i+12),material);
      chip.position.set(p[0],p[1],p[2]);chip.scale.set(.12+i*.013,.08,.10+i*.012);
      chip.rotation.y=i*1.2;chip.castShadow=chip.receiveShadow=true;this.scene.add(chip);
    });
  }

  private buildLeaf(){
    const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
    const rings=22,segments=100,radius=.62;
    for(let j=0;j<=rings;j++)for(let i=0;i<=segments;i++){
      const r=j/rings,a=i/segments*Math.PI*2;
      const edge=1+.026*Math.sin(a*5)+.012*Math.sin(a*11);
      const x=Math.cos(a)*r*radius*edge,z=Math.sin(a)*r*radius*edge;
      const y=.005+.028*r*r+.038*Math.pow(r,5)*Math.sin(a*3+.7)+.018*r*Math.cos(a-.5);
      positions.push(x,y,z);uvs.push(x/1.3+.5,z/1.3+.5);
    }
    for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
      const a=j*(segments+1)+i,b=a+segments+1;indices.push(a,b,a+1,a+1,b,b+1);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
    const leaf=new THREE.Mesh(geometry,leafSurface());leaf.position.set(-.45,.013,1.04);
    leaf.castShadow=leaf.receiveShadow=true;this.leaf=leaf;this.above.add(leaf);
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(.012,.016,.8,8),new THREE.MeshStandardMaterial({color:'#536744',roughness:.8}));
    stem.position.set(-.45,-.38,1.04);this.scene.add(stem);
  }

  private buildInlet(){
    const points=[new THREE.Vector3(-.64,.27,-1.76),new THREE.Vector3(-.57,.27,-1.32),
      new THREE.Vector3(-.43,.17,-.91),new THREE.Vector3(-.31,.007,-.62)];
    const stream=new THREE.Mesh(streamGeometry(points,.23),new THREE.ShaderMaterial({
      uniforms:{uTime:this.time,uOutlet:{value:0}},vertexShader:streamVertex,fragmentShader:streamFragment,
      transparent:true,side:THREE.DoubleSide,depthWrite:false}));
    stream.renderOrder=3;this.above.add(stream);
    const bed=new THREE.Mesh(streamGeometry(points.slice(0,2),.25),new THREE.MeshStandardMaterial({color:'#656c59',roughness:.65,side:THREE.DoubleSide}));
    bed.position.y=-.023;this.scene.add(bed);
  }

  setPaused(value:boolean){this.paused=value;this.clock.reset(performance.now());this.dirty=true;}
  setWater(value:boolean){this.waterEnabled=value;this.dirty=true;}
  setDetail(value:boolean){this.detail.value=Number(value);this.dirty=true;}
  setLight(alternate:boolean){this.sun.position.set(alternate?3.5:-3.5,7,2);this.dirty=true;}
  disturb(){if(this.paused)return;this.sim.disturb(-.45,1.04,.075,.24);this.dirty=true;}

  private resize=()=>{
    if(this.disposed)return;const {width,height}=this.host.getBoundingClientRect();if(width<1||height<1)return;
    const dpr=Math.min(window.devicePixelRatio||1,1.75);this.renderer.setPixelRatio(dpr);this.renderer.setSize(width,height,false);
    this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
    this.below.setSize(Math.round(width*dpr),Math.round(height*dpr));
    this.water.getRenderTarget().setSize(Math.round(width*dpr*.75),Math.round(height*dpr*.75));
    (this.water.material as THREE.ShaderMaterial).uniforms.uResolution.value.set(Math.round(width*dpr),Math.round(height*dpr));this.dirty=true;
  };

  private update(dt:number){
    this.time.value+=dt;this.timer+=dt;
    if(this.timer>.38){this.sim.disturb(-.31,-.62,.012,.12);this.timer%=.38;}
    this.sim.step(dt);this.field.needsUpdate=true;
    if(this.leaf){
      const x=-.45,z=1.04,n=this.sim.normalAt(x,z);
      this.leaf.position.y=THREE.MathUtils.damp(this.leaf.position.y,this.sim.sample(x,z)+.013,7,dt);
      this.leaf.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(n.x,n.y,n.z)),1-Math.exp(-dt*5));
    }
  }

  private render(){
    this.water.visible=false;this.above.visible=false;
    this.renderer.setRenderTarget(this.below);this.renderer.render(this.scene,this.camera);
    this.above.visible=true;this.water.visible=this.waterEnabled;
    this.renderer.setRenderTarget(null);this.renderer.render(this.scene,this.camera);
  }
  private animate=(now:number)=>{
    if(this.disposed)return;this.frame=requestAnimationFrame(this.animate);
    if(document.hidden){this.clock.reset(now);return;}
    const dt=this.clock.tick(now,window.innerWidth<700?30:60,this.dirty);
    if(dt===null||this.paused&&!this.dirty)return;
    try{if(!this.paused)this.update(Math.min(dt/1000,.05));this.render();this.dirty=false;}
    catch(error){this.paused=true;cancelAnimationFrame(this.frame);this.options.onError(error instanceof Error?error.message:'渲染失败');}
  };
  private onDown=(e:PointerEvent)=>{this.pointerStart={x:e.clientX,y:e.clientY};};
  private onCancel=()=>{this.pointerStart=null;};
  private onUp=(e:PointerEvent)=>{
    const start=this.pointerStart;this.pointerStart=null;if(!start||this.paused||Math.hypot(e.clientX-start.x,e.clientY-start.y)>9)return;
    const rect=this.renderer.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),this.camera);
    const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
    if(p&&shoreHeight(p.x,p.z)<-.04){this.sim.disturb(p.x,p.z,.06,.22);this.dirty=true;}
  };
  private onVisibility=()=>{this.clock.reset(performance.now());this.dirty=true;};
  private onLost=(e:Event)=>{e.preventDefault();this.paused=true;this.options.onError('图形上下文中断，请重新载入样片。');};

  destroy(){
    if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.observer?.disconnect();
    document.removeEventListener('visibilitychange',this.onVisibility);
    this.renderer.domElement.removeEventListener('pointerdown',this.onDown);this.renderer.domElement.removeEventListener('pointerup',this.onUp);
    this.renderer.domElement.removeEventListener('pointercancel',this.onCancel);this.renderer.domElement.removeEventListener('webglcontextlost',this.onLost);
    const geometry=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    this.scene.traverse(o=>{if(o instanceof THREE.Mesh){geometry.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));}});
    geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());
    this.water.getRenderTarget().dispose();this.below.dispose();this.pmrem?.dispose();this.sun.shadow.dispose();this.renderer.dispose();this.renderer.domElement.remove();
  }
}

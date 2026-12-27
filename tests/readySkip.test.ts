import {describe,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Camera} from '@babylonjs/core/Cameras/camera';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {OpenPBRMaterial} from '@babylonjs/core/Materials/PBR/openpbrMaterial';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Material} from '@babylonjs/core/Materials/material';
import {MaterialFlags} from '@babylonjs/core/Materials/materialFlags';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {Plane} from '@babylonjs/core/Maths/math.plane';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import {enableReadySkip,readySkipStats} from '../src/life/readySkip';

type Kind='PBR'|'Standard'|'OpenPBR';
function fixture(kind:Kind,enabled=true){
 const engine=new NullEngine();
 // NullEngine defaults to WebGL1/no instancing and never marks raw uploads ready.
 (engine as unknown as {_webGLVersion:number})._webGLVersion=2;engine.disableUniformBuffers=true;engine.getCaps().instancedArrays=true;
 const scene=new Scene(engine);
 scene.activeCamera=new FreeCamera('eye',new Vector3(0,1,-6),scene);scene.activeCamera.setTarget(Vector3.Zero());
 scene.updateTransformMatrix(true);
 const material=kind==='PBR'?new PBRMaterial('surface',scene):kind==='Standard'?new StandardMaterial('surface',scene):new OpenPBRMaterial('surface',scene);
 material.maxSimultaneousLights=8;material.allowShaderHotSwapping=false;
 const mesh=MeshBuilder.CreateBox('wall',{},scene);mesh.material=material;mesh.receiveShadows=true;
 mesh.setVerticesData('color',Array(mesh.getTotalVertices()*4).fill(1));mesh.computeWorldMatrix(true);
 const sun=new DirectionalLight('sun',new Vector3(0,-1,1),scene),shadow=new ShadowGenerator(64,sun);
 shadow.addShadowCaster(mesh,false);
 const points=[new PointLight('lamp',new Vector3(2,3,0),scene),new PointLight('lamp 2',new Vector3(-2,3,0),scene)];
 if(enabled)enableReadySkip(scene);
 const sub=()=>mesh.subMeshes[0];
 const frame=(instances=false)=>{scene.incrementRenderId();return mesh.material!.isReadyForSubMesh(mesh,sub(),instances);};
 const prepare=async(instances=false)=>{
  await mesh.material!.forceCompilationAsync(mesh,{useInstances:instances});
  expect(frame(instances)).toBe(true);
 };
 const texture=()=>{const t=RawTexture.CreateRGBATexture(new Uint8Array([255,128,64,255]),1,1,scene,false,false);t.getInternalTexture()!.isReady=true;return t;};
 const dispose=()=>{scene.dispose();engine.dispose();};
 return {kind,engine,scene,material,mesh,sun,shadow,points,sub,frame,prepare,texture,dispose};
}
type Fixture=ReturnType<typeof fixture>;
function setTexture(f:Fixture,present:boolean){
 const texture=present?f.texture():null;
 if(f.material instanceof PBRMaterial)f.material.albedoTexture=texture;
 else if(f.material instanceof OpenPBRMaterial)f.material.baseColorTexture=texture;
 else f.material.diffuseTexture=texture;
}
function color(f:Fixture){return f.material instanceof PBRMaterial?f.material.albedoColor:f.material instanceof OpenPBRMaterial?f.material.baseColor:f.material.diffuseColor;}
const changes:Record<string,{setup?:(f:Fixture)=>void;change:(f:Fixture)=>void;instances?:boolean}>={
 'light disabled':{change:f=>f.points[0].setEnabled(false)},
 'light re-enabled':{setup:f=>f.points[0].setEnabled(false),change:f=>f.points[0].setEnabled(true)},
 'light added':{change:f=>{new PointLight('new lamp',new Vector3(0,4,0),f.scene);}},
 'light removed':{change:f=>{f.points[0].dispose();}},
 'light shadows off':{change:f=>{f.sun.shadowEnabled=false;}},
 'light shadows on':{setup:f=>{f.sun.shadowEnabled=false;},change:f=>{f.sun.shadowEnabled=true;}},
 'scene shadows off':{change:f=>{f.scene.shadowsEnabled=false;}},
 'scene shadows on':{setup:f=>{f.scene.shadowsEnabled=false;},change:f=>{f.scene.shadowsEnabled=true;}},
 'texture added':{change:f=>setTexture(f,true)},
 'texture removed':{setup:f=>setTexture(f,true),change:f=>setTexture(f,false)},
 'colour edited in place':{change:f=>{color(f).set(.2,.4,.7);}},
 'receiveShadows off':{change:f=>{f.mesh.receiveShadows=false;}},
 'receiveShadows on':{setup:f=>{f.mesh.receiveShadows=false;},change:f=>{f.mesh.receiveShadows=true;}},
 'vertex colors off':{change:f=>{f.mesh.useVertexColors=false;}},
 'vertex colors on':{setup:f=>{f.mesh.useVertexColors=false;},change:f=>{f.mesh.useVertexColors=true;}},
 'fog disabled':{setup:f=>{f.scene.fogMode=Scene.FOGMODE_EXP;},change:f=>{f.scene.fogEnabled=false;}},
 'fog enabled':{setup:f=>{f.scene.fogMode=Scene.FOGMODE_EXP;f.scene.fogEnabled=false;},change:f=>{f.scene.fogEnabled=true;}},
 'fog mode':{change:f=>{f.scene.fogMode=Scene.FOGMODE_LINEAR;}},
 'clip plane set':{change:f=>{f.scene.clipPlane=new Plane(0,1,0,0);}},
 'clip plane cleared':{setup:f=>{f.scene.clipPlane=new Plane(0,1,0,0);},change:f=>{f.scene.clipPlane=null;}},
 'material clip overrides scene clip':{setup:f=>{f.scene.clipPlane=new Plane(0,1,0,0);f.material.clipPlane=new Plane(1,0,0,0);},change:f=>{f.material.clipPlane=null;f.scene.clipPlane=null;}},
 'sixth clip plane':{change:f=>{f.scene.clipPlane6=new Plane(0,1,0,0);}},
 'depth prepass':{change:f=>{f.engine.setColorWrite(false);}},
 'colour write restored':{setup:f=>{f.engine.setColorWrite(false);},change:f=>{f.engine.setColorWrite(true);}},
 'instances on':{change:()=>{},instances:true},
 'instances off':{setup:f=>{f.mesh.createInstance('copy');},change:()=>{},instances:false},
 'thin instances added':{change:f=>{f.mesh.thinInstanceAdd(Matrix.Identity());}},
 'material swapped':{change:f=>{f.mesh.material=f.material instanceof PBRMaterial?new PBRMaterial('other',f.scene):f.material instanceof OpenPBRMaterial?new OpenPBRMaterial('other',f.scene):new StandardMaterial('other',f.scene);f.mesh.material.allowShaderHotSwapping=false;}},
 'all materials dirty':{change:f=>{f.scene.markAllMaterialsAsDirty(Material.AllDirtyFlag);}},
 'orthographic camera':{change:f=>{const camera=new FreeCamera('ortho',new Vector3(0,1,-6),f.scene);camera.mode=Camera.ORTHOGRAPHIC_CAMERA;f.scene.activeCamera=camera;}},
 'perspective camera':{setup:f=>{f.scene.activeCamera!.mode=Camera.ORTHOGRAPHIC_CAMERA;},change:f=>{f.scene.activeCamera=new FreeCamera('perspective',new Vector3(0,1,-6),f.scene);}},
 'same camera mode changed':{change:f=>{f.scene.activeCamera!.mode=Camera.ORTHOGRAPHIC_CAMERA;}},
 'textures disabled':{change:f=>{f.scene.texturesEnabled=false;}},
 'image processing postprocess':{change:f=>{f.scene.imageProcessingConfiguration.applyByPostProcess=true;}},
 'image processing clamp':{change:f=>{f.scene.imageProcessingConfiguration.skipFinalColorClamp=true;}},
};

for(const kind of ['PBR','Standard','OpenPBR'] as const)describe(kind+' readiness skip',()=>{
 it('skips steady frames with directional/point lights and a shadow receiver',async()=>{
  const f=fixture(kind);try{
   await f.prepare();const stats=readySkipStats(f.scene)!;expect(stats.full).toBeGreaterThan(0);
   const full=stats.full,skipped=stats.skipped;
   for(let i=0;i<4;i++){expect(f.frame()).toBe(true);expect(f.sub().materialDefines!._renderId).toBe(f.scene.getRenderId());}
   expect(stats.skipped).toBe(skipped+4);expect(stats.full).toBe(full);
   expect(f.sub().effect!.defines).toContain('#define SHADOW0');
  }finally{f.dispose();}
 });
 for(const [name,{setup,change,instances=false}] of Object.entries(changes))it('matches native defines after '+name,async()=>{
  const cached=fixture(kind),native=fixture(kind,false);
  try{
   for(const f of [cached,native]){setup?.(f);await f.prepare(name==='instances off');expect(f.frame(name==='instances off')).toBe(true);}
   expect(readySkipStats(cached.scene)!.skipped).toBeGreaterThan(0);
   const stats=readySkipStats(cached.scene)!,before=stats.full;
   change(cached);change(native);
   const ready=cached.frame(instances),expected=native.frame(instances);
   expect(stats.full).toBe(before+1);expect(ready).toBe(expected);
   // Real NullEngine effects and native define preparation; wait for new shader variants.
   await cached.prepare(instances);await native.prepare(instances);
   expect(cached.sub().effect!.defines).toBe(native.sub().effect!.defines);
   if(name==='colour edited in place'){
    const effect=cached.sub().effect!,values:unknown[][]=[];
    const uniform=kind==='OpenPBR'?vi.spyOn(effect,'setVector4').mockImplementation((name,value)=>{values.push([name,value.x,value.y,value.z]);return effect;}):vi.spyOn(effect,'setColor4');
    cached.material.bindForSubMesh(cached.mesh.getWorldMatrix(),cached.mesh,cached.sub());
    if(kind==='OpenPBR')expect(values).toContainEqual(['vBaseColor',.2,.4,.7]);
    else expect(uniform).toHaveBeenCalledWith(kind==='Standard'?'vDiffuseColor':'vAlbedoColor',expect.objectContaining({r:.2,g:.4,b:.7}),expect.any(Number));
    uniform.mockRestore();
   }
  }finally{cached.dispose();native.dispose();}
 });
 it.each(['frozen','every call'] as const)('uses the original path when %s',async mode=>{
  const f=fixture(kind);try{
   await f.prepare();expect(f.frame()).toBe(true);
   if(mode==='frozen')f.material.freeze();else f.material.checkReadyOnEveryCall=true;
   const stats=readySkipStats(f.scene)!,full=stats.full,skipped=stats.skipped;
   for(let i=0;i<3;i++)expect(f.frame()).toBe(true);
   expect(stats.full).toBe(full+3);expect(stats.skipped).toBe(skipped);
  }finally{f.dispose();}
 });
});

describe('readiness proof boundaries',()=>{
 it('unregisters on disposal and leaves new unregistered scenes native',async()=>{
  const f=fixture('Standard');await f.prepare();f.frame();const stats=readySkipStats(f.scene)!;expect(stats.skipped).toBeGreaterThan(0);
  f.dispose();expect(readySkipStats(f.scene)).toBeUndefined();enableReadySkip(f.scene);expect(readySkipStats(f.scene)).toBeUndefined();
  const native=fixture('Standard',false);try{await native.prepare();expect(native.frame()).toBe(true);expect(readySkipStats(native.scene)).toBeUndefined();expect(stats.skipped).toBe(1);}finally{native.dispose();}
 });
 it('is idempotent and does not wrap inherited PBR readiness twice',async()=>{
  const f=fixture('PBR');try{const stats=readySkipStats(f.scene)!;enableReadySkip(f.scene);expect(readySkipStats(f.scene)).toBe(stats);await f.prepare();const n=stats.skipped;expect(f.frame()).toBe(true);expect(stats.skipped).toBe(n+1);}finally{f.dispose();}
 });
 it('does not certify inputs hidden by Babylon same-render-id early returns',async()=>{
  const f=fixture('PBR');try{
   await f.prepare();f.scene.clipPlane=new Plane(0,1,0,0);
   expect(f.material.isReadyForSubMesh(f.mesh,f.sub(),false)).toBe(true);
   const stats=readySkipStats(f.scene)!,full=stats.full;
   expect(f.frame()).toBe(true);expect(stats.full).toBe(full+1);expect(f.sub().effect!.defines).toContain('#define CLIPPLANE');
  }finally{f.dispose();}
 });
 it('falls back for a newly activated dynamic plugin even without dirty flags',async()=>{
  const f=fixture('Standard');let allowed=true,calls=0;
  class Gate extends MaterialPluginBase{
   constructor(){super(f.material,'gate',250,{},true,true);}
   isReadyForSubMesh(){calls++;return allowed;}
  }
  try{
   const gate=new Gate();await f.prepare();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   expect(f.frame()).toBe(true);allowed=false;expect(f.frame()).toBe(false);expect(calls).toBeGreaterThan(1);expect(stats.skipped).toBe(skipped);gate.dispose();
  }finally{f.dispose();}
 });
 it('does not reuse a proof after plugin activation on an already-ready material',async()=>{
  const f=fixture('Standard');try{
   class Gate extends MaterialPluginBase{constructor(){super(f.material,'gate',250,{},true,true);}isReadyForSubMesh(){return false;}}
   await f.prepare();expect(f.frame()).toBe(true);new Gate();expect(f.frame()).toBe(false);
  }finally{f.dispose();}
 });
 it('skips with plugins that keep the base hooks or declare audited static defines',async()=>{
  const f=fixture('PBR');try{
   class Uniforms extends MaterialPluginBase{constructor(){super(f.material,'uniforms only',250,{},true,true);}}
   class Constant extends MaterialPluginBase{
    static readonly readySkipStatic=true;
    constructor(){super(f.material,'constant define',251,{CONSTANT_DEFINE:false},true,true);}
    prepareDefines(defines:Record<string,unknown>){defines.CONSTANT_DEFINE=true;}
   }
   new Uniforms();new Constant();await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped+1);expect(f.sub().effect!.defines).toMatch(/^#define CONSTANT_DEFINE$/m);
  }finally{f.dispose();}
 });
 it('keeps a plugin with its own define hook on the original path unless it is marked',async()=>{
  const f=fixture('PBR');try{
   let on=false;
   class Live extends MaterialPluginBase{constructor(){super(f.material,'live define',250,{LIVE_DEFINE:false},true,true);}prepareDefines(defines:Record<string,unknown>){defines.LIVE_DEFINE=on;}}
   new Live();await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   on=true;expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped);
  }finally{f.dispose();}
 });
 it('skips under spot lights until a projection or IES texture appears',async()=>{
  const f=fixture('PBR');try{
   const spot=new SpotLight('downlight',new Vector3(0,4,0),new Vector3(0,-1,0),1,1,f.scene);
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!;let skipped=stats.skipped;
   expect(f.frame()).toBe(true);expect(stats.skipped).toBe(++skipped);
   // A texture that is already ready is assigned without marking meshes dirty.
   const texture=f.texture();spot.projectionTexture=texture;const full=stats.full;
   expect(f.frame()).toBe(true);expect(stats.full).toBe(full+1);expect(stats.skipped).toBe(skipped);
   texture.getInternalTexture()!.isReady=false;vi.spyOn(texture,'isReadyOrNotBlocking').mockReturnValue(false);
   expect(f.frame()).toBe(false);expect(stats.skipped).toBe(skipped);
   spot.projectionTexture=null;f.frame();await f.prepare();f.frame();skipped=stats.skipped;expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped+1);
  }finally{f.dispose();}
 });
 it('keeps dynamic light texture readiness native',async()=>{
  const f=fixture('PBR');let ready=true;
  try{
   const spot=new SpotLight('projector',new Vector3(0,4,0),new Vector3(0,-1,0),1,1,f.scene);
   const check=vi.spyOn(spot,'areLightTexturesReady').mockImplementation(()=>ready);
   await f.prepare();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   expect(f.frame()).toBe(true);ready=false;expect(f.frame()).toBe(false);expect(stats.skipped).toBe(skipped);expect(check).toHaveBeenCalled();
  }finally{f.dispose();}
 });
 it('invalidates for MaterialFlags texture changes in both twins',async()=>{
  const cached=fixture('PBR'),native=fixture('PBR',false),was=MaterialFlags.DiffuseTextureEnabled;
  try{
   setTexture(cached,true);setTexture(native,true);await cached.prepare();await native.prepare();
   const full=readySkipStats(cached.scene)!.full;MaterialFlags.DiffuseTextureEnabled=false;
   expect(cached.frame()).toBe(true);expect(native.frame()).toBe(true);expect(readySkipStats(cached.scene)!.full).toBe(full+1);
   expect(cached.sub().effect!.defines).toBe(native.sub().effect!.defines);expect(cached.sub().effect!.defines).not.toMatch(/^#define ALBEDO$/m);
  }finally{MaterialFlags.DiffuseTextureEnabled=was;cached.dispose();native.dispose();}
 });
 it('checks the rendering mesh and effect readiness instead of only a previous success',async()=>{
  const f=fixture('Standard');try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,full=stats.full;
   const ready=vi.spyOn(f.sub().effect!,'isReady').mockReturnValue(false);
   expect(f.frame()).toBe(false);expect(stats.full).toBe(full+1);ready.mockRestore();
   await f.prepare();const other=MeshBuilder.CreateBox('rendering mesh',{},f.scene);other.thinInstanceAdd(Matrix.Identity());
   vi.spyOn(f.sub(),'getRenderingMesh').mockReturnValue(other);const n=stats.full;f.frame();expect(stats.full).toBe(n+1);
   expect(f.sub().materialDefines).toHaveProperty('THIN_INSTANCES',true);
  }finally{f.dispose();}
 });
 for(const kind of ['PBR','Standard','OpenPBR'] as const)it(kind+' falls back while dirty propagation is blocked',async()=>{
  const f=fixture(kind);try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   f.material.blockDirtyMechanism=true;expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped);
   f.material.blockDirtyMechanism=false;await f.prepare();f.scene.blockMaterialDirtyMechanism=true;
   const n=stats.skipped;expect(f.frame()).toBe(true);expect(stats.skipped).toBe(n);
  }finally{f.dispose();}
 });
 it('keeps OIT and multiview native and notices capability changes',async()=>{
  const f=fixture('Standard');try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   f.scene.useOrderIndependentTransparency=true;f.frame();f.frame();expect(stats.skipped).toBe(skipped);
   f.scene.useOrderIndependentTransparency=false;await f.prepare();
   // Only the documented readiness-facing RTT API is needed here; no rendering.
   const target={getViewCount:()=>2,dispose:()=>{}};
   f.scene.activeCamera!.outputRenderTarget=target as NonNullable<Camera['outputRenderTarget']>;
   const n=stats.skipped;f.frame();f.frame();expect(stats.skipped).toBe(n);expect(f.sub().materialDefines).toHaveProperty('MULTIVIEW',true);
   f.scene.activeCamera!.outputRenderTarget=null;await f.prepare();
   const full=stats.full;f.engine.getCaps().textureFloatLinearFiltering=!f.engine.getCaps().textureFloatLinearFiltering;
   f.frame();expect(stats.full).toBe(full+1);
  }finally{f.scene.activeCamera!.outputRenderTarget=null;f.dispose();}
 });
 it('keeps nondefault scene performance priority on Babylon own path',async()=>{
  const f=fixture('PBR');try{
   await f.prepare();f.scene.performancePriority=1;
   const stats=readySkipStats(f.scene)!,full=stats.full,skipped=stats.skipped;
   expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);
   expect(stats.full).toBe(full+2);expect(stats.skipped).toBe(skipped);expect(f.material.checkReadyOnlyOnce).toBe(true);
  }finally{f.dispose();}
 });
 it.each(['AREALIGHTUSED','CLUSTLIGHT_BATCH'] as const)('keeps %s readiness loops native',async define=>{
  const f=fixture('PBR');try{
   await f.prepare();f.frame();const defines=f.sub().materialDefines! as unknown as Record<string,unknown>;defines[define]=true;
   let ready=true;const light=vi.spyOn(f.sun,'_isReady').mockImplementation(()=>ready);
   const stats=readySkipStats(f.scene)!,skipped=stats.skipped;expect(f.frame()).toBe(true);ready=false;expect(f.frame()).toBe(false);
   expect(stats.skipped).toBe(skipped);light.mockRestore();
  }finally{f.dispose();}
 });
 it('keeps complex OpenPBR features on the original path',async()=>{
  const f=fixture('OpenPBR');try{
   await f.prepare();f.frame();const material=f.material as OpenPBRMaterial;
   material.thinFilmWeight=.5;await f.prepare();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped);
  }finally{f.dispose();}
 });
 it('keeps the stock BRDF plugin and its dirty inputs coherent',async()=>{
  const cached=fixture('PBR'),native=fixture('PBR',false);try{
   await cached.prepare();await native.prepare();cached.frame();const full=readySkipStats(cached.scene)!.full;
   (cached.material as PBRMaterial).brdf.useSphericalHarmonics=false;(native.material as PBRMaterial).brdf.useSphericalHarmonics=false;
   cached.frame();native.frame();expect(readySkipStats(cached.scene)!.full).toBe(full+1);
   await cached.prepare();await native.prepare();expect(cached.sub().effect!.defines).toBe(native.sub().effect!.defines);
  }finally{cached.dispose();native.dispose();}
 });
 it('does not reuse proofs for missing defines/effects or lost previous readiness',async()=>{
  const f=fixture('Standard');try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!;
   const changes=[()=>{f.sub()._drawWrapper._wasPreviouslyReady=false;},()=>{f.sub().setEffect(null);},()=>{f.sub().materialDefines=null;},()=>{f.sub().materialDefines!._areLightsDisposed=true;}];
   for(const change of changes){await f.prepare();const full=stats.full;change();f.frame();expect(stats.full).toBe(full+1);}
  }finally{f.dispose();}
 });
 it('does not certify shadow wrapper overrides that dirty notifications cannot reach',async()=>{
  const f=fixture('PBR');try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   f.sub()._setMainDrawWrapperOverride(f.sub()._drawWrapper);
   expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);expect(stats.skipped).toBe(skipped);
  }finally{f.sub()._setMainDrawWrapperOverride(null);f.dispose();}
 });
 it('does not skip custom define preparation inherited through a PBR subclass',async()=>{
  const f=fixture('PBR');try{
   await f.prepare();f.frame();const stats=readySkipStats(f.scene)!,skipped=stats.skipped;
   const prepare=vi.spyOn(f.material as PBRMaterial,'_prepareDefines');
   expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);expect(prepare).toHaveBeenCalledTimes(2);expect(stats.skipped).toBe(skipped);prepare.mockRestore();
  }finally{f.dispose();}
 });
 it('keeps travel ShaderMaterial native because textures/options have no dirty defines',async()=>{
  const f=fixture('Standard');try{
   const material=new ShaderMaterial('weather',f.scene,{
    vertexSource:'attribute vec3 position;void main(){gl_Position=vec4(position,1.0);}',
    fragmentSource:'precision highp float;void main(){gl_FragColor=vec4(1.0);}',
   },{attributes:['position'],uniforms:[],samplers:['weather']});
   const texture=f.texture();material.setTexture('weather',texture);f.mesh.material=material;
   await f.prepare();const stats=readySkipStats(f.scene)!,full=stats.full;
   expect(f.frame()).toBe(true);expect(f.frame()).toBe(true);expect(stats.full).toBe(full+2);expect(stats.skipped).toBe(0);expect(f.sub().materialDefines).toBeNull();
   texture.getInternalTexture()!.isReady=false;expect(f.frame()).toBe(false);
  }finally{f.dispose();}
 });
});

import {Light} from '@babylonjs/core/Lights/light';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {PBRBaseMaterial} from '@babylonjs/core/Materials/PBR/pbrBaseMaterial';
import {OpenPBRMaterial} from '@babylonjs/core/Materials/PBR/openpbrMaterial';
import {PBRBRDFConfiguration} from '@babylonjs/core/Materials/PBR/pbrBRDFConfiguration';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import type {PushMaterial} from '@babylonjs/core/Materials/pushMaterial';
import type {MaterialDefines} from '@babylonjs/core/Materials/materialDefines';
import type {DrawWrapper} from '@babylonjs/core/Materials/drawWrapper';
import type {Color3} from '@babylonjs/core/Maths/math.color';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import type {Scene} from '@babylonjs/core/scene';

/** 3-10 (`readySkip`), audited against installed Babylon 9.25.0 .js sources.
 * PBRBaseMaterial:774-1436; StandardMaterial:803-1296; OpenPBRMaterial:2333-2484,
 * 2818-3257 (all .pure.js). PBRMaterial inherits the first method. glTF's
 * glTFLoader.pure.js:323,1870 selects OpenPBR for KHR_materials_openpbr even with
 * useOpenPBR=false; LifeScene's loader options do not exclude that extension.
 *
 * Unconditional read / work                         Coverage (a stamp, b dirty, c native)
 * effect, defines, material/mesh/submesh/wrapper      a identity + ready/previous-ready guards
 * draw-wrapper override / foreign material context  c dirty notifications do not cover those wrappers
 * overridden define/effect preparation              c only the audited implementations qualify
 * layout, frozen, every-call, dirty blocking/priority c unless built/unfrozen/unblocked/normal priority
 * FrameBound: camera/mode, clip planes 1..6          a camera reference + mode + effective plane mask
 * FrameBound: colour write, instances, thin          a bits, previous instances + rendering-mesh ref
 * Multiview: camera.outputRenderTarget/view count    c any output target
 * OIT: alpha blending, float-linear capability      c OIT enabled; a capability bit otherwise
 * PrePass + GeometryRendering.PrepareDefines        b _arePrePassDirty; a render pass id
 * Lights: sources, limits, enabled/shadows           b _areLightsDirty (mesh/light/scene setters)
 * AreLightsTexturesReady                            c non-base readiness methods; SpotLight a: projection
 *                                                    and IES textures null, checked on every skip
 * area/cluster _isReady loops                        c AREALIGHTUSED / CLUSTLIGHT_BATCH
 * PBR missing normals on non-derivative engine       a capability; c missing normal buffer
 * PBR metallic workflow, normal/radiance/horizon     b texture-dirty setters (also simple PBR variants)
 * texturesEnabled, MaterialFlags, textures/IBL        b textures dirty; flags call MarkAllMaterialsAsDirty
 * image processing incl. postprocess/clamp flags     b imageProcessing.js observer + dirty setters
 * Misc incl. fog/alpha/scaling/vertex pulling        b _areMiscDirty, including Standard's helper guard
 * Attributes incl. bones/morph/baked animation       b attributes dirty; c normals/UV need mismatch
 * plugin readiness + both prepareDefines events     c active plugins other than BRDF, base no-op hooks
 *                                                    or classes marked `static readySkipStatic=true`
 * BRDF.prepareDefines                               b all inputs use misc-dirty setters, lighting dirty
 * OpenPBR anisotropy/fuzz/SSS/transmission/film        c enabled features (SSS can assign textures)
 * OpenPBR remaining geometry/SSS-quality defines     b texture-dirty setters; fuzz texture must be null
 * colour (uniform-only in-place edits included)      a RGB, to allow a full call after colour changes
 * _prepareEffect after define preparation            b only entered if defines become dirty
 * success renderId/previous-ready/instances          a renderId updated; other flags already identical
 * _checkScenePerformancePriority                    c nonzero priority (it registers observers)
 * ShaderMaterial.isReadyForSubMesh -> isReady        c always: string defines, no dirty contract;
 *   options/attributes, multiview, instances, bones,    native path checks textures every call and
 *   morph/BVA, textures, alpha, clip/fog, pulling,      can mutate options/custom shader inputs
 *   customShaderNameResolve, effect/ready bookkeeping  (shaderMaterial.pure.js:506-757)
 *
 * materialHelper.functions.js:588-721,936-965,1092-1280; clipPlaneMaterialHelper.js;
 * materialHelper.geometryrendering.js:91; materialPluginManager.pure.js:72-124;
 * pbrBRDFConfiguration.js:158-192; light.js:761-769; material.pure.js:1468.
 * Light's base texture readiness is literally true: shadow-map checks occur only
 * in dirty-gated PrepareDefinesForLight, so ordinary shadow receivers can skip.
 * Proofs for lights/plugins are rebuilt only after native success, never per skip.
 * Direct mutation of Babylon private fields/arrays or monkey-patching its helpers
 * is outside its dirty-notification contract. Binding and uniform uploads still run.
 */

interface Stats{skipped:number;full:number}
interface Internals{
 _uniformBufferLayoutBuilt:boolean;
 _materialContext:DrawWrapper['materialContext'];
 _prepareEffect?:unknown;_prepareDefines?:unknown;
 _albedoColor?:Color3;
 pluginManager?:{_activePlugins:object[]};
}
type Defines=MaterialDefines&{AREALIGHTUSED?:boolean;CLUSTLIGHT_BATCH?:boolean};
type Ready=(this:PushMaterial,mesh:AbstractMesh,subMesh:SubMesh,useInstances?:boolean)=>boolean;
interface Stamp{
 material:PushMaterial;mesh:AbstractMesh;subMesh:SubMesh;renderingMesh:AbstractMesh;
 effect:DrawWrapper['effect'];defines:MaterialDefines;camera:Scene['activeCamera'];
 plugins:Internals['pluginManager'];pluginCount:number;pass:number;bits:number;planes:number;
 r:number|undefined;g:number|undefined;b:number|undefined;
 /** Some source is a SpotLight without projection/IES textures; recheck that on every skip. */
 spots:boolean;
}
const scenes=new WeakMap<Scene,Stats>(),stamps=new WeakMap<DrawWrapper,Stamp>();
let installed=false;

function planeMask(material:PushMaterial,scene:Scene):number{
 return (material.clipPlane??scene.clipPlane?1:0)|(material.clipPlane2??scene.clipPlane2?2:0)|
  (material.clipPlane3??scene.clipPlane3?4:0)|(material.clipPlane4??scene.clipPlane4?8:0)|
  (material.clipPlane5??scene.clipPlane5?16:0)|(material.clipPlane6??scene.clipPlane6?32:0);
}
function frameBits(scene:Scene,renderingMesh:AbstractMesh):number{
 const engine=scene.getEngine(),caps=engine.getCaps();
 return ((scene.activeCamera?.mode??-1)+1)|(engine.getColorWrite()?4:0)|(renderingMesh.hasThinInstances?8:0)|
  (caps.standardDerivatives?16:0)|(caps.textureFloatLinearFiltering?32:0);
}
function eligible(material:PushMaterial,mesh:AbstractMesh,subMesh:SubMesh,useInstances:boolean):boolean{
 const scene=material.getScene(),defines=subMesh.materialDefines as Defines|null,draw=subMesh._drawWrapper,internal=material as unknown as Internals;
 return !material.isFrozen&&!material.checkReadyOnEveryCall&&!material.blockDirtyMechanism&&!scene.blockMaterialDirtyMechanism&&
  internal._uniformBufferLayoutBuilt&&!subMesh._drawWrapperOverride&&draw.materialContext===internal._materialContext&&
  scene.performancePriority===0&&!scene.activeCamera?.outputRenderTarget&&!scene.useOrderIndependentTransparency&&
  !!draw.effect&&draw._wasPreviouslyReady===true&&draw._wasPreviouslyUsingInstances===useInstances&&
  !!defines&&!defines.isDirty&&!defines._areLightsDisposed&&!defines.AREALIGHTUSED&&!defines.CLUSTLIGHT_BATCH&&
  defines._needNormals===defines._normals&&defines._needUVs===defines._uvs&&
  (scene.getEngine().getCaps().standardDerivatives||mesh.isVerticesDataPresent('normal'));
}
/** 0: a light or plugin can turn readiness false without a dirty mark; 1: safe; 2: safe while
 * spot lights stay without projection/IES textures (their setters do not always mark meshes
 * dirty, e.g. a texture that is already ready), so every skip checks those two fields. */
function safeInputs(material:PushMaterial,mesh:AbstractMesh):0|1|2{
 let result:1|2=1;
 for(const light of mesh.lightSources){
  const ready=light.areLightTexturesReady;if(ready===baseLightReady)continue;
  if(ready===spotReady&&bareSpot(light)){result=2;continue;}
  return 0;
 }
 const plugins=(material as unknown as Internals).pluginManager?._activePlugins;
 if(plugins)for(const plugin of plugins)if(!staticPlugin(plugin as MaterialPluginBase))return 0;
 return result;
}
const baseLightReady=Light.prototype.areLightTexturesReady,spotReady=SpotLight.prototype.areLightTexturesReady;
function bareSpot(light:Light):boolean{const spot=light as unknown as {_projectionTexture:unknown;_iesProfileTexture:unknown};return spot._projectionTexture==null&&spot._iesProfileTexture==null;}
// Indexed: runs per draw, and a `for…of` here still made an iterator per call in the profiled build.
function spotsBare(mesh:AbstractMesh):boolean{const lights=mesh.lightSources;for(let i=0;i<lights.length;i++){const light=lights[i];if(light.areLightTexturesReady===spotReady&&!bareSpot(light))return false;}return true;}
/** Plugins whose per-call define and readiness hooks cannot change without a dirty mark:
 * Babylon's BRDF (audited above), plugins that keep the base no-op hooks (most travel
 * plugins only add uniforms and shader code), and plugin classes that declare
 * `static readySkipStatic=true` after their own hooks were audited. */
const pluginBase=MaterialPluginBase.prototype;
function staticPlugin(plugin:MaterialPluginBase):boolean{
 if(Object.getPrototypeOf(plugin)===PBRBRDFConfiguration.prototype)return true;
 if((plugin.constructor as {readySkipStatic?:boolean}).readySkipStatic===true)return true;
 return plugin.isReadyForSubMesh===pluginBase.isReadyForSubMesh&&plugin.prepareDefines===pluginBase.prepareDefines&&plugin.prepareDefinesBeforeAttributes===pluginBase.prepareDefinesBeforeAttributes;
}
function simpleOpenPBR(material:OpenPBRMaterial):boolean{
 return !(material.specularRoughnessAnisotropy>0||material.coatRoughnessAnisotropy>0||material.fuzzWeight>0||
  material.subsurfaceWeight>0||material.transmissionWeight>0||material.thinFilmWeight>0||material.transmissionDispersionScale>0)&&
  (material as unknown as {_environmentFuzzBRDFTexture:unknown})._environmentFuzzBRDFTexture==null;
}
function wrap(proto:{isReadyForSubMesh:Ready},kind:'pbr'|'standard'|'open'):void{
 const base=proto.isReadyForSubMesh,{_prepareEffect:prepareEffect,_prepareDefines:prepareDefines}=proto as unknown as Internals;
 proto.isReadyForSubMesh=function(mesh,subMesh,useInstances){
  const scene=this.getScene(),stats=scenes.get(scene);
  if(!stats)return base.call(this,mesh,subMesh,useInstances);
  const draw=subMesh._drawWrapper,stamp=stamps.get(draw),internal=this as unknown as Internals;
  const color=kind==='standard'?(this as StandardMaterial).diffuseColor:kind==='open'?(this as OpenPBRMaterial).baseColor:internal._albedoColor;
  const renderingMesh=subMesh.getRenderingMesh(),defines=subMesh.materialDefines;
  const bits=frameBits(scene,renderingMesh),planes=planeMask(this,scene),plugins=internal.pluginManager;
  if(stamp&&stamp.material===this&&stamp.mesh===mesh&&stamp.subMesh===subMesh&&stamp.renderingMesh===renderingMesh&&
   stamp.effect===draw.effect&&stamp.defines===defines&&stamp.camera===scene.activeCamera&&
   stamp.pass===scene.getEngine().currentRenderPassId&&stamp.bits===bits&&stamp.planes===planes&&
   stamp.plugins===plugins&&stamp.pluginCount===(plugins?._activePlugins.length??0)&&
   stamp.r===color?.r&&stamp.g===color?.g&&stamp.b===color?.b&&
   internal._prepareEffect===prepareEffect&&internal._prepareDefines===prepareDefines&&
   eligible(this,mesh,subMesh,!!useInstances)&&(kind!=='open'||simpleOpenPBR(this as OpenPBRMaterial))&&(!stamp.spots||spotsBare(mesh))&&draw.effect!.isReady()){
   defines!._renderId=scene.getRenderId();stats.skipped++;return true;
  }
  // Same-render-id / frozen early returns do not certify the newly observed inputs.
  const early=this.isFrozen||(!this.checkReadyOnEveryCall&&!!draw.effect&&!!defines&&defines._renderId===scene.getRenderId());
  stamps.delete(draw);stats.full++;
  const ready=base.call(this,mesh,subMesh,useInstances);let safe:0|1|2=0;
  if(ready&&!early&&internal._prepareEffect===prepareEffect&&internal._prepareDefines===prepareDefines&&
   eligible(this,mesh,subMesh,!!useInstances)&&(kind!=='open'||simpleOpenPBR(this as OpenPBRMaterial))&&(safe=safeInputs(this,mesh))){
   // Allocate once per wrapper; reuse the old object after invalidation as well.
   const next=stamp??{} as Stamp,currentColor=kind==='standard'?(this as StandardMaterial).diffuseColor:kind==='open'?(this as OpenPBRMaterial).baseColor:internal._albedoColor;
   next.material=this;next.mesh=mesh;next.subMesh=subMesh;next.renderingMesh=subMesh.getRenderingMesh();
   next.effect=subMesh._drawWrapper.effect;next.defines=subMesh.materialDefines!;next.camera=scene.activeCamera;
   next.plugins=internal.pluginManager;next.pluginCount=internal.pluginManager?._activePlugins.length??0;
   next.pass=scene.getEngine().currentRenderPassId;next.bits=frameBits(scene,next.renderingMesh);next.planes=planeMask(this,scene);
   next.r=currentColor?.r;next.g=currentColor?.g;next.b=currentColor?.b;next.spots=safe===2;
   stamps.set(subMesh._drawWrapper,next);
  }
  return ready;
 };
}

/** Install once; only registered scenes use the shortcut, until disposal. */
export function enableReadySkip(scene:Scene):void{
 if(scene.isDisposed||scenes.has(scene))return;
 if(!installed){
  installed=true;wrap(PBRBaseMaterial.prototype,'pbr');wrap(StandardMaterial.prototype,'standard');wrap(OpenPBRMaterial.prototype,'open');
  // Travel weather/sky shaders also inherit PushMaterial, but have no dirty defines.
  const base=ShaderMaterial.prototype.isReadyForSubMesh;
  ShaderMaterial.prototype.isReadyForSubMesh=function(mesh,subMesh,useInstances){
   const stats=scenes.get(this.getScene());if(stats)stats.full++;
   return base.call(this,mesh,subMesh,useInstances);
  };
 }
 scenes.set(scene,{skipped:0,full:0});scene.onDisposeObservable.addOnce(()=>scenes.delete(scene));
}
/** Live counters, or undefined when this scene is not registered. */
export function readySkipStats(scene:Scene):Readonly<Stats>|undefined{return scenes.get(scene);}

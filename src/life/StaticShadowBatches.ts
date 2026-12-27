import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type {Material} from '@babylonjs/core/Materials/material';
import type {Light} from '@babylonjs/core/Lights/light';
import type {DataBuffer} from '@babylonjs/core/Buffers/dataBuffer';
import {GetSupportedSimultaneousLights} from '@babylonjs/core/Materials/materialHelper.functions';
import {captureMergedNormalSources,correctMergedNormals} from './mergedNormals';
import {isFineStaticDetail} from './FineDetailLod';

type Member={mesh:Mesh;geometry:Mesh['geometry'];position:ReturnType<Mesh['getVertexBuffer']>;normal:ReturnType<Mesh['getVertexBuffer']>;indexData:ReturnType<Mesh['getIndices']>;indexBuffer:DataBuffer|null;side:number;renderGroup:number;world:number[];worldFlag?:number;vertices:number;indices:number};
type LiteGroup={total:number;present:number;count:number;usable:number;lights:Set<Light>;lightOrder:Light[];lightPattern?:RegExp};
type Group={mesh:Mesh;material:Material;members:Member[];visible?:{mask:number;receive:boolean;renderGroup:number;colors:boolean;alpha:boolean;side:number};lite?:LiteGroup};
type LiteList={data:AbstractMesh[];length:number;seen:WeakMap<AbstractMesh,number>};
// Babylon 9.25: the geometry getters read these fields after isReady(); Mesh can override vertex buffers.
type LiteGeometry={_totalVertices:number;_totalIndices?:number;_indexBuffer:DataBuffer|null};
type LiteMesh={_isDirty:boolean;_userInstancedBuffersStorage?:{vertexBuffers:Record<string,Member['position']>}};
type Selector=NonNullable<RenderTargetTexture['getCustomRenderList']>;
const fixedArchitecture=/^SG (Shophouses|heritage details|Sultan|OSM)/;
export interface StaticBatchOptions{staticMeshes?:ReadonlySet<AbstractMesh>;cellSize?:number;maxGeometryBytes?:number;
 /** 3-6 (`batchCheck`): check the shared material once per batch and compare a source's world
  * matrix only when Babylon marked it updated, instead of re-running every check per source. */
 quickCheck?:boolean;
 /** 3-10 (`batchProviderLite`): reuse candidate buffers and stamp membership without changing selection. */
 providerLite?:boolean;
 /** 3-9 (`batchLightSet`): a source whose lights are the batch's lights in another order still
  * draws through the batch when every light fits the engine/material limit and survives compilation. */
 lightSet?:boolean;
 /** 3-9 (`gangnamWideBatch`): after the per-cell pass, sources left unbatched are grouped
  * again in wider cells within their own geometry budget. */
 wide?:{cellSize:number;maxGeometryBytes:number};}

/** Per-source conditions; the vertex counts and buffers are compared separately by identity. */
function fixedSource(mesh:Mesh,staticMeshes?:ReadonlySet<AbstractMesh>):boolean{
 return !(( !mesh.isWorldMatrixFrozen&&!staticMeshes?.has(mesh)&&!fixedArchitecture.test(mesh.name))||!mesh.isEnabled()||!mesh.isVisible||mesh.visibility!==1||mesh.isBlocked||mesh.actionManager||mesh.billboardMode||mesh.skeleton||mesh.morphTargetManager||mesh.bakedVertexAnimationManager||mesh.hasInstances||mesh.hasThinInstances||mesh.getLODLevels().length||mesh._masterMesh);
}
/** Material conditions; with visibility 1 they depend on the mesh only through vertex alpha. */
function opaqueMaterial(material:Material,mesh:Mesh):boolean{
 const kind=material.getClassName();
 return (kind==='PBRMaterial'||kind==='StandardMaterial')&&material.fillMode===0&&!material.shadowDepthWrapper&&!material.needAlphaTestingForMesh(mesh)&&!material.needAlphaBlendingForMesh(mesh);
}
function eligible(mesh:AbstractMesh,staticMeshes?:ReadonlySet<AbstractMesh>):mesh is Mesh{
 if(!(mesh instanceof Mesh)||!mesh.getTotalVertices()||!mesh.getTotalIndices()||!fixedSource(mesh,staticMeshes)||mesh.getVertexBuffer('position')?.isUpdatable()||mesh.getVertexBuffer('normal')?.isUpdatable())return false;
 const material=mesh.material;return !!material&&opaqueMaterial(material,mesh);
}

/** Equal light lists in any order when the material uses them all: each light keeps its own
 * shader slot and shadow map, and the lighting sum does not depend on the order. */
function sameLights(a:readonly Light[],b:readonly Light[],material:Material,lights:ReadonlySet<Light>):boolean{
 const limit=GetSupportedSimultaneousLights(material.getScene(),(material as Material&{maxSimultaneousLights?:number}).maxSimultaneousLights??4);
 return a.length===b.length&&a.length<=limit&&a.every(light=>lights.has(light));
}
const lightDefines=new Map<number,RegExp>();
/** The exact define line of the last light, so LIGHT2 does not match LIGHT20. */
const lastLightDefine=(count:number)=>{let pattern=lightDefines.get(count);if(!pattern)lightDefines.set(count,pattern=new RegExp('^#define LIGHT'+(count-1)+'\\r?$','m'));return pattern;};
/** Exact render copies of fixed opaque architecture. Source objects, collision
 * surfaces, caster lists used by exposure, materials and shadow presets stay native.
 * If any original changes, its whole group falls back to the original meshes.
 */
export class StaticShadowBatches{
 enabled=true;
 private groups:Group[]=[];
 private replacements=new Map<AbstractMesh,Group>();
 private bound?:{map:RenderTargetTexture;previous:RenderTargetTexture['getCustomRenderList'];selector:Selector};
 private restoreVisible:()=>void=()=>{};
 private frameValid=new Map<Group,boolean>();private inFrame=false;
 private lightLists:{list:AbstractMesh[];mesh:Mesh}[]=[];
 private liteMembers?:Map<AbstractMesh,{group:Group;stamp:number}>;private liteStamp=0;
 constructor(scene:Scene,sources:readonly AbstractMesh[],private options:StaticBatchOptions={}){
  const pool=sources.filter(mesh=>eligible(mesh,options.staticMeshes));
  this.build(scene,pool,options.cellSize??Infinity,options.maxGeometryBytes??Infinity);
  if(options.wide)this.build(scene,pool.filter(mesh=>!this.replacements.has(mesh)&&!isFineStaticDetail(mesh)),options.wide.cellSize,options.wide.maxGeometryBytes);
  if(!this.groups.length)return;
  if(options.providerLite){
   this.liteMembers=new Map();
   for(const group of this.groups)group.lite={total:0,present:0,count:0,usable:0,lights:new Set(),lightOrder:[]};
   for(const [mesh,group]of this.replacements){this.liteMembers.set(mesh,{group,stamp:0});group.lite!.total++;}
  }
  const original=scene.getActiveMeshCandidates;let evaluating=false;
  const before=scene.onBeforeActiveMeshesEvaluationObservable.add(()=>evaluating=true),after=scene.onAfterActiveMeshesEvaluationObservable.add(()=>evaluating=false);
  const begin=scene.onBeforeRenderObservable.add(()=>{this.inFrame=true;this.frameValid.clear();}),end=scene.onAfterRenderObservable.add(()=>{this.inFrame=false;this.frameValid.clear();});
  // Scene._evaluateActiveMeshes consumes this synchronously; selectors have their own buffers.
  const output:LiteList|undefined=options.providerLite?{data:[],length:0,seen:new WeakMap()}:undefined;
  const provider:Scene['getActiveMeshCandidates']=()=>{
   const native=original.call(scene);if(!this.enabled){for(const g of this.groups)g.mesh.layerMask=0;return native;}if(!evaluating||typeof scene.customLODSelector==='function')return native;
   if(output)return this.visibleLite(native.data,native.length,output);
   const source=native.data.slice(0,native.length),present=this.presentMembers(source),usable=new Set<Group>();
   for(const group of this.groups){
    const state=group.visible,valid=!!state&&this.valid(group,present)&&this.visibleCompatible(group);
    if(!valid){group.mesh.layerMask=0;continue;}
    usable.add(group);
    group.mesh.layerMask=state.mask;
    group.mesh.receiveShadows=state.receive;group.mesh.renderingGroupId=state.renderGroup;
    group.mesh.useVertexColors=state.colors;group.mesh.hasVertexAlpha=state.alpha;
   }
   const data=this.replaceInOrder(source,usable);
   return {data,length:data.length};
  };
  scene.getActiveMeshCandidates=provider;
  this.restoreVisible=()=>{if(scene.getActiveMeshCandidates===provider)scene.getActiveMeshCandidates=original;scene.onBeforeActiveMeshesEvaluationObservable.remove(before);scene.onAfterActiveMeshesEvaluationObservable.remove(after);scene.onBeforeRenderObservable.remove(begin);scene.onAfterRenderObservable.remove(end);};
  scene.onDisposeObservable.addOnce(()=>this.dispose());
 }
 private build(scene:Scene,sources:readonly Mesh[],size:number,budget:number):void{
  const buckets=new Map<string,Mesh[]>();
  for(const mesh of sources){
   mesh.computeWorldMatrix(true);const center=mesh.getBoundingInfo().boundingBox.centerWorld;
   const key=[mesh.material!.uniqueId,Math.floor(center.x/size),Math.floor(center.y/size),Math.floor(center.z/size),mesh.layerMask,mesh.receiveShadows,mesh.renderingGroupId,mesh.useVertexColors,mesh.hasVertexAlpha,mesh.sideOrientation,mesh.getVerticesDataKinds().sort().join(','),mesh.lightSources.map(l=>l.uniqueId).join(',')].join('|');
   const group=buckets.get(key)??[];group.push(mesh);buckets.set(key,group);
  }
  const estimate=(meshes:Mesh[])=>meshes.reduce((n,m)=>n+m.getTotalVertices()*m.getVerticesDataKinds().reduce((s,k)=>s+(m.getVertexBuffer(k)?.getSize()??0)*4,0)+m.getTotalIndices()*4,0);
  const candidates=[...buckets.values()].filter(meshes=>meshes.length>=4).map(meshes=>({meshes,bytes:estimate(meshes)}))
   .sort((a,b)=>(b.meshes.length-1)/b.bytes-(a.meshes.length-1)/a.bytes);
  let reservedBytes=0;
  for(const {meshes,bytes} of candidates){
   if(reservedBytes+bytes>budget)continue;
   const material=meshes[0].material!;
   const members=meshes.map(mesh=>({mesh,geometry:mesh.geometry,position:mesh.getVertexBuffer('position'),normal:mesh.getVertexBuffer('normal'),indexData:mesh.getIndices(),indexBuffer:mesh.geometry?.getIndexBuffer()??null,side:mesh.sideOrientation,renderGroup:mesh.renderingGroupId,world:Array.from(mesh.computeWorldMatrix().m),vertices:mesh.getTotalVertices(),indices:mesh.getTotalIndices()}));
   const normals=captureMergedNormalSources(meshes),merged=Mesh.MergeMeshes(meshes,false,true,undefined,false,false);if(!merged)continue;correctMergedNormals(merged,normals);
   reservedBytes+=bytes;
   merged.name='Static shadow batch '+material.name;merged.layerMask=0;merged.isPickable=false;merged.computeWorldMatrix(true);merged.freezeWorldMatrix();
   const first=meshes[0],compatible=meshes.every(m=>m.layerMask===first.layerMask&&m.receiveShadows===first.receiveShadows&&m.renderingGroupId===first.renderingGroupId&&m.useVertexColors===first.useVertexColors&&m.hasVertexAlpha===first.hasVertexAlpha);
   merged.sideOrientation=first.sideOrientation;
   for(const light of scene.lights){
    const affects=first.lightSources.includes(light);
    if(affects&&light.includedOnlyMeshes.length){light.includedOnlyMeshes.push(merged);this.lightLists.push({list:light.includedOnlyMeshes,mesh:merged});}
    else if(!affects&&light.excludedMeshes.some(m=>meshes.includes(m as Mesh))){light.excludedMeshes.push(merged);this.lightLists.push({list:light.excludedMeshes,mesh:merged});}
   }
   const group:Group={mesh:merged,material,members,visible:compatible&&first.layerMask?{mask:first.layerMask,receive:first.receiveShadows,renderGroup:first.renderingGroupId,colors:first.useVertexColors,alpha:first.hasVertexAlpha,side:first.sideOrientation}:undefined};
   // The hidden batch compiles its shader with its sources' mesh flags, so it is ready when first shown.
   if(group.visible){merged.receiveShadows=group.visible.receive;merged.renderingGroupId=group.visible.renderGroup;merged.useVertexColors=group.visible.colors;merged.hasVertexAlpha=group.visible.alpha;}this.groups.push(group);for(const member of members)this.replacements.set(member.mesh,group);
  }
 }
 private presentMembers(source:readonly AbstractMesh[]):Set<AbstractMesh>{
  const members=new Set<AbstractMesh>();
  for(const mesh of source)if(this.replacements.has(mesh))members.add(mesh);
  return members;
 }
 /** slice(0,length)'s prefix, without copying the native candidate array. */
 private prefixLength(source:readonly AbstractMesh[],length:number):number{
  const end=Math.min(source.length,Math.trunc(length)||0);return end<0?Math.max(0,source.length+end):end;
 }
 private presentLite(source:readonly AbstractMesh[],length:number):number{
  const stamp=++this.liteStamp,members=this.liteMembers!;
  for(let i=0;i<length;i++){
   const member=members.get(source[i]);if(!member||member.stamp===stamp)continue;member.stamp=stamp;
   const state=member.group.lite!;if(state.present!==stamp){state.present=stamp;state.count=0;}state.count++;
  }
  return stamp;
 }
 private replaceLite(source:readonly AbstractMesh[],length:number,stamp:number,output:LiteList):LiteList{
  const {data,seen}=output,members=this.liteMembers!;let count=0;
  for(let i=0;i<length;i++){
   const original=source[i],group=members.get(original)?.group,mesh=group&&group.lite!.usable===stamp?group.mesh:original;
   if(seen.get(mesh)===stamp)continue;seen.set(mesh,stamp);data[count++]=mesh;
  }
  data.length=count;output.length=count;return output;
 }
 private validLite(group:Group,stamp:number):boolean{
  const state=group.lite!;if(state.present!==stamp||state.count!==state.total)return false;
  const cached=this.inFrame?this.frameValid.get(group):undefined;if(cached!==undefined)return cached;
  const result=this.options.quickCheck?!group.mesh.isDisposed()&&this.quickUnchangedLite(group):this.unchanged(group);
  if(this.inFrame)this.frameValid.set(group,result);return result;
 }
 private visibleLite(source:readonly AbstractMesh[],length:number,output:LiteList):LiteList{
  length=this.prefixLength(source,length);const stamp=this.presentLite(source,length);
  for(const group of this.groups){
   const state=group.visible;
   if(!state||!this.validLite(group,stamp)||!this.visibleCompatibleLite(group)){group.mesh.layerMask=0;continue;}
   group.lite!.usable=stamp;group.mesh.layerMask=state.mask;
   group.mesh.receiveShadows=state.receive;group.mesh.renderingGroupId=state.renderGroup;
   group.mesh.useVertexColors=state.colors;group.mesh.hasVertexAlpha=state.alpha;
  }
  return this.replaceLite(source,length,stamp,output);
 }
 private replaceInOrder(source:readonly AbstractMesh[],usable:ReadonlySet<Group>):AbstractMesh[]{
  const seen=new Set<AbstractMesh>(),result:AbstractMesh[]=[];
  for(const original of source){
   const group=this.replacements.get(original),mesh=group&&usable.has(group)?group.mesh:original;
   if(!seen.has(mesh)){seen.add(mesh);result.push(mesh);}
  }
  return result;
 }
 private valid(group:Group,present:Set<AbstractMesh>):boolean{
  if(!group.members.every(m=>present.has(m.mesh)))return false;
  const cached=this.inFrame?this.frameValid.get(group):undefined;if(cached!==undefined)return cached;
  const result=this.unchanged(group);if(this.inFrame)this.frameValid.set(group,result);return result;
 }
 private unchanged(group:Group):boolean{
  if(group.mesh.isDisposed())return false;
  if(this.options.quickCheck)return this.quickUnchanged(group);
  for(const member of group.members){
   const mesh=member.mesh;
   if(mesh.isDisposed()||!eligible(mesh,this.options.staticMeshes)||mesh.material!==group.material||mesh.geometry!==member.geometry||mesh.getVertexBuffer('position')!==member.position||mesh.getVertexBuffer('normal')!==member.normal||mesh.getIndices()!==member.indexData||mesh.geometry?.getIndexBuffer()!==member.indexBuffer||mesh.sideOrientation!==member.side||mesh.renderingGroupId!==member.renderGroup||mesh.getTotalVertices()!==member.vertices||mesh.getTotalIndices()!==member.indices)return false;
   const matrix=mesh.computeWorldMatrix().m;for(let index=0;index<member.world.length;index++)if(member.world[index]!==matrix[index])return false;
  }
  return true;
 }
 /** Same answer as the full check: buffers keep their updatable state, so their identity
  * covers it; vertex alpha is the only mesh input to the material check at visibility 1;
  * a world matrix whose update flag is unchanged has not been written since the last check. */
 private quickUnchanged(group:Group):boolean{
  const material=group.material,staticMeshes=this.options.staticMeshes;let plain:boolean|undefined,alpha:boolean|undefined;
  for(const member of group.members){
   const mesh=member.mesh;
   if(mesh.isDisposed()||mesh.material!==material||mesh.geometry!==member.geometry||mesh.getVertexBuffer('position')!==member.position||mesh.getVertexBuffer('normal')!==member.normal||mesh.getIndices()!==member.indexData||mesh.geometry?.getIndexBuffer()!==member.indexBuffer||mesh.sideOrientation!==member.side||mesh.renderingGroupId!==member.renderGroup||mesh.getTotalVertices()!==member.vertices||mesh.getTotalIndices()!==member.indices||!fixedSource(mesh,staticMeshes))return false;
   if(mesh.hasVertexAlpha){alpha??=opaqueMaterial(material,mesh);if(!alpha)return false;}else{plain??=opaqueMaterial(material,mesh);if(!plain)return false;}
   const world=mesh.computeWorldMatrix();
   if(world.updateFlag!==member.worldFlag){const matrix=world.m;for(let index=0;index<16;index++)if(member.world[index]!==matrix[index])return false;member.worldFlag=world.updateFlag;}
  }
  return true;
 }
 private quickUnchangedLite(group:Group):boolean{
  const material=group.material,staticMeshes=this.options.staticMeshes;let plain:boolean|undefined,alpha:boolean|undefined;
  for(const member of group.members){
   const mesh=member.mesh,geometry=mesh.geometry;
   if(mesh.material!==material||geometry!==member.geometry||mesh.sideOrientation!==member.side||mesh.renderingGroupId!==member.renderGroup||mesh.isDisposed()||!fixedSource(mesh,staticMeshes)||!geometry?.isReady())return false;
   const buffers=geometry._vertexBuffers,indices=geometry._indices,raw=geometry as unknown as LiteGeometry,internal=mesh as unknown as LiteMesh,instance=internal._userInstancedBuffersStorage?.vertexBuffers;
   // Preserve Mesh's instance-buffer precedence, readiness and GPU-only index-count override.
   if((instance?.position??buffers.position)!==member.position||(instance?.normal??buffers.normal)!==member.normal||indices!==member.indexData||raw._indexBuffer!==member.indexBuffer||raw._totalVertices!==member.vertices||(raw._totalIndices!==undefined?raw._totalIndices:indices.length)!==member.indices)return false;
   if(mesh.hasVertexAlpha){alpha??=opaqueMaterial(material,mesh);if(!alpha)return false;}else{plain??=opaqueMaterial(material,mesh);if(!plain)return false;}
   // computeWorldMatrix's first return requires both frozen and clean; frozen alone is insufficient.
   const world=mesh.isWorldMatrixFrozen&&!internal._isDirty?mesh.worldMatrixFromCache:mesh.computeWorldMatrix();
   if(world.updateFlag!==member.worldFlag){const matrix=world.m;for(let index=0;index<16;index++)if(member.world[index]!==matrix[index])return false;member.worldFlag=world.updateFlag;}
  }
  return true;
 }
 private visibleCompatible(group:Group):boolean{
  const state=group.visible;if(!state)return false;const lights=group.mesh.lightSources;let lightSet:Set<Light>|undefined,effectChecked=false;
  for(const {mesh}of group.members){
   if(mesh.layerMask!==state.mask||mesh.receiveShadows!==state.receive||mesh.renderingGroupId!==state.renderGroup||mesh.useVertexColors!==state.colors||mesh.hasVertexAlpha!==state.alpha||mesh.sideOrientation!==state.side||mesh.lightSources.length!==lights.length)return false;
   for(let i=0;i<lights.length;i++)if(mesh.lightSources[i]!==lights[i]){
    if(!this.options.lightSet||!sameLights(mesh.lightSources,lights,group.material,lightSet??=new Set(lights)))return false;
    // Hidden batch effects can go stale: refresh their dirty defines once per group and
    // use the batch only when its own shader is ready with every light, including after fallbacks.
    if(!effectChecked){
     effectChecked=true;const sub=group.mesh.subMeshes[0];if(!sub||!group.material.isReadyForSubMesh(group.mesh,sub,false))return false;
     if(!sub.effect||!lastLightDefine(lights.length).test(sub.effect.defines))return false;
    }
    break;
   }
  }
  return true;
 }
 private visibleCompatibleLite(group:Group):boolean{
  const state=group.visible;if(!state)return false;const lights=group.mesh.lightSources,cache=group.lite!;let checked=false,limit=0;
  for(const {mesh}of group.members){
   const source=mesh.lightSources;
   if(mesh.layerMask!==state.mask||mesh.receiveShadows!==state.receive||mesh.renderingGroupId!==state.renderGroup||mesh.useVertexColors!==state.colors||mesh.hasVertexAlpha!==state.alpha||mesh.sideOrientation!==state.side||source.length!==lights.length)return false;
   for(let i=0;i<lights.length;i++)if(source[i]!==lights[i]){
    if(!this.options.lightSet)return false;
    if(!checked){
     // Light lists mutate in place. Rebuild membership only when the batch's list actually changes.
     const order=cache.lightOrder;let changed=order.length!==lights.length;
     for(let j=0;!changed&&j<lights.length;j++)changed=order[j]!==lights[j];
     if(changed){cache.lights.clear();for(let j=0;j<lights.length;j++){order[j]=lights[j];cache.lights.add(lights[j]);}order.length=lights.length;cache.lightPattern=lastLightDefine(lights.length);}
     limit=GetSupportedSimultaneousLights(group.material.getScene(),(group.material as Material&{maxSimultaneousLights?:number}).maxSimultaneousLights??4);
    }
    if(!(source.length<=limit))return false;for(let j=0;j<source.length;j++)if(!cache.lights.has(source[j]))return false;
    if(!checked){
     checked=true;const sub=group.mesh.subMeshes[0];if(!sub||!group.material.isReadyForSubMesh(group.mesh,sub,false))return false;
     if(!sub.effect||!cache.lightPattern!.test(sub.effect.defines))return false;
    }
    break;
   }
  }
  return true;
 }
 bind(shadow:ShadowGenerator):void{
  this.unbind();const map=shadow.getShadowMap();if(!map||!this.groups.length)return;const previous=map.getCustomRenderList;
  // ObjectRenderer consumes each pass synchronously, through RenderingManager.render (including particles).
  // Allocate per binding so another map cannot overwrite a still-consumed provider/selector list.
  const output:LiteList|undefined=this.options.providerLite?{data:[],length:0,seen:new WeakMap()}:undefined;
  const selector:Selector=(pass,list,length)=>{
   const prior=previous?.(pass,list,length);if(!this.enabled)return prior??null;const selected=prior??list;if(!selected)return null;
   if(output){
    const count=this.prefixLength(selected,prior?prior.length:length),stamp=this.presentLite(selected,count);
    for(const group of this.groups)if(this.validLite(group,stamp))group.lite!.usable=stamp;
    return this.replaceLite(selected,count,stamp,output).data;
   }
   const source=selected.slice(0,prior?prior.length:length),present=this.presentMembers(source),usable=new Set<Group>();
   for(const group of this.groups)if(this.valid(group,present))usable.add(group);
   return this.replaceInOrder(source,usable);
  };
  map.getCustomRenderList=selector;this.bound={map,previous,selector};
 }
 unbind():void{if(this.bound){const {map,previous,selector}=this.bound;if(map.getCustomRenderList===selector)map.getCustomRenderList=previous;this.bound=undefined;}}
 /** True when this mesh is one of the sources replaced by a batch. */
 covers(mesh:AbstractMesh):boolean{return this.replacements.has(mesh);}
 get stats(){const buffers=new Map<DataBuffer,number>();for(const g of this.groups){const geometry=g.mesh.geometry;if(!geometry)continue;const index=geometry.getIndexBuffer();if(index)buffers.set(index,index.capacity||geometry.getTotalIndices()*(index.is32Bits?4:2));for(const buffer of Object.values(geometry.getVertexBuffers()??{})){const data=buffer.getBuffer();if(data)buffers.set(data,data.capacity);}}return {enabled:this.enabled,groups:this.groups.length,sources:this.replacements.size,triangles:this.groups.reduce((n,g)=>n+g.mesh.getTotalIndices()/3,0),gpuBufferBytes:[...buffers.values()].reduce((n,b)=>n+b,0)};}
 dispose():void{this.restoreVisible();this.unbind();for(const {list,mesh}of this.lightLists){const i=list.indexOf(mesh);if(i>=0)list.splice(i,1);}this.lightLists=[];for(const group of this.groups)group.mesh.dispose(false,false);this.groups=[];this.replacements.clear();this.frameValid.clear();this.liteMembers?.clear();}
}

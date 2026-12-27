import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {InstancedMesh} from '@babylonjs/core/Meshes/instancedMesh';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Culling/ray';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {AssetContainer} from '@babylonjs/core/assetContainer';
import type {Scene} from '@babylonjs/core/scene';
import {selectSceneryLod} from './sceneryLodPolicy';
import {borrowSceneryVertices,decodeSceneryIndices,fetchSceneryLod,type SceneryIndexLod,type SceneryLodLevel} from './sceneryIndexLod';

export type SceneryLodFamily={
 sourceUrl:string;sha256:string;
 parts:{id:string;sourceVertices:number;sourceIndices:number}[];
}&({indexBuffer?:never;levels:(SceneryLodLevel&{url:string})[]}|{indexBuffer:SceneryIndexLod;levels:SceneryLodLevel[]});
export type SceneryIndexLodFamily=Extract<SceneryLodFamily,{indexBuffer:SceneryIndexLod}>;
type Entry={high:AbstractMesh;source:Mesh;geometry:Mesh['geometry'];mask:number;lows:InstancedMesh[];errors:number[];level:number;sourceBuffersMatch?:()=>boolean};
/** Main-pass LOD only. Original objects remain enabled, with original geometry,
 * materials and shadow-list membership for collision, exposure and shadow queries.
 * No global LOD selector or active-mesh-provider replacement.
 */
export class SceneryMeshLods{
 private entries:Entry[]=[];
 private containers:AssetContainer[]=[];
 private pending:{family:SceneryLodFamily;source:AssetContainer;instances:AbstractMesh[]}[]=[];
 private dead=false;private started=false;private pinned=false;private lastPinned=false;
 private capturePins=0;
 private lastTime=-Infinity;private lastProjection=0;private lastCamera=new Vector3(Infinity,Infinity,Infinity);
 private lastDirection=new Vector3();
 private readonly relativePosition=new Vector3();
 private readonly projectedErrors:number[]=[];
 private readyPromise:Promise<void>=Promise.resolve();
 private downloadAbort=new AbortController();private loadingContainers=new Set<AssetContainer>();
 private finishDisposed!:()=>void;private disposedPromise=new Promise<void>(resolve=>{this.finishDisposed=resolve;});
 private after;private before;private onDispose;
 private failures:string[]=[];
 private fixedTriangles=0;
 constructor(private scene:Scene,private options:{inheritSourceLights?:boolean;deferLoading?:boolean}={}){
  this.after=options.deferLoading?null:scene.onAfterRenderObservable.addOnce(()=>{void this.startLoading();});
  this.before=scene.onBeforeRenderObservable.add(()=>this.update());
  this.onDispose=scene.onDisposeObservable.addOnce(()=>this.dispose());
 }
 register(family:SceneryLodFamily,source:AssetContainer,instances:AbstractMesh[]){this.pending.push({family,source,instances});}
 /** Scene owners call this only after latching readiness of the original scene. */
 startLoading():Promise<void>{if(!this.dead&&!this.started){this.started=true;this.readyPromise=Promise.race([this.load(),this.disposedPromise]);}return this.readyPromise;}
 setPinned(value:boolean){this.pinned=value;}
 holdOriginal():()=>void{
  this.capturePins++;this.update(true);
  let held=true;
  return ()=>{
   if(!held)return;
   held=false;this.capturePins--;
   if(!this.capturePins)this.update(true);
  };
 }
 get ready(){return this.readyPromise;}
 private pointer(mesh:AbstractMesh):string|undefined{return mesh._internalMetadata?.gltf?.pointers?.find((p:string)=>/^\/meshes\/\d+\/primitives\/\d+$/.test(p));}
 private async loadLevel(url:string):Promise<AssetContainer|undefined>{
  // SceneLoader's URL request can be silently aborted by scene disposal. Own
  // this optional download so cancellation settles; decode the same GLB bytes.
  const bytes=await fetchSceneryLod(url,this.downloadAbort.signal);if(this.dead)return;
  const container=await LoadAssetContainerAsync(new Uint8Array(bytes),this.scene,{pluginExtension:'.glb',rootUrl:url.slice(0,url.lastIndexOf('/')+1)});
  if(this.dead){container.dispose();return;}this.loadingContainers.add(container);return container;
 }
 private discardLoading(containers:readonly AssetContainer[]){for(const c of containers)if(this.loadingContainers.delete(c))c.dispose();}
 private async loadLevels(family:SceneryLodFamily,originals:Map<string|undefined,Mesh>,loaded:AssetContainer[]){
  if(family.indexBuffer){
   const indices=await decodeSceneryIndices(family.indexBuffer,family.levels,originals,this.downloadAbort.signal);
   if(this.dead)return;
   const owner=new AssetContainer(this.scene);
   this.loadingContainers.add(owner);loaded.push(owner);
   return indices.map(level=>new Map(Array.from(level,([id,data])=>{
    const prototype=borrowSceneryVertices(originals.get(id)!,data);
    owner.meshes.push(prototype);
    return [id,prototype] as const;
   })));
  }
  for(const level of family.levels){
   const container=await this.loadLevel(level.url);
   if(!container)return;
   loaded.push(container);
   for(const mesh of container.meshes)mesh.setEnabled(false);
  }
  return loaded.map(container=>new Map(container.meshes.filter((m):m is Mesh=>m instanceof Mesh&&m.getTotalVertices()>0).map(m=>[this.pointer(m),m])));
 }
 private async load(){
  for(const {family,source,instances}of this.pending){
   const loaded:AssetContainer[]=[],created:Entry[]=[];let fixedTriangles=0;
   try{
    if(this.dead)return;
    const originals=new Map(source.meshes.filter((m):m is Mesh=>m instanceof Mesh&&m.getTotalVertices()>0).map(m=>[this.pointer(m),m]));
    for(const p of family.parts){const m=originals.get(p.id);if(!m||m.getTotalVertices()!==p.sourceVertices||m.getTotalIndices()!==p.sourceIndices)throw Error('Source primitive mismatch');}
    const levels=await this.loadLevels(family,originals,loaded);
    if(!levels||this.dead){this.discardLoading(loaded);return;}
    for(const p of family.parts){
     const original=originals.get(p.id)!;
     const members=instances.filter(m=>m===original||m instanceof InstancedMesh&&m.sourceMesh===original);
     if(family.levels.every(l=>{const part=l.parts.find(p2=>p2.id===p.id);return part?.indices===p.sourceIndices&&part.localError===0;})){
      // Unchanged grass needs neither copied buffers nor per-instance LOD nodes.
      for(const level of levels)level.get(p.id)?.dispose();fixedTriangles+=members.length*p.sourceIndices/3;continue;
     }
     const prototypes=levels.map((level,i)=>{const m=level.get(p.id),spec=family.levels[i].parts.find(p2=>p2.id===p.id);if(!m||!spec||m.getTotalIndices()!==spec.indices)throw Error('LOD primitive mismatch');m.material=original.material;m.receiveShadows=original.receiveShadows;return m;});
     const geometry=original.geometry;
     const borrowed=family.indexBuffer?Object.entries(geometry?.getVertexBuffers()??{}):[];
     const indexBuffer=family.indexBuffer?geometry?.getIndexBuffer():undefined;
     const sourceBuffersMatch=family.indexBuffer?()=>geometry?.getIndexBuffer()===indexBuffer&&
      borrowed.every(([kind,buffer])=>geometry?.getVertexBuffer(kind)===buffer&&!buffer.isDisposed):undefined;
     for(const high of members){
      const entry:Entry={high,source:original,geometry,mask:high.layerMask,lows:[],errors:family.levels.map(l=>l.parts.find(p2=>p2.id===p.id)!.localError),level:0,sourceBuffersMatch};created.push(entry);
      for(const [i,prototype]of prototypes.entries()){
       const low=prototype.createInstance(`${high.name} render LOD${i+1}`);low.parent=high.parent;low.position.copyFrom(high.position);low.scaling.copyFrom(high.scaling);low.rotation.copyFrom(high.rotation);low.rotationQuaternion=high.rotationQuaternion?.clone()??null;
       low.isPickable=false;low.layerMask=entry.mask;low.receiveShadows=high.receiveShadows;low.renderingGroupId=high.renderingGroupId;low.metadata={renderLod:true,sourceId:high.uniqueId};low.setEnabled(false);entry.lows.push(low);
      }
     }
    }
    this.entries.push(...created);this.containers.push(...loaded);for(const c of loaded)this.loadingContainers.delete(c);this.fixedTriangles+=fixedTriangles;this.lastTime=-Infinity;
   }catch(error){for(const e of created){if(!e.high.isDisposed())e.high.layerMask=e.mask;for(const low of e.lows)low.dispose();}this.discardLoading(loaded);if(this.dead)return;this.failures.push(String(error));console.warn('Optional scenery LOD unavailable; original retained',error);}
  }
  this.pending=[];
 }
 update(force=false){
  if(this.dead||!this.entries.length)return;
  const pinned=this.pinned||this.capturePins>0;
  if(pinned){
   if(force||!this.lastPinned)for(const entry of this.entries){
    if(!entry.high.isDisposed())entry.high.layerMask=entry.mask;
    for(const low of entry.lows)low.setEnabled(false);
    entry.level=0;
   }
   this.lastPinned=true;
   return;
  }
  const camera=this.scene.activeCamera;if(!camera)return;
  const projection=Math.abs(camera.getProjectionMatrix().m[5])*this.scene.getEngine().getRenderHeight()/2,now=performance.now();
  const view=camera.getViewMatrix().m;
  const directionChange=(view[2]-this.lastDirection.x)**2+(view[6]-this.lastDirection.y)**2+(view[10]-this.lastDirection.z)**2;
  if(!force&&!this.lastPinned&&now-this.lastTime<100&&projection===this.lastProjection&&directionChange<.0001&&
   Vector3.DistanceSquared(camera.globalPosition,this.lastCamera)<1)return;
  this.lastTime=now;this.lastPinned=false;this.lastProjection=projection;this.lastCamera.copyFrom(camera.globalPosition);
  this.lastDirection.set(view[2],view[6],view[10]);
  const forward=camera.getForwardRay().direction;
  const readyPrototypes=new Map<Mesh,boolean>();
  for(const e of this.entries){
   const high=e.high;
   if(high.isDisposed()||!high.isEnabled()||!high.isVisible||high.visibility!==1||high.billboardMode!==0||
    e.source.geometry!==e.geometry||!(e.sourceBuffersMatch?.()??true)){
    if(!high.isDisposed()&&high.layerMask!==e.mask)high.layerMask=e.mask;
    for(const low of e.lows)if(low.isEnabled(false))low.setEnabled(false);
    e.level=0;
    continue;
   }
   high.computeWorldMatrix();
   const sphere=high.getBoundingInfo().boundingSphere;
   sphere.centerWorld.subtractToRef(camera.globalPosition,this.relativePosition);
   const distance=this.relativePosition.length()-sphere.radiusWorld;
   const depth=Math.max(.01,Vector3.Dot(this.relativePosition,forward)-sphere.radiusWorld);
   const scale=sphere.radiusWorld/Math.max(1e-8,sphere.radius);
   const projectionDepth=camera.mode===1?1:depth;
   this.projectedErrors.length=e.errors.length;
   for(let i=0;i<e.errors.length;i++)this.projectedErrors[i]=e.errors[i]*scale*projection/projectionDepth;
   let level=selectSceneryLod(this.projectedErrors,distance,e.level);
   if(level){const low=e.lows[level-1];
    if(this.options.inheritSourceLights){
     // Instanced traffic renders with its container source's effective light
     // list, which may differ from new meshes' membership-based selection.
     // Mirror that list only on the owned LOD prototype, including its order.
     const target=low.sourceMesh,lights=e.source.lightSources;
     if(target.lightSources.length!==lights.length||target.lightSources.some((light,i)=>light!==lights[i])){
      target.lightSources.splice(0,target.lightSources.length,...lights);target._markSubMeshesAsLightDirty();
     }
    }
    // Local lights may explicitly include/exclude the original. Keep the original
    // unless the replacement receives the same lights and material.
    if(low.material!==high.material||!low.getPivotMatrix().equals(high.getPivotMatrix())||low.lightSources.length!==high.lightSources.length||low.lightSources.some(l=>!high.lightSources.includes(l)))level=0;
    if(level&&level!==e.level){
     // A newly selected prototype may still be compiling an instanced shader.
     // Leave the original visible and retry on the next selection update.
     const prototype=low.sourceMesh;
     let ready=readyPrototypes.get(prototype);
     if(ready===undefined){ready=low.isReady(true);readyPrototypes.set(prototype,ready);}
     if(!ready)level=0;
    }
   }
   const mask=level?0:e.mask;
   if(high.layerMask!==mask)high.layerMask=mask;
   e.lows.forEach((low,i)=>{
    if(level===i+1){low.parent=high.parent;low.position.copyFrom(high.position);low.scaling.copyFrom(high.scaling);low.rotation.copyFrom(high.rotation);if(high.rotationQuaternion){if(low.rotationQuaternion)low.rotationQuaternion.copyFrom(high.rotationQuaternion);else low.rotationQuaternion=high.rotationQuaternion.clone();}else low.rotationQuaternion=null;}
    const enabled=level===i+1;
    low.layerMask=e.mask;low.receiveShadows=high.receiveShadows;low.renderingGroupId=high.renderingGroupId;
    if(low.isEnabled(false)!==enabled)low.setEnabled(enabled);
   });e.level=level;
  }
 }
 get stats(){return {started:this.started,parts:this.entries.length,levels:[0,1,2].map(n=>this.entries.filter(e=>e.level===n).length),failures:[...this.failures],sourceTriangles:this.entries.reduce((n,e)=>n+e.high.getTotalIndices()/3,this.fixedTriangles),selectedTriangles:this.entries.reduce((n,e)=>n+(e.level?e.lows[e.level-1]:e.high).getTotalIndices()/3,this.fixedTriangles)};}
 dispose(){if(this.dead)return;this.dead=true;this.downloadAbort.abort();this.finishDisposed();this.scene.onAfterRenderObservable.remove(this.after);this.scene.onBeforeRenderObservable.remove(this.before);this.scene.onDisposeObservable.remove(this.onDispose);for(const e of this.entries){if(!e.high.isDisposed())e.high.layerMask=e.mask;for(const low of e.lows)low.dispose();}for(const c of this.loadingContainers)c.dispose();this.loadingContainers.clear();for(const c of this.containers)c.dispose();this.entries=[];this.containers=[];this.pending=[];this.fixedTriangles=0;}
}

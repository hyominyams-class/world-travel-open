import {Ray} from '@babylonjs/core/Culling/ray';
import {PickingInfo} from '@babylonjs/core/Collisions/pickingInfo';
import {Vector3,type Matrix} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {InstancedMesh} from '@babylonjs/core/Meshes/instancedMesh';
import type {Geometry} from '@babylonjs/core/Meshes/geometry';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

import {buildShadeTree,distanceToShadeSurface,type PackedShadeTree,type ShadeSurface,type ShadeTree} from './shadeTriangleIndex';

/** Exact source triangles, accelerated in local space. Rendering and the five
 * footprint samples are unchanged. Moving/skinned/updatable geometry retains
 * Babylon's original intersection path. Shared tree geometry has one index per
 * drawn index range. */
const surfaces=new WeakMap<Geometry,Map<string,ShadeSurface>>();
const frozenInverses=new WeakMap<AbstractMesh,{matrix:Matrix;version:number;inverse:Matrix}>();
let partialRanges=false;
/** Phase 1-0 (`shadeIndexAll`): also index a mesh whose single submesh draws part
 * of a shared index buffer. Native picking tests exactly that range as well. */
export function configureShadeIndex(options:{partialRanges:boolean}){partialRanges=options.partialRanges;}
function staticSource(mesh:AbstractMesh):Mesh|undefined{return mesh instanceof InstancedMesh?mesh.sourceMesh:mesh instanceof Mesh?mesh:undefined;}
type IndexRange={start:number;count:number;key:string};
function indexableSource(mesh:AbstractMesh,minimumIndices:number):{source:Mesh;range:IndexRange}|undefined{
 const source=staticSource(mesh);
 const [range,...extra]=mesh.subMeshes??[];
 if(!source||!range||!mesh.material||mesh.material.fillMode!==0||source.skeleton||source.morphTargetManager||
  source.bakedVertexAnimationManager||source.hasThinInstances||source.getVertexBuffer('position')?.isUpdatable()||extra.length)return;
 const total=source.getTotalIndices(),whole=range.indexStart===0&&range.indexCount===total;
 if(!whole&&!(partialRanges&&range.indexCount>0&&range.indexCount%3===0&&range.indexStart>=0&&range.indexStart+range.indexCount<=total))return;
 if((whole?mesh.getTotalIndices():range.indexCount)<minimumIndices)return;
 return {source,range:{start:range.indexStart,count:range.indexCount,key:whole?'all':`${range.indexStart}:${range.indexCount}`}};
}
/** QA (lifeDebug.qa.shadeCoverage): which casters the ground-shade check tests through
 * an index and which fall back to native picking, and why. */
export function shadeCoverage(casters:readonly AbstractMesh[]){
 const rows=casters.map(mesh=>{
  const source=staticSource(mesh),sub=mesh.subMeshes??[],indices=sub.length===1?sub[0].indexCount:mesh.getTotalIndices();
  const found=indexableSource(mesh,12_000),geometry=found?.source.geometry;
  const state=found?(geometry&&surfaceFor(geometry,found.range)?'ready':'pending'):
   !source?'unsupported':source.hasThinInstances?'thin':source.skeleton||source.morphTargetManager||source.bakedVertexAnimationManager?'deforming':
   source.getVertexBuffer('position')?.isUpdatable()?'updatable':sub.length>1?'multi':indexableSource(mesh,0)?'small':'range';
  return {name:mesh.name,state,indices,subMeshes:sub.length,enabled:mesh.isEnabled()&&mesh.isVisible};
 });
 const byState:Record<string,{casters:number;indices:number}>={};
 for(const row of rows){const s=byState[row.state]??={casters:0,indices:0};s.casters++;s.indices+=row.indices;}
 return {byState,largestNative:rows.filter(r=>r.state!=='ready').sort((a,b)=>b.indices-a.indices).slice(0,12)};
}
function rangeIndices(indices:ArrayLike<number>,range:IndexRange):ArrayLike<number>{
 if(range.key==='all')return indices;
 return ArrayBuffer.isView(indices)?(indices as Uint32Array).subarray(range.start,range.start+range.count):Array.prototype.slice.call(indices,range.start,range.start+range.count);
}
function surfaceFor(geometry:Geometry,range:IndexRange){return surfaces.get(geometry)?.get(range.key);}
/** Ranges a worker is still building, so a later pass (1-5 `shadeEarly`) never queues them twice. */
const inFlight=new WeakMap<Geometry,Set<string>>();
function storeSurface(geometry:Geometry,range:IndexRange,surface:ShadeSurface){
 let byRange=surfaces.get(geometry);if(!byRange)surfaces.set(geometry,byRange=new Map());byRange.set(range.key,surface);
}
function prepareSurfaces(casters:readonly AbstractMesh[],minimumIndices=12_000){
 for(const mesh of casters){
  const found=indexableSource(mesh,minimumIndices);
  if(!found)continue;
  const {source,range}=found,geometry=source.geometry,positions=source.getVerticesData('position'),all=source.getIndices();
  if(!geometry||!positions||!all||surfaceFor(geometry,range))continue;
  const indices=rangeIndices(all,range);
  storeSurface(geometry,range,{positions,indices,tree:buildShadeTree(positions,indices)});
 }
}
function inverseWorldMatrix(mesh:AbstractMesh,matrix:Matrix):Matrix{
 if(!mesh.isWorldMatrixFrozen||mesh.isWorldMatrixCameraDependent()){
  frozenInverses.delete(mesh);
  return matrix.clone().invert();
 }
 const cached=frozenInverses.get(mesh);
 if(cached?.matrix===matrix&&cached.version===matrix.updateFlag)return cached.inverse;
 const inverse=matrix.clone().invert();
 frozenInverses.set(mesh,{matrix,version:matrix.updateFlag,inverse});
 return inverse;
}
function localSurface(ray:Ray,mesh:AbstractMesh,minimumIndices=0){
 const found=indexableSource(mesh,minimumIndices),indexed=found?.source.geometry?surfaceFor(found.source.geometry,found.range):undefined;
 if(!indexed)return;
 const matrix=mesh.computeWorldMatrix(true),local=Ray.Transform(ray,inverseWorldMatrix(mesh,matrix));
 const bounds=mesh.getBoundingInfo();
 if(!local.intersectsBox(bounds.boundingBox)||!local.intersectsSphere(bounds.boundingSphere))return;
 return {indexed,local,matrix};
}

/** An undefined result keeps the native triangle picker in charge. */
export function readyIndexedShade(ray:Ray,mesh:AbstractMesh):boolean|undefined{
 const found=indexableSource(mesh,12_000);
 if(!found?.source.geometry||!surfaceFor(found.source.geometry,found.range))return undefined;
 const hit=localSurface(ray,mesh);
 return !!hit&&Number.isFinite(distanceToShadeSurface(hit.local,hit.indexed,true));
}

/** Build shade indexes off the main thread. With `spread`, one geometry is copied
 * and posted per task so entering a large place never blocks a frame on copies. */
export function prepareShadeInWorker(casters:readonly AbstractMesh[],options:{spread?:boolean}={}){
 const pending=new Map<number,{source:Mesh;geometry:Geometry;range:IndexRange;positions:ArrayLike<number>;all:ArrayLike<number>;indices:ArrayLike<number>;
  positionBuffer:ReturnType<Mesh['getVertexBuffer']>}>();
 const scheduled=new Set<string>(),geometryIds=new WeakMap<Geometry,number>();
 let worker:Worker|undefined,prepared=0,nextGeometryId=0,timer:ReturnType<typeof setTimeout>|undefined;
 const release=(geometry:Geometry,range:IndexRange)=>{inFlight.get(geometry)?.delete(range.key);};
 const dispose=()=>{clearTimeout(timer);timer=undefined;worker?.terminate();worker=undefined;for(const entry of pending.values())release(entry.geometry,entry.range);pending.clear();};
 try{
  if(typeof Worker!=='undefined')worker=new Worker(new URL('./shadeIndex.worker.ts',import.meta.url),{type:'module'});
  if(worker){
   worker.onmessage=(event:MessageEvent<{id:number;tree:ShadeTree|PackedShadeTree}>)=>{
    const {id,tree}=event.data,entry=pending.get(id);
    if(!entry)return;
    pending.delete(id);
    const {source,geometry,range,positionBuffer,all,indices,positions}=entry;release(geometry,range);
    if(!source.isDisposed()&&source.geometry===geometry&&source.getVertexBuffer('position')===positionBuffer&&source.getIndices()===all){
     storeSurface(geometry,range,{positions,indices,tree});prepared++;
    }
    if(!pending.size&&!jobs.length)dispose();
   };
   worker.onerror=dispose;
   const jobs:(()=>void)[]=[];
   for(const mesh of casters){
    const found=indexableSource(mesh,12_000),geometry=found?.source.geometry;
    if(!found||!geometry||surfaceFor(geometry,found.range)||inFlight.get(geometry)?.has(found.range.key))continue;
    let geometryId=geometryIds.get(geometry);if(geometryId===undefined)geometryIds.set(geometry,geometryId=++nextGeometryId);
    const key=`${geometryId}|${found.range.key}`;
    if(scheduled.has(key))continue;
    const {source,range}=found,positions=source.getVerticesData('position'),all=source.getIndices();
    if(!positions||!all)continue;
    scheduled.add(key);
    let building=inFlight.get(geometry);if(!building)inFlight.set(geometry,building=new Set());building.add(found.range.key);
    const id=scheduled.size,positionBuffer=source.getVertexBuffer('position'),indices=rangeIndices(all,range);
    pending.set(id,{source,geometry,range,positions,all,indices,positionBuffer});
    jobs.push(()=>{
     if(!worker)return;
     const vertices=new Float32Array(positions),faces=new Uint32Array(indices);
     worker.postMessage({id,positions:vertices,indices:faces,packed:!!options.spread},[vertices.buffer,faces.buffer]);
    });
   }
   if(options.spread){
    const next=()=>{timer=undefined;jobs.shift()?.();if(jobs.length&&worker)timer=setTimeout(next,0);};
    if(jobs.length)timer=setTimeout(next,0);
   }else{for(const job of jobs.splice(0))job();}
   if(!pending.size)dispose();
  }
 }catch{dispose();}
 return {dispose,get status(){return {scheduled:scheduled.size,prepared,pending:pending.size};}};
}

export function staticShadeRay(casters:readonly AbstractMesh[]){
 prepareSurfaces(casters);
 return (ray:Ray,mesh:AbstractMesh):boolean=>{
  return readyIndexedShade(ray,mesh)??!!ray.intersectsMesh(mesh,true).hit;
 };
}
/** Nearest contact on the same source surface, for continuous camera collision. */
export function staticCameraRay(casters:readonly AbstractMesh[],minimumIndices=12_000){
 prepareSurfaces(casters,minimumIndices);
 return (ray:Ray,mesh:AbstractMesh):PickingInfo=>{
  const found=indexableSource(mesh,0);if(!found?.source.geometry||!surfaceFor(found.source.geometry,found.range))return ray.intersectsMesh(mesh,false);
  const info=new PickingInfo(),hit=localSurface(ray,mesh);if(!hit)return info;
  const distance=distanceToShadeSurface(hit.local,hit.indexed,false);if(!Number.isFinite(distance))return info;
  info.hit=true;info.pickedMesh=mesh;info.pickedPoint=Vector3.TransformCoordinates(hit.local.origin.add(hit.local.direction.scale(distance)),hit.matrix);info.distance=Vector3.Distance(ray.origin,info.pickedPoint);return info;
 };
}

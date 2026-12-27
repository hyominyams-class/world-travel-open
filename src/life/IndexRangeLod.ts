import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {decodeSceneryIndices,type SceneryIndexLod} from './sceneryIndexLod';

export interface IndexRangeLodSpec {
 sourceUrl:string;
 sourceSha256:string;
 url:string;
 sha256:string;
 cameraBounds:{min:[number,number,number];max:[number,number,number]};
 parts:{name:string;originalIndices:number;reducedIndices:number}[];
}

type IndexRangeLayout=Pick<IndexRangeLodSpec,'cameraBounds'|'parts'>;
export type IndexRangeSidecarSpec=Omit<IndexRangeLodSpec,'url'|'sha256'>&{indexBuffer:SceneryIndexLod};

/** Both draw ranges share the authored vertex and normal buffers. */
export class IndexRangeLod {
 private original=true;
 private readonly parts:{sub:SubMesh;originalIndices:number;reducedIndices:number}[];
 constructor(meshes:AbstractMesh[],private readonly spec:IndexRangeLayout,partCount:number,label:string){
  if(spec.parts.length!==partCount||new Set(spec.parts.map(p=>p.name)).size!==partCount)throw Error(`Invalid ${label} parts`);
  this.parts=spec.parts.map(part=>{
   const mesh=meshes.find(m=>m.name===part.name);
   const {originalIndices,reducedIndices}=part;
   const count=originalIndices+reducedIndices;
   if(!(mesh instanceof Mesh)||mesh.subMeshes.length!==1||mesh.getTotalIndices()!==count||mesh.subMeshes[0].indexStart!==0||mesh.subMeshes[0].indexCount!==count||
    !Number.isInteger(originalIndices)||!Number.isInteger(reducedIndices)||originalIndices%3||reducedIndices%3||reducedIndices<=0||reducedIndices>=originalIndices){
    throw Error(`Invalid ${label} draw range: ${part.name}`);
   }
   return {sub:mesh.subMeshes[0],originalIndices,reducedIndices};
  });
  this.select(true);
 }

 static async fromSidecar(meshes:AbstractMesh[],spec:IndexRangeSidecarSpec,signal:AbortSignal,partCount:number,label:string){
  if(spec.parts.length!==partCount||new Set(spec.parts.map(p=>p.name)).size!==partCount)throw Error(`Invalid ${label} parts`);
  const sources=spec.parts.map(part=>{
   const mesh=meshes.find(candidate=>candidate.name===part.name);
   const original=mesh instanceof Mesh?mesh.getIndices():null;
   if(!(mesh instanceof Mesh)||!original||mesh.geometry?.meshes.length!==1||
    mesh.subMeshes.length!==1||mesh.subMeshes[0].indexStart!==0||
    mesh.subMeshes[0].indexCount!==part.originalIndices||original.length!==part.originalIndices){
    throw Error(`Invalid ${label} source: ${part.name}`);
   }
   return {part,mesh,original,geometry:mesh.geometry};
  });
  const originals=new Map(sources.map(source=>[source.part.name,source.mesh]));
  const [reduced]=await decodeSceneryIndices(spec.indexBuffer,[{
   parts:spec.parts.map(part=>({id:part.name,indices:part.reducedIndices,localError:0})),
  }],originals,signal);
  signal.throwIfAborted();
  const combined=sources.map(({part,mesh,original,geometry})=>{
   if(mesh.isDisposed()||mesh.geometry!==geometry||mesh.getIndices()!==original){
    throw Error(`LOD source changed: ${part.name}`);
   }
   const result=new Uint32Array(original.length+part.reducedIndices);
   result.set(original);result.set(reduced.get(part.name)!,original.length);
   return result;
  });
  let applied=0;
  try{
   for(const [i,{mesh}] of sources.entries()){
    applied=i+1;
    mesh.setIndices(combined[i]);
   }
   return new IndexRangeLod(meshes,spec,partCount,label);
  }catch(error){
   for(const {mesh,original} of sources.slice(0,applied))mesh.setIndices(original);
   throw error;
  }
 }
 private select(original:boolean){
  this.original=original;
  for(const part of this.parts){
   part.sub.indexStart=original?0:part.originalIndices;
   part.sub.indexCount=original?part.originalIndices:part.reducedIndices;
  }
 }
 useOriginal(){if(!this.original)this.select(true);}
 /** A reflection or shadow target needs the authored range from its own view. */
 useOriginalInPass(target:Pick<RenderTargetTexture,'onBeforeBindObservable'|'onAfterUnbindObservable'>|undefined|null){
  if(!target)return;
  const previous:boolean[]=[];
  target.onBeforeBindObservable.add(()=>{previous.push(this.original);this.useOriginal();});
  target.onAfterUnbindObservable.add(()=>{const original=previous.pop();if(original!==undefined&&original!==this.original)this.select(original);});
 }

 update(eye:{x:number;y:number;z:number},fov:number,height:number,photo:boolean){
  const {min,max}=this.spec.cameraBounds;
  const inside=eye.x>=min[0]&&eye.x<=max[0]&&eye.y>=min[1]&&eye.y<=max[1]&&eye.z>=min[2]&&eye.z<=max[2];
  const original=photo||!inside||!(fov>=.65&&height<=1080);
  if(original!==this.original)this.select(original);
 }
 get stats(){return {original:this.original,parts:this.parts.length,triangles:this.parts.reduce((sum,p)=>sum+p.sub.indexCount/3,0)};}
}

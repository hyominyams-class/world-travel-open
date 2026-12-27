import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {BoundingInfo} from '@babylonjs/core/Culling/boundingInfo';
import {MeshoptCompression} from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import {Geometry} from '@babylonjs/core/Meshes/geometry';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {IndicesArray} from '@babylonjs/core/types';

export interface SceneryLodPart {
 id:string;
 localError:number;
 indices:number;
}
export interface SceneryLodLevel {parts:SceneryLodPart[]}
export interface SceneryIndexLod {
 url:string;
 sha256:string;
 bytes:number;
 ranges:{level:number;id:string;offset:number;bytes:number;count:number}[];
}

export async function matchesSceneryDigest(bytes:ArrayBuffer,expected:string):Promise<boolean>{
 if(!globalThis.crypto?.subtle||!(/^[a-f0-9]{64}$/).test(expected))return false;
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return Array.from(hash,byte=>byte.toString(16).padStart(2,'0')).join('')===expected;
}

export async function fetchSceneryLod(url:string,signal:AbortSignal):Promise<ArrayBuffer>{
 const options:RequestInit&{priority:'low'}={signal,priority:'low'};
 const response=await fetch(url,options);
 if(!response.ok)throw Error(`LOD HTTP ${response.status}: ${url}`);
 return response.arrayBuffer();
}

export async function decodeSceneryIndices(
 spec:SceneryIndexLod,levels:SceneryLodLevel[],originals:Map<string|undefined,Mesh>,signal:AbortSignal,
):Promise<Map<string,Uint32Array>[]>{
 const body=await fetchSceneryLod(`${spec.url}?v=${spec.sha256}`,signal);
 if(body.byteLength!==spec.bytes||!await matchesSceneryDigest(body,spec.sha256))throw Error('LOD index digest mismatch');
 const requirements=levels.map(()=>new Map<string,Uint32Array>());
 let offset=0;
 for(const range of spec.ranges){
  signal.throwIfAborted();
  const result=requirements[range.level-1],part=levels[range.level-1]?.parts.find(part=>part.id===range.id);
  const source=originals.get(range.id);
  if(!result||!part||!source||result.has(range.id)||range.offset!==offset||
   !Number.isSafeInteger(range.bytes)||range.bytes<1||offset+range.bytes>body.byteLength||
   !Number.isSafeInteger(range.count)||range.count!==part.indices||range.count<3||range.count%3!==0||
   range.count>=source.getTotalIndices())throw Error('Invalid LOD index range');
  const encoded=new Uint8Array(body,offset,range.bytes);
  const decoded=await MeshoptCompression.Default.decodeGltfBufferAsync(encoded,range.count,4,'INDICES');
  if(decoded.byteLength!==range.count*4)throw Error('Invalid decoded LOD index size');
  const indices=new Uint32Array(decoded.buffer,decoded.byteOffset,range.count);
  if(indices.some(index=>index>=source.getTotalVertices()))throw Error('LOD index outside source geometry');
  result.set(range.id,indices);
  offset+=range.bytes;
 }
 if(offset!==body.byteLength||requirements.some((result,i)=>result.size!==levels[i].parts.length))throw Error('Incomplete LOD indices');
 return requirements;
}

class BorrowedVertexGeometry extends Geometry{
 private readonly borrowed=new Map<string,VertexBuffer>();

 borrow(view:VertexBuffer,count:number){
  this.setVerticesBuffer(view,count);
  this.borrowed.set(view.getKind(),view);
 }

 override _rebuild(){
  const views=this.getVertexBuffers();
  if(!views){super._rebuild();return;}
  const removed:[string,VertexBuffer][]=[];
  // Babylon walks every Geometry during a context restore. The source owns
  // these shared Buffers; rebuild this geometry's index and instance data only.
  for(const [kind,view] of this.borrowed)if(views[kind]===view){
   delete views[kind];removed.push([kind,view]);
  }
  try{super._rebuild();}
  finally{for(const [kind,view] of removed)views[kind]=view;}
 }

 override dispose(){
  this.borrowed.clear();
  super.dispose();
 }
}

/** Borrow read-only vertex buffers. Keep the source alive until all borrowers are disposed. */
export function applyBorrowedSceneryVertices(source:Mesh,mesh:Mesh,indices:IndicesArray):void{
 const buffers=source.geometry?.getVertexBuffers(),vertices=source.getTotalVertices();
 if(!buffers||!Object.values(buffers).every(buffer=>buffer.getBuffer())||!vertices)throw Error('Missing LOD source buffers');
 const scene=source.getScene(),geometry=new BorrowedVertexGeometry(`scenery-shared-vertices-${mesh.uniqueId}`,scene);
 try{
  const bounds=source.getBoundingInfo().boundingBox;
  geometry._boundingInfo=new BoundingInfo(bounds.minimum,bounds.maximum);
  geometry.useBoundingInfoFromGeometry=true;
  for(const buffer of Object.values(buffers)){
   const view=new VertexBuffer(scene.getEngine(),buffer.getWrapperBuffer(),buffer.getKind(),{
    stride:buffer.byteStride,offset:buffer.byteOffset,size:buffer.getSize(),type:buffer.type,
    normalized:buffer.normalized,useBytes:true,takeBufferOwnership:false,
   });
   geometry.borrow(view,vertices);
  }
  geometry.setIndices(indices,vertices);
  geometry.applyToMesh(mesh);
 }catch(error){
  if(!geometry.isDisposed())geometry.dispose();
  throw error;
 }
}

export function borrowSceneryVertices(source:Mesh,indices:Uint32Array):Mesh{
 const mesh=new Mesh(`${source.name} index LOD prototype`,source.getScene());
 mesh.setEnabled(false);
 try{
  applyBorrowedSceneryVertices(source,mesh,indices);
  return mesh;
 }catch(error){mesh.dispose();throw error;}
}

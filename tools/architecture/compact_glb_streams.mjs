import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

/** Compact static glTF streams after an offline mesh edit. Retained compressed bytes are copied verbatim. */
export function compactGlbStreams(gltf,binary,{deduplicateMeshopt=false}={}){
 assert(!gltf.animations&&!gltf.skins&&!gltf.extensions);
 assert(gltf.buffers.length===1||gltf.buffers.length===2&&gltf.buffers[1].extensions?.EXT_meshopt_compression?.fallback);
 const priorViews=gltf.bufferViews,priorAccessors=gltf.accessors;
 const accessors=new Map(),views=new Map(),blocks=[];
 const sharedStreams=new Map();
 let offset=0,fallback=0;
 gltf.bufferViews=[];gltf.accessors=[];
 const addView=id=>{
  if(views.has(id))return views.get(id);
  const view=structuredClone(priorViews[id]),codec=view.extensions?.EXT_meshopt_compression;
  const stream=codec??view;
  assert.equal(stream.buffer,0);
  const from=stream.byteOffset??0;
  const stored=binary.subarray(from,from+stream.byteLength);
  assert.equal(stored.length,stream.byteLength);
  const digest=deduplicateMeshopt&&codec?createHash('sha256').update(stored).digest('hex'):undefined;
  const key=digest?[codec.mode,codec.filter??'NONE',codec.count,codec.byteStride,digest].join(':'):undefined;
  const shared=key===undefined?undefined:sharedStreams.get(key);
  if(shared){
   assert(stored.equals(shared.bytes));
   stream.byteOffset=shared.offset;
  }else{
   const pad=(-offset)&3;
   blocks.push(Buffer.alloc(pad),stored);
   offset+=pad;
   stream.byteOffset=offset;
   if(key!==undefined)sharedStreams.set(key,{offset,bytes:stored});
   offset+=stored.length;
  }
  if(codec){
   assert.equal(view.buffer,1);
   fallback=(fallback+3)&~3;view.byteOffset=fallback;fallback+=view.byteLength;
  }
  const index=gltf.bufferViews.push(view)-1;
  views.set(id,index);
  return index;
 };
 const addAccessor=id=>{
  if(accessors.has(id))return accessors.get(id);
  const accessor=priorAccessors[id];assert(!accessor.sparse&&!accessor.extensions);
  const index=gltf.accessors.push({...accessor,bufferView:addView(accessor.bufferView)})-1;
  accessors.set(id,index);
  return index;
 };
 for(const mesh of gltf.meshes)for(const part of mesh.primitives){
  assert(part.indices!==undefined&&!part.targets&&!part.extensions);
  part.indices=addAccessor(part.indices);
  for(const name of Object.keys(part.attributes))part.attributes[name]=addAccessor(part.attributes[name]);
 }
 for(const image of gltf.images)if(image.bufferView!==undefined)image.bufferView=addView(image.bufferView);
 gltf.buffers[0].byteLength=offset;
 if(gltf.buffers[1])gltf.buffers[1].byteLength=fallback;
 return {binary:Buffer.concat(blocks),accessors,views};
}

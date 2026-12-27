import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {MeshoptEncoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from './glb_geometry.mjs';

/** Replace index streams while copying every other stored buffer byte. */
export async function repackGlbIndices(source,sourcePath,replacements,file,{compressRaw=false,preserveTriangleCodec=false}={}){
 const g=structuredClone(source.json),encoded=new Map(),expected=new Map();
 await MeshoptEncoder.ready;
 const changedViews=new Set([...replacements.keys()].map(id=>g.accessors[id].bufferView));
 for(const viewId of changedViews){
  const view=g.bufferViews[viewId];
  let ext=view.extensions?.EXT_meshopt_compression;
  assert.equal(view.target,34963);
  const first=g.accessors.find(accessor=>accessor.bufferView===viewId);
  const stride=ext?.byteStride??({5123:2,5125:4}[first.componentType]);
  assert([2,4].includes(stride));
  if(!ext&&compressRaw){
   assert.equal(view.buffer,0);
   assert(g.extensionsRequired?.includes('EXT_meshopt_compression')&&g.buffers[1]?.extensions?.EXT_meshopt_compression?.fallback);
   ext={buffer:0,byteStride:stride};
   view.buffer=1;
   view.extensions={...view.extensions,EXT_meshopt_compression:ext};
  }
  const type=stride===2?Uint16Array:Uint32Array;
  const values=[];
  for(const [id,accessor] of g.accessors.entries()){
   if(accessor.bufferView!==viewId)continue;
   assert(!accessor.sparse&&accessor.type==='SCALAR'&&accessor.componentType===(stride===2?5123:5125));
   const indices=replacements.get(id)??source.accessor(id);
   assert(indices.length>0&&indices.length%3===0);
   const offset=values.length*stride;
   if(offset||accessor.byteOffset!==undefined)accessor.byteOffset=offset;
   accessor.count=indices.length;
   if(accessor.min||accessor.max){
    let min=Infinity,max=-Infinity;
    for(const index of indices){min=Math.min(min,index);max=Math.max(max,index);}
    if(accessor.min)accessor.min=[min];if(accessor.max)accessor.max=[max];
   }
   for(const index of indices)values.push(index);
   expected.set(id,indices);
  }
  const input=type.from(values);
  const bytes=new Uint8Array(input.buffer);
  const mode=preserveTriangleCodec&&ext?.mode==='TRIANGLES'?'TRIANGLES':'INDICES';
  const stored=ext?MeshoptEncoder.encodeGltfBuffer(bytes,input.length,stride,mode):bytes;
  if(ext){
   Object.assign(ext,{mode,count:input.length,byteLength:stored.length});
   delete ext.filter;
  }
  view.byteLength=input.byteLength;
  encoded.set(viewId,stored);
 }

 const blocks=[];let physical=0,logical=0;
 const append=bytes=>{
  const pad=(-physical)&3;blocks.push(Buffer.alloc(pad),bytes);physical+=pad;
  const offset=physical;physical+=bytes.length;return offset;
 };
 const stored=(model,id)=>{
  const view=model.json.bufferViews[id],block=view.extensions?.EXT_meshopt_compression??view;
  assert.equal(block.buffer,0);
  return model.binary.subarray(block.byteOffset??0,(block.byteOffset??0)+block.byteLength);
 };
 for(const [id,item] of g.bufferViews.entries()){
  const codec=item.extensions?.EXT_meshopt_compression;
  const bytes=encoded.get(id)??stored(source,id);
  if(codec){
   assert.equal(item.buffer,1);
   codec.byteOffset=append(bytes);
   logical=(logical+3)&~3;item.byteOffset=logical;logical+=item.byteLength;
  }else item.byteOffset=append(bytes);
 }
 g.buffers[0].byteLength=physical;g.buffers[1].byteLength=logical;
 await writeGlb(file,g,Buffer.concat(blocks));
 const checked=await readGlb(file);
 for(const [accessorId,indices] of expected){
  const decoded=checked.accessor(accessorId),view=checked.json.bufferViews[checked.json.accessors[accessorId].bufferView];
  if(view.extensions?.EXT_meshopt_compression?.mode!=='TRIANGLES'){assert.deepEqual(decoded,indices);continue;}
  // TRIANGLES can rotate the first corner while preserving order and winding.
  assert.equal(decoded.length,indices.length);
  for(let i=0;i<indices.length;i+=3)assert([0,1,2].some(shift=>
   decoded[i]===indices[i+shift]&&decoded[i+1]===indices[i+(shift+1)%3]&&decoded[i+2]===indices[i+(shift+2)%3]));
 }
 for(const key of ['nodes','meshes','materials','textures','images','scenes'])assert.deepEqual(checked.json[key],source.json[key]);
 for(const id of source.json.bufferViews.keys())if(!encoded.has(id))assert(stored(checked,id).equals(stored(source,id)));
 const options={maxIssues:1000,externalResourceFunction:uri=>fs.readFile(path.resolve(path.dirname(sourcePath),uri))};
 const [before,after]=await Promise.all([source,checked].map(item=>validator.validateBytes(item.bytes,options)));
 assert.equal(after.issues.numErrors,0,JSON.stringify(after.issues.messages.filter(message=>message.severity===0)));
 const warningKey=message=>JSON.stringify([message.code,message.pointer,message.message]);
 const knownWarnings=new Set(before.issues.messages.filter(message=>message.severity===1).map(warningKey));
 assert(after.issues.messages.filter(message=>message.severity===1).every(message=>knownWarnings.has(warningKey(message))));
 return {file,sha256:createHash('sha256').update(checked.bytes).digest('hex'),bytes:checked.bytes.length,sourceBytes:source.bytes.length,
  validatorWarnings:after.issues.numWarnings};
}

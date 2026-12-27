/** Lossless whole-view Meshopt packing, including Blender's shared accessor views. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const requested=process.argv.slice(2);
const files=requested.length?requested.map(n=>'public/assets/singapore/'+n+'.glb'):['marina','kampong','rainforest'].map(n=>'public/assets/singapore/'+n+'.glb');
if(!requested.length)for(const name of await fs.readdir('public/assets/singapore/models'))if(name.endsWith('.glb'))files.push('public/assets/singapore/models/'+name);
const report=[];
for(const file of files){
 const source=await readGlb(file),g=structuredClone(source.json),chunks=[];let length=0,fallback=0;
 if(source.json.extensionsRequired?.includes('EXT_meshopt_compression')){
  report.push({file,beforeBytes:source.bytes.length,afterBytes:source.bytes.length,allAccessorsExact:true,accepted:false,skipped:'already compressed'});
  continue;
 }
 const append=data=>{const pad=(4-length%4)%4;chunks.push(Buffer.alloc(pad));length+=pad;const at=length;chunks.push(Buffer.from(data));length+=data.length;return at;};
 for(const [index,view] of g.bufferViews.entries()){
  const original=source.json.bufferViews[index],ext=original.extensions?.EXT_meshopt_compression;let bytes;
  if(ext){bytes=new Uint8Array(ext.count*ext.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,ext.count,ext.byteStride,source.binary.subarray(ext.byteOffset??0,(ext.byteOffset??0)+ext.byteLength),ext.mode,ext.filter??'NONE');}
  else{assert.equal(original.buffer,0);bytes=source.binary.subarray(original.byteOffset??0,(original.byteOffset??0)+original.byteLength);}
  delete view.extensions;const accessors=g.accessors.filter(a=>a.bufferView===index),first=accessors[0];
  if(first&&!accessors.some(a=>a.sparse||a.type!==first.type||a.componentType!==first.componentType)){
   const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[first.type],componentBytes={5121:1,5123:2,5125:4,5126:4}[first.componentType];
   const stride=original.byteStride??components*componentBytes,mode=original.target===34963?'INDICES':'ATTRIBUTES';
   if(stride>0&&stride<=256&&bytes.length%stride===0&&(mode==='INDICES'?[2,4].includes(stride):stride%4===0)){
    const count=bytes.length/stride,packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode),decoded=new Uint8Array(bytes.length);MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,packed,mode);assert.deepEqual(Buffer.from(decoded),Buffer.from(bytes));
    if(packed.length<bytes.length){fallback=(fallback+3)&~3;view.buffer=1;view.byteOffset=fallback;fallback+=bytes.length;view.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode}};continue;}
   }
  }
  view.buffer=0;view.byteOffset=append(bytes);
 }
 g.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
 for(const key of ['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_meshopt_compression'])];
 const candidate=file+'.candidate';await writeGlb(candidate,g,Buffer.concat(chunks));const next=await readGlb(candidate);
 for(let i=0;i<g.accessors.length;i++)assert.deepEqual(next.accessor(i),source.accessor(i));
 const accepted=next.bytes.length<source.bytes.length;if(accepted)await fs.rename(candidate,file);else await fs.unlink(candidate);
 report.push({file,beforeBytes:source.bytes.length,afterBytes:accepted?next.bytes.length:source.bytes.length,allAccessorsExact:true,accepted});console.log(report.at(-1));
}
const manifestFile='public/assets/singapore/models/manifest.json',manifest=JSON.parse(await fs.readFile(manifestFile,'utf8'));
for(const item of Object.values(manifest)){const bytes=await fs.readFile('public'+item.url);item.bytes=bytes.length;item.sha256=crypto.createHash('sha256').update(bytes).digest('hex');}
await fs.writeFile(manifestFile,JSON.stringify(manifest,null,2));await fs.writeFile('reports/SINGAPORE_GEOMETRY_COMPRESSION.json',JSON.stringify(report,null,2));

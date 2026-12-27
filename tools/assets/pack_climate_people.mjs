/** Lossless delivery of the original Blender background wardrobes only. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import crypto from'node:crypto';
import{MeshoptEncoder,MeshoptDecoder}from'meshoptimizer';import validator from'gltf-validator';import{readGlb,writeGlb}from'../architecture/glb_geometry.mjs';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const manifest=JSON.parse(await fs.readFile('public/assets/characters/climate-crowd-v1/manifest.json','utf8')),rows=[];
for(const model of manifest.models){
 const file='public'+model.url,source=await readGlb(file);
 if(source.json.extensionsRequired?.includes('EXT_meshopt_compression')){rows.push({...model,bytes:source.bytes.length,sha256:crypto.createHash('sha256').update(source.bytes).digest('hex'),meshopt:true});continue;}
 const archive=path.join('assets-src/deployment/climate-crowd-v1',model.climate,model.id+'.glb');await fs.mkdir(path.dirname(archive),{recursive:true});await fs.writeFile(archive,source.bytes);
 const g=structuredClone(source.json),chunks=[];let length=0,fallback=0;
 const append=bytes=>{const pad=(-length)&3;chunks.push(Buffer.alloc(pad));length+=pad;const start=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return start;};
 for(const [i,v]of g.bufferViews.entries()){
  const bytes=source.binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength),as=g.accessors.filter(a=>a.bufferView===i),first=as[0];
  if(first&&!as.some(a=>a.sparse||a.type!==first.type||a.componentType!==first.componentType)){
   const stride=v.byteStride??({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[first.type]*{5121:1,5123:2,5125:4,5126:4}[first.componentType]),mode=v.target===34963?'INDICES':'ATTRIBUTES';
   if(stride>0&&stride<=256&&bytes.length%stride===0&&(mode==='INDICES'?[2,4].includes(stride):stride%4===0)){
    const count=bytes.length/stride,packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode),decoded=new Uint8Array(bytes.length);MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,packed,mode);assert.deepEqual(Buffer.from(decoded),Buffer.from(bytes));
    if(packed.length<bytes.length){fallback=(fallback+3)&~3;v.buffer=1;v.byteOffset=fallback;fallback+=bytes.length;v.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode}};continue;}
   }
  }v.buffer=0;v.byteOffset=append(bytes);
 }
 g.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];for(const key of['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_meshopt_compression'])];
 await writeGlb(file,g,Buffer.concat(chunks));const output=await readGlb(file);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(output.accessor(i),source.accessor(i));
 const validation=await validator.validateBytes(new Uint8Array(output.bytes),{uri:path.basename(file)});assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages));
 rows.push({...model,beforeBytes:source.bytes.length,bytes:output.bytes.length,sha256:crypto.createHash('sha256').update(output.bytes).digest('hex'),meshopt:true,accessorsExact:true,errors:0});
}
await fs.writeFile('reports/CLIMATE_CROWD_V1.json',JSON.stringify({models:rows,newMeshyRequests:0,allOriginalAccessorsPreserved:true},null,2)+'\n');
manifest.models=rows;await fs.writeFile('public/assets/characters/climate-crowd-v1/manifest.json',JSON.stringify(manifest,null,2)+'\n');
for(const climate of new Set(rows.map(r=>r.climate))){const folder=climate==='egypt'?'public/assets/egypt/visitors':`public/assets/characters/climate-crowd-v1/${climate}`;const part=JSON.parse(await fs.readFile(folder+'/manifest.json','utf8'));part.models=rows.filter(r=>r.climate===climate);await fs.writeFile(folder+'/manifest.json',JSON.stringify(part,null,2)+'\n');}
console.log({models:rows.length,errors:0,bytes:rows.reduce((n,r)=>n+r.bytes,0),triangles:[Math.min(...rows.map(r=>r.triangles)),Math.max(...rows.map(r=>r.triangles))]});

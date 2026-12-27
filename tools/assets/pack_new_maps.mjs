/** Lossless meshopt packaging with decoded-accessor equality and separate source archives. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const results=[];
const revision=process.argv.includes('--osm-buildings')?'osm-buildings-v5':process.argv.includes('--spatial')?'spatial-v4':process.argv.includes('--polish')?'scenery-v3':'scenery-v2';
const selectedZones=process.argv.find(a=>a.startsWith('--zones='))?.slice(8).split(',');
assert(!selectedZones||revision==='osm-buildings-v5','Partial packing is supported for OSM buildings only');
async function pack(file,outDir,id){
 const source=await readGlb(file),g=structuredClone(source.json),chunks=[];let length=0,fallback=0;
 const append=bytes=>{const pad=(-length)&3;chunks.push(Buffer.alloc(pad));length+=pad;const offset=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return offset;};
 for(const [i,view] of g.bufferViews.entries()){
  const ext=view.extensions?.EXT_meshopt_compression;let bytes;
  if(ext){bytes=new Uint8Array(ext.count*ext.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,ext.count,ext.byteStride,source.binary.subarray(ext.byteOffset??0,(ext.byteOffset??0)+ext.byteLength),ext.mode,ext.filter??'NONE');}
  else bytes=source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  const accessors=g.accessors.filter(a=>a.bufferView===i),first=accessors[0];
  if(first&&!accessors.some(a=>a.sparse||a.type!==first.type||a.componentType!==first.componentType)){
   const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[first.type],size={5121:1,5123:2,5125:4,5126:4}[first.componentType],stride=view.byteStride??components*size,mode=view.target===34963?'INDICES':'ATTRIBUTES';
   if(stride>0&&stride<=256&&bytes.length%stride===0&&(mode==='INDICES'?[2,4].includes(stride):stride%4===0)){
    const count=bytes.length/stride,encoded=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode),decoded=new Uint8Array(bytes.length);MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,encoded,mode);assert.deepEqual(Buffer.from(decoded),Buffer.from(bytes));
    if(encoded.length<bytes.length){fallback=(fallback+3)&~3;view.buffer=1;view.byteOffset=fallback;fallback+=bytes.length;view.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(encoded),byteLength:encoded.length,byteStride:stride,count,mode}};continue;}
   }
  }
  view.buffer=0;view.byteOffset=append(bytes);delete view.extensions;
 }
 g.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
 for(const key of ['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_meshopt_compression'])];
 await fs.mkdir(outDir,{recursive:true});const temporary=path.join(outDir,id+'.packing.glb');await writeGlb(temporary,g,Buffer.concat(chunks));
 const result=await readGlb(temporary);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(result.accessor(i),source.accessor(i));
 const validation=await validator.validateBytes(new Uint8Array(result.bytes),{uri:id+'.glb',maxIssues:1000});assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues));
 const sha256=digest(result.bytes),destination=path.join(outDir,id+'-'+sha256.slice(0,12)+'.glb');await fs.rename(temporary,destination);
 const archive=revision==='osm-buildings-v5'?file:path.join('assets-src/runtime-new-maps',id+'-'+digest(source.bytes).slice(0,12)+'.glb');
 if(archive!==file){await fs.mkdir(path.dirname(archive),{recursive:true});await fs.copyFile(file,archive);}
 const row={id,url:'/'+destination.slice('public/'.length),bytes:result.bytes.length,sha256,source:archive,sourceSha256:digest(source.bytes),beforeBytes:source.bytes.length,accessorsExact:true,errors:0,warnings:validation.issues.messages.filter(m=>m.severity===1)};results.push(row);return row;
}
for(const [country,zones] of [['rwanda',['kigali','musanze','kinigi']],['russia',['tiksi_town','tiksi_station','tiksi_tundra']]]){
 if(selectedZones&&!zones.some(z=>selectedZones.includes(z)))continue;
 const root='public/assets/'+country,models=revision==='osm-buildings-v5'?JSON.parse(await fs.readFile(root+'/models/manifest.json','utf8')).models:{};
 for(const zone of zones){if(selectedZones&&!selectedZones.includes(zone))continue;const metaFile=root+'/'+zone+'.json',meta=JSON.parse(await fs.readFile(metaFile,'utf8'));const row=await pack(root+'/'+zone+'-'+revision+'.glb',root+'/models',zone);models[zone]=row;meta.glb=row.url;meta.revision=revision;if(revision==='spatial-v4')meta.routeLift=.16;delete meta.sharedTextures;delete meta.ktx2;meta.contentSha256=row.sha256;await fs.writeFile(metaFile,JSON.stringify(meta,null,2)+'\n');}
 const garments={};if(revision!=='osm-buildings-v5')for(const kind of country==='rwanda'?['coat']:['coat','gloves']){const id=country+'-woman-'+kind;const row=await pack(root+'/clothing/woman-'+kind+'.glb',root+'/models',id);models[id]=row;garments[kind]=row;}
 await fs.writeFile(root+'/models/manifest.json',JSON.stringify({version:1,country,models},null,2)+'\n');
 if(revision!=='osm-buildings-v5')await fs.writeFile(root+'/clothing/manifest.json',JSON.stringify(garments,null,2)+'\n');
}
await fs.writeFile(revision==='osm-buildings-v5'?'reports/NEW_MAP_OSM_PACKAGING_2026_12_03.json':revision==='spatial-v4'?'reports/NEW_MAP_SPATIAL_PACKAGING_2026_12_02.json':revision==='scenery-v3'?'reports/NEW_MAP_PACKAGING_2026_12_02.json':'reports/NEW_MAP_PACKAGING_2026_11_17.json',JSON.stringify({lossless:true,results},null,2)+'\n');
console.log(JSON.stringify(results.map(({id,beforeBytes,bytes,errors})=>({id,beforeBytes,bytes,errors}))));

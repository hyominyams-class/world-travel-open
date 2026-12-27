/** Losslessly package only the new outfit, keeping its uncompressed export. */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
const file='public/assets/egypt/clothing/woman-outfit-v2.glb';
const source=await readGlb(file);
if(source.json.extensionsRequired?.includes('EXT_meshopt_compression')){console.log('Outfit already packaged');process.exit(0);}
await fs.mkdir('assets-src/deployment/egypt-v2/clothing',{recursive:true});
await fs.writeFile('assets-src/deployment/egypt-v2/clothing/woman-outfit-v2.glb',source.bytes);
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const g=structuredClone(source.json),chunks=[];let length=0,fallback=0;
const append=bytes=>{const pad=(-length)&3;chunks.push(Buffer.alloc(pad));length+=pad;const offset=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return offset;};
for(const [i,v] of g.bufferViews.entries()){
 const bytes=source.binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
 const accessors=g.accessors.filter(a=>a.bufferView===i),first=accessors[0];
 if(first&&!accessors.some(a=>a.sparse||a.type!==first.type||a.componentType!==first.componentType)){
  const stride=v.byteStride??({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[first.type]*{5121:1,5123:2,5125:4,5126:4}[first.componentType]);
  const mode=v.target===34963?'INDICES':'ATTRIBUTES';
  if(stride>0&&stride<=256&&bytes.length%stride===0&&(mode==='INDICES'?[2,4].includes(stride):stride%4===0)){
   const count=bytes.length/stride,packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode),decoded=new Uint8Array(bytes.length);
   MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,packed,mode);assert.deepEqual(Buffer.from(decoded),Buffer.from(bytes));
   if(packed.length<bytes.length){fallback=(fallback+3)&~3;v.buffer=1;v.byteOffset=fallback;fallback+=bytes.length;v.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode}};continue;}
  }
 }
 v.buffer=0;v.byteOffset=append(bytes);
}
g.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
for(const key of ['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_meshopt_compression'])];
await writeGlb(file,g,Buffer.concat(chunks));
const packed=await readGlb(file);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(packed.accessor(i),source.accessor(i));
const validation=await validator.validateBytes(new Uint8Array(packed.bytes),{uri:'woman-outfit-v2.glb'});assert.equal(validation.issues.numErrors,0);
const report={file,beforeBytes:source.bytes.length,afterBytes:packed.bytes.length,accessorsExact:true,issues:validation.issues};
await fs.writeFile('reports/EGYPT_WOMAN_OUTFIT_GLTF.json',JSON.stringify(report,null,2)+'\n');
const modelReport=JSON.parse(await fs.readFile('reports/EGYPT_WOMAN_OUTFIT_V2.json','utf8'));
modelReport.exportBytes=source.bytes.length;modelReport.bytes=packed.bytes.length;
modelReport.sha256=crypto.createHash('sha256').update(packed.bytes).digest('hex');
modelReport.meshopt=true;
await fs.writeFile('reports/EGYPT_WOMAN_OUTFIT_V2.json',JSON.stringify(modelReport,null,2)+'\n');
console.log({file,beforeBytes:report.beforeBytes,afterBytes:report.afterBytes,accessorsExact:true,errors:validation.issues.numErrors,warnings:validation.issues.numWarnings});

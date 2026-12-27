import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
await fs.mkdir('public/assets/singapore/models/textures',{recursive:true});
const report=[];
for(const slug of ['curry-puff','curry-puff-bitten']){
 const file='public/assets/singapore/models/'+slug+'.glb',source=await readGlb(file),g=structuredClone(source.json);let binary=source.binary;
 for(const image of g.images??[]){
  if(image.bufferView===undefined)continue;const index=image.bufferView,view=g.bufferViews[index];assert.equal(view.buffer,0);
  const from=view.byteOffset??0,to=(from+view.byteLength+3)&~3,bytes=binary.subarray(from,from+view.byteLength),hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,20),name='pastry-'+hash+'.webp';
  await fs.writeFile('public/assets/singapore/models/textures/'+name,bytes);image.uri='textures/'+name;delete image.bufferView;
  const delta=4-(to-from);binary=Buffer.concat([binary.subarray(0,from),Buffer.alloc(4),binary.subarray(to)]);view.byteLength=4;
  for(const other of g.bufferViews){if(other!==view&&other.buffer===0&&(other.byteOffset??0)>=to)other.byteOffset+=delta;const ext=other.extensions?.EXT_meshopt_compression;if(ext?.buffer===0&&(ext.byteOffset??0)>=to)ext.byteOffset+=delta;}
 }
 g.buffers[0].byteLength=binary.length;await writeGlb(file,g,binary);const final=await readGlb(file);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(final.accessor(i),source.accessor(i));report.push({file,beforeBytes:source.bytes.length,afterBytes:final.bytes.length,geometryExact:true});
}
const manifestFile='public/assets/singapore/models/manifest.json',manifest=JSON.parse(await fs.readFile(manifestFile,'utf8'));
for(const slug of ['curry-puff','curry-puff-bitten']){const bytes=await fs.readFile('public'+manifest[slug].url);manifest[slug].bytes=bytes.length;manifest[slug].sha256=crypto.createHash('sha256').update(bytes).digest('hex');}
await fs.writeFile(manifestFile,JSON.stringify(manifest,null,2));await fs.writeFile('reports/SINGAPORE_SHARED_TEXTURES.json',JSON.stringify(report,null,2));console.log(report);

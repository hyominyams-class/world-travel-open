/** Candidate only: replace each avatar's PNG atlas with pixel-identical WebP.
 * Skinning, animation clips, hierarchy, UVs and all non-image buffer bytes stay exact.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const output=path.resolve(process.argv[2]??'output/perf-candidates/avatar-textures');
const inputs=[['woman','public/assets/characters/player-cardigan-hair-v2.glb'],
  ['man','public/assets/characters/player-man-combined.glb']];
const report=[];
for(const [avatar,source] of inputs){
  const before=await readGlb(source),g=structuredClone(before.json),webp=await fs.readFile(path.join(output,`${avatar}-lossless.webp`));
  assert.equal(g.images?.length,1);
  const image=g.images[0],view=g.bufferViews[image.bufferView];
  assert.equal(image.mimeType,'image/png');assert.equal(view.buffer,0);
  const from=view.byteOffset??0,oldEnd=from+view.byteLength,oldAligned=(oldEnd+3)&~3;
  const newAligned=(webp.length+3)&~3,delta=newAligned-(oldAligned-from);
  assert.equal(from%4,0);
  for(const [index,other] of g.bufferViews.entries())if(index!==image.bufferView){
    for(const range of [other.buffer===0?other:null,
      other.extensions?.EXT_meshopt_compression?.buffer===0?other.extensions.EXT_meshopt_compression:null]){
      if(!range)continue;const start=range.byteOffset??0,end=start+range.byteLength;
      assert(end<=from||start>=oldAligned,`Overlapping atlas buffer: ${avatar}/${index}`);
    }
  }
  const afterBinary=Buffer.concat([before.binary.subarray(0,from),webp,Buffer.alloc(newAligned-webp.length),
    before.binary.subarray(oldAligned)]);
  view.byteLength=webp.length;image.mimeType='image/webp';
  for(const texture of g.textures??[])if(texture.source===0){
    delete texture.source;
    texture.extensions={...texture.extensions,EXT_texture_webp:{source:0}};
  }
  g.extensionsUsed=[...new Set([...(g.extensionsUsed??[]),'EXT_texture_webp'])];
  g.extensionsRequired=[...new Set([...(g.extensionsRequired??[]),'EXT_texture_webp'])];
  for(const other of g.bufferViews){
    if(other!==view&&other.buffer===0&&(other.byteOffset??0)>=oldAligned)other.byteOffset+=delta;
    const compressed=other.extensions?.EXT_meshopt_compression;
    if(compressed?.buffer===0&&(compressed.byteOffset??0)>=oldAligned)compressed.byteOffset+=delta;
  }
  g.buffers[0].byteLength+=delta;
  assert.equal(afterBinary.length,g.buffers[0].byteLength);
  for(const [index,oldView] of before.json.bufferViews.entries())if(index!==image.bufferView){
    const next=g.bufferViews[index];
    for(const [oldRange,newRange] of [
      [oldView.buffer===0?oldView:null,next.buffer===0?next:null],
      [oldView.extensions?.EXT_meshopt_compression?.buffer===0?oldView.extensions.EXT_meshopt_compression:null,
        next.extensions?.EXT_meshopt_compression?.buffer===0?next.extensions.EXT_meshopt_compression:null],
    ]){
      if(!oldRange)continue;assert(newRange);
      assert.deepEqual(afterBinary.subarray(newRange.byteOffset??0,(newRange.byteOffset??0)+newRange.byteLength),
        before.binary.subarray(oldRange.byteOffset??0,(oldRange.byteOffset??0)+oldRange.byteLength),
        `Non-image buffer changed: ${avatar}/${index}`);
    }
  }
  const destination=path.join(output,`${avatar}-candidate.glb`);
  await writeGlb(destination,g,afterBinary);
  const bytes=await fs.readFile(destination);
  const result=await validator.validateBytes(new Uint8Array(bytes),{uri:path.basename(destination),maxIssues:100});
  assert.equal(result.issues.numErrors,0,JSON.stringify(result.issues.messages));
  const row={avatar,source,candidate:destination,beforeBytes:before.bytes.length,afterBytes:bytes.length,
    savedBytes:before.bytes.length-bytes.length,triangles:g.meshes.reduce((sum,mesh)=>sum+mesh.primitives.reduce((n,p)=>n+g.accessors[p.indices].count/3,0),0),
    clips:g.animations.map(animation=>animation.name),errors:result.issues.numErrors,warnings:result.issues.numWarnings,
    otherBufferViewsByteExact:true,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
  report.push(row);console.log(JSON.stringify(row));
}
await fs.writeFile(path.join(output,'glb-report.json'),JSON.stringify(report,null,2)+'\n');

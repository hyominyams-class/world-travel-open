/** Candidate only: remove identical embedded office normal maps from Seoul Plaza GLBs.
 * All geometry bytes, material definitions, and entity/LOD nodes stay unchanged.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const root=process.cwd();
const output=path.resolve(process.argv[2]??'output/perf-candidates/cityhall-shared-normal');
await fs.mkdir(output,{recursive:true});
const meta=JSON.parse(await fs.readFile('public/assets/life/cityhall.json','utf8'));
const urls=[meta.glb,...meta.architectureAssets.map(asset=>asset.url)];
const targetName='Concrete048_1K-JPG_NormalGL';
let sharedName,sharedBytes,sharedSha;
const report=[];

for(const url of urls){
  const source=path.join(root,'public',url),before=await readGlb(source),g=structuredClone(before.json);
  const imageIndex=g.images?.findIndex(image=>image.name===targetName)??-1;
  if(imageIndex<0)continue;
  const image=g.images[imageIndex],index=image.bufferView,removed=g.bufferViews[index];
  assert.equal(image.mimeType,'image/jpeg');assert.equal(removed.buffer,0);
  const from=removed.byteOffset??0,end=from+removed.byteLength,alignedEnd=(end+3)&~3;
  assert.equal(from%4,0);assert(alignedEnd<=before.binary.length);
  const bytes=before.binary.subarray(from,end),sha=crypto.createHash('sha256').update(bytes).digest('hex');
  if(sharedSha)assert.equal(sha,sharedSha,`Normal texture differs: ${url}`);
  else {sharedSha=sha;sharedName=`Concrete048-shared-normal-${sha.slice(0,12)}.jpg`;sharedBytes=Buffer.from(bytes);}
  for(const [otherIndex,view] of g.bufferViews.entries())if(otherIndex!==index){
    for(const range of [view.buffer===0?view:null,view.extensions?.EXT_meshopt_compression?.buffer===0?view.extensions.EXT_meshopt_compression:null]){
      if(!range)continue;
      const start=range.byteOffset??0,stop=start+range.byteLength;
      assert(stop<=from||start>=alignedEnd,`Overlapping view ${otherIndex} in ${url}`);
    }
  }
  const afterBinary=Buffer.concat([before.binary.subarray(0,from),before.binary.subarray(alignedEnd)]);
  assert.equal(afterBinary.length,before.binary.length-(alignedEnd-from));
  image.uri=sharedName;delete image.bufferView;delete image.mimeType;
  g.bufferViews.splice(index,1);
  const reindex=value=>{
    if(!value||typeof value!=='object')return;
    for(const [key,item] of Object.entries(value)){
      if(key==='bufferView'&&typeof item==='number'){
        assert.notEqual(item,index,`Remaining reference to removed view in ${url}`);
        if(item>index)value[key]=item-1;
      }else reindex(item);
    }
  };
  reindex(g);
  for(const view of g.bufferViews){
    if(view.buffer===0&&(view.byteOffset??0)>=alignedEnd)view.byteOffset-=alignedEnd-from;
    const compressed=view.extensions?.EXT_meshopt_compression;
    if(compressed?.buffer===0&&(compressed.byteOffset??0)>=alignedEnd)compressed.byteOffset-=alignedEnd-from;
  }
  g.buffers[0].byteLength-=alignedEnd-from;
  for(const [oldIndex,oldView] of before.json.bufferViews.entries()){
    if(oldIndex===index)continue;
    const newView=g.bufferViews[oldIndex>index?oldIndex-1:oldIndex];
    for(const [oldRange,newRange] of [
      [oldView.buffer===0?oldView:null,newView.buffer===0?newView:null],
      [oldView.extensions?.EXT_meshopt_compression?.buffer===0?oldView.extensions.EXT_meshopt_compression:null,
        newView.extensions?.EXT_meshopt_compression?.buffer===0?newView.extensions.EXT_meshopt_compression:null],
    ]){
      if(!oldRange)continue;
      assert(newRange);
      assert.equal(newRange.byteLength,oldRange.byteLength);
      assert.deepEqual(afterBinary.subarray(newRange.byteOffset??0,(newRange.byteOffset??0)+newRange.byteLength),
        before.binary.subarray(oldRange.byteOffset??0,(oldRange.byteOffset??0)+oldRange.byteLength),
        `Changed geometry/material buffer ${oldIndex} in ${url}`);
    }
  }
  const destination=path.join(output,path.basename(url));
  await writeGlb(destination,g,afterBinary);
  const resultBytes=await fs.readFile(destination);
  const result=await validator.validateBytes(new Uint8Array(resultBytes),{
    uri:path.basename(url),maxIssues:100,
    externalResourceFunction:async uri=>{
      assert.equal(uri,sharedName);return new Uint8Array(sharedBytes);
    },
  });
  assert.equal(result.issues.numErrors,0,`${url}: ${JSON.stringify(result.issues.messages)}`);
  const row={url,candidate:destination,beforeBytes:before.bytes.length,afterBytes:resultBytes.length,
    savedBytes:before.bytes.length-resultBytes.length,triangles:g.meshes.reduce((sum,mesh)=>sum+mesh.primitives.reduce((n,p)=>n+g.accessors[p.indices].count/3,0),0),
    errors:result.issues.numErrors,warnings:result.issues.numWarnings,otherBufferViewsByteExact:true,
    sha256:crypto.createHash('sha256').update(resultBytes).digest('hex')};
  report.push(row);console.log(JSON.stringify(row));
}
assert.equal(report.length,15,'Expected city context plus fourteen office GLBs');
await fs.writeFile(path.join(output,sharedName),sharedBytes);
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify({sharedTexture:sharedName,sharedSha256:sharedSha,
  sharedBytes:sharedBytes.length,totalSavedBytes:report.reduce((sum,row)=>sum+row.savedBytes,0)-sharedBytes.length,assets:report},null,2)+'\n');

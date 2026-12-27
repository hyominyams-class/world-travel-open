/** Candidate only: externalize byte-identical images shared across one GLB family.
 * Usage: node tools/assets/externalize_shared_images.mjs scenery|staff|namsan output/dir
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const family=process.argv[2];
assert(['scenery','staff','namsan'].includes(family));
const sourceDir=family==='namsan'?'public/assets/life/namsan-autumn-v1':family==='scenery'?'public/assets/scenery-kit-v1':'public/assets/travel/characters';
const output=path.resolve(process.argv[3]??`output/perf-candidates/${family}-shared-images`);
await fs.mkdir(output,{recursive:true});
const files=(await fs.readdir(sourceDir)).filter(name=>name.endsWith('.glb')).sort();
const sources=[];const groups=new Map();
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
for(const name of files){
  const source=path.join(sourceDir,name),glb=await readGlb(source),images=[];
  for(const [index,image] of (glb.json.images??[]).entries()){
    if(image.bufferView===undefined)continue;
    const view=glb.json.bufferViews[image.bufferView];if(view.buffer!==0)continue;
    const bytes=glb.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
    const sha=hash(bytes),entry={source,name,index,sha,bytes:Buffer.from(bytes),mimeType:image.mimeType};
    images.push(entry);const rows=groups.get(sha)??[];rows.push(entry);groups.set(sha,rows);
  }
  sources.push({source,name,glb,images});
}
const ext={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
const shared=new Map();
for(const [sha,entries] of groups){
  if(new Set(entries.map(entry=>entry.source)).size<2||entries[0].bytes.length<128*1024)continue;
  const suffix=ext[entries[0].mimeType];assert(suffix,entries[0].mimeType);
  const name=`shared-${sha.slice(0,12)}${suffix}`;
  shared.set(sha,{name,bytes:entries[0].bytes,count:entries.length});
  await fs.writeFile(path.join(output,name),entries[0].bytes);
}
const reindex=(value,removed)=>{
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
    if(key==='bufferView'&&typeof item==='number'){
      assert.notEqual(item,removed,'Remaining reference to removed view');
      if(item>removed)value[key]=item-1;
    }else reindex(item,removed);
  }
};
const report=[];
for(const {source,name,glb,images} of sources){
  const targets=images.filter(image=>shared.has(image.sha)).sort((a,b)=>{
    const av=glb.json.bufferViews[glb.json.images[a.index].bufferView];
    const bv=glb.json.bufferViews[glb.json.images[b.index].bufferView];
    return (bv.byteOffset??0)-(av.byteOffset??0);
  });
  if(!targets.length)continue;
  const g=structuredClone(glb.json);let binary=Buffer.from(glb.binary);
  for(const target of targets){
    const image=g.images[target.index],index=image.bufferView,view=g.bufferViews[index];
    assert.equal(g.images.filter(other=>other.bufferView===index).length,1);
    const from=view.byteOffset??0,end=from+view.byteLength,alignedEnd=(end+3)&~3;
    assert.equal(hash(binary.subarray(from,end)),target.sha);
    for(const [otherIndex,other] of g.bufferViews.entries())if(otherIndex!==index){
      for(const range of [other.buffer===0?other:null,
        other.extensions?.EXT_meshopt_compression?.buffer===0?other.extensions.EXT_meshopt_compression:null]){
        if(!range)continue;const start=range.byteOffset??0,stop=start+range.byteLength;
        assert(stop<=from||start>=alignedEnd,`${name}: overlapping view ${otherIndex}`);
      }
    }
    const next=Buffer.concat([binary.subarray(0,from),binary.subarray(alignedEnd)]);
    image.uri=shared.get(target.sha).name;delete image.bufferView;delete image.mimeType;
    const oldViews=structuredClone(g.bufferViews);
    g.bufferViews.splice(index,1);reindex(g,index);
    for(const other of g.bufferViews){
      if(other.buffer===0&&(other.byteOffset??0)>=alignedEnd)other.byteOffset-=alignedEnd-from;
      const compressed=other.extensions?.EXT_meshopt_compression;
      if(compressed?.buffer===0&&(compressed.byteOffset??0)>=alignedEnd)compressed.byteOffset-=alignedEnd-from;
    }
    g.buffers[0].byteLength-=alignedEnd-from;
    assert.equal(next.length,g.buffers[0].byteLength);
    for(const [oldIndex,oldView] of oldViews.entries())if(oldIndex!==index){
      const newView=g.bufferViews[oldIndex>index?oldIndex-1:oldIndex];
      for(const [oldRange,newRange] of [
        [oldView.buffer===0?oldView:null,newView.buffer===0?newView:null],
        [oldView.extensions?.EXT_meshopt_compression?.buffer===0?oldView.extensions.EXT_meshopt_compression:null,
          newView.extensions?.EXT_meshopt_compression?.buffer===0?newView.extensions.EXT_meshopt_compression:null],
      ]){
        if(!oldRange)continue;assert(newRange);
        assert.deepEqual(next.subarray(newRange.byteOffset??0,(newRange.byteOffset??0)+newRange.byteLength),
          binary.subarray(oldRange.byteOffset??0,(oldRange.byteOffset??0)+oldRange.byteLength),
          `${name}: changed non-image view ${oldIndex}`);
      }
    }
    binary=next;
  }
  const candidate=path.join(output,name);await writeGlb(candidate,g,binary);
  const candidateBytes=await fs.readFile(candidate);
  const result=await validator.validateBytes(new Uint8Array(candidateBytes),{uri:name,maxIssues:100,
    externalResourceFunction:async uri=>{
      const match=[...shared.values()].find(item=>item.name===uri);assert(match,uri);return new Uint8Array(match.bytes);
    }});
  const original=await validator.validateBytes(new Uint8Array(glb.bytes),{uri:name,maxIssues:100});
  assert.equal(result.issues.numErrors,0,`${name}: ${JSON.stringify(result.issues.messages)}`);
  assert(result.issues.numWarnings<=original.issues.numWarnings,`${name}: new validator warnings`);
  const row={source,candidate,beforeBytes:glb.bytes.length,afterBytes:candidateBytes.length,
    savedBytes:glb.bytes.length-candidateBytes.length,imagesExternalized:targets.length,
    errors:result.issues.numErrors,warnings:result.issues.numWarnings,otherBufferViewsByteExact:true,
    sha256:hash(candidateBytes)};
  report.push(row);console.log(JSON.stringify(row));
}
const sharedImages=[...shared.values()].map(item=>({name:item.name,bytes:item.bytes.length,count:item.count}));
const result={family,sourceDir,sharedImages,assets:report,
  netSavedBytes:report.reduce((sum,row)=>sum+row.savedBytes,0)-sharedImages.reduce((sum,row)=>sum+row.bytes,0)};
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({family,assets:report.length,sharedImages:sharedImages.length,netSavedBytes:result.netSavedBytes}));

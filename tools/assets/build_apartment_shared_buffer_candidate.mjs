import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {sharedGlbGzip} from '../architecture/shared_glb_gzip.mjs';

const metadata=JSON.parse(await readFile('public/assets/life/apartment.json'));
const spec=metadata.restExteriorLod;
assert.equal(metadata.glb,spec.sourceUrl);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const assetFolder=path.posix.dirname(spec.sourceUrl);
assert.equal(assetFolder,path.posix.dirname(spec.url));
const root='output/map-optimization/apartment-shared-buffer';
await mkdir(root,{recursive:true});
const models=[];
for(const [kind,url,digest] of [['original',spec.sourceUrl,spec.sourceSha256],['rest',spec.url,spec.sha256]]){
 const model=await readGlb('public'+url);
 assert.equal(hash(model.bytes),digest,url);
 assert.equal(model.json.buffers.length,2,url);
 assert(model.json.buffers[1].extensions?.EXT_meshopt_compression?.fallback,url);
 assert(model.json.buffers.every(buffer=>buffer.uri===undefined),url);
 const ranges=model.json.bufferViews.map(view=>{
  const stored=view.extensions?.EXT_meshopt_compression??view;
  assert.equal(stored.buffer,0,url);
  const from=stored.byteOffset??0,bytes=model.binary.subarray(from,from+stored.byteLength);
  assert.equal(bytes.length,stored.byteLength,url);
  return {id:hash(bytes),bytes,from};
 });
 models.push({kind,url,digest,model,ranges});
}

function bufferWriter(){
 const blocks=[],locations=new Map();
 let size=0;
 return {locations,add({id,bytes}){
  if(locations.has(id))return locations.get(id);
  const pad=(-size)&3;blocks.push(Buffer.alloc(pad),bytes);size+=pad;
  const start=size;locations.set(id,start);size+=bytes.length;return start;
 },finish:()=>Buffer.concat(blocks,size)};
}
const [original,rest]=models,sharedWriter=bufferWriter(),originalIds=new Set(original.ranges.map(range=>range.id));
for(const range of rest.ranges)if(originalIds.has(range.id))sharedWriter.add(range);
const shared=sharedWriter.finish(),sharedSha256=hash(shared);
assert(shared.length>0);
const sharedUri=`apartment-common-${sharedSha256}.bin`,sharedFile=path.join(root,sharedUri);
await writeFile(sharedFile,shared);
const packed=bytes=>{const compressed=gzipSync(bytes,{level:6}).length;return compressed+64<bytes.length?compressed:bytes.length;};

const variants=[];
for(const {kind,url,digest,model,ranges} of models){
 const g=structuredClone(model.json),writer=bufferWriter();
 const sharedBuffer=g.buffers.push({byteLength:shared.length,uri:sharedUri})-1;
 let sharedReferences=0;
 for(const [i,range] of ranges.entries()){
  const view=g.bufferViews[i],stored=view.extensions?.EXT_meshopt_compression??view;
  if(sharedWriter.locations.has(range.id)){
   stored.buffer=sharedBuffer;stored.byteOffset=sharedWriter.locations.get(range.id);sharedReferences++;
  }else stored.byteOffset=writer.add(range);
 }
 const binary=writer.finish();g.buffers[0].byteLength=binary.length;
 const file=path.join(root,`apartment-${kind}-split.glb`);
 await writeGlb(file,g,binary);
 const output=await readGlb(file);
 const restored=structuredClone(output.json);
 restored.buffers.pop();restored.buffers[0].byteLength=model.json.buffers[0].byteLength;
 for(const [i,view] of output.json.bufferViews.entries()){
  const placed=view.extensions?.EXT_meshopt_compression??view;
  const before=model.json.bufferViews[i],source=before.extensions?.EXT_meshopt_compression??before;
  const record=restored.bufferViews[i].extensions?.EXT_meshopt_compression??restored.bufferViews[i];
  const bytes=placed.buffer===sharedBuffer?shared:output.binary;
  assert(bytes.subarray(placed.byteOffset??0,(placed.byteOffset??0)+placed.byteLength).equals(ranges[i].bytes),`${kind} buffer view ${i}`);
  record.buffer=source.buffer;
  if(source.byteOffset===undefined)delete record.byteOffset;else record.byteOffset=source.byteOffset;
 }
 assert.deepEqual(restored,model.json,`${kind} glTF state`);
 const options={maxIssues:1000,externalResourceFunction:async uri=>{assert.equal(uri,sharedUri);return shared;}};
 const [before,after]=await Promise.all([model,output].map(asset=>validator.validateBytes(asset.bytes,options)));
 assert.equal(after.issues.numErrors,0,JSON.stringify(after.issues.messages.filter(message=>message.severity===0)));
 const warnings=result=>result.issues.messages.filter(message=>message.severity===1).map(message=>message.code).sort();
 assert.deepEqual(warnings(after),warnings(before));
 variants.push({kind,sourceUrl:url,sourceSha256:digest,sourceBytes:model.bytes.length,sourceStoredBytes:packed(model.bytes),
  file,sha256:hash(output.bytes),bytes:output.bytes.length,storedBytes:packed(output.bytes),sharedReferences,validatorWarnings:after.issues.numWarnings});
}
const sharedStoredBytes=packed(shared);

// Measure an alternative that keeps the original browser URLs and full GLB bytes.
// Concatenated gzip members may share whole adjacent ranges in object storage.
const {sharedRuns,responses,uniqueStoredBytes}=sharedGlbGzip(original.model,rest.model);
assert.equal(responses.length,variants.length);
const segmentWriter=bufferWriter();
const key='apartment-shared-gzip.pack';
const writeWorkerPack=process.argv.includes('--worker-pack');
const result={scope:'Local apartment delivery candidates with unchanged geometry bytes and glTF state. Common original/rest streams live in one external BIN. Browser loading and fallback are unverified.',
 shared:{file:sharedFile,url:path.posix.join(assetFolder,sharedUri),sha256:sharedSha256,bytes:shared.length,storedBytes:sharedStoredBytes,uniqueStreams:sharedWriter.locations.size},
 variants,originalStoredBytes:variants.reduce((sum,row)=>sum+row.sourceStoredBytes,0),
 splitStoredBytes:sharedStoredBytes+variants.reduce((sum,row)=>sum+row.storedBytes,0),
 preservingWireFormat:{scope:'Offline gzip member composition. Decoded responses are byte-identical to the original GLBs. Local Worker streaming is verified separately.',
  sharedRuns,responses:responses.map(({gzipBytes,members})=>({gzipBytes,members:members.length})),uniqueStoredBytes}};
if(writeWorkerPack){
 const descriptors=responses.map(({members})=>members.map(bytes=>({key,offset:segmentWriter.add({id:hash(bytes),bytes}),length:bytes.length})));
 const file=path.join(root,key),pack=segmentWriter.finish();await writeFile(file,pack);
 result.workerPack={file,key,sha256:hash(pack),bytes:pack.length,entries:variants.map((variant,i)=>({url:variant.sourceUrl,
  sha256:variant.sourceSha256,segments:descriptors[i]}))};
}
await writeFile('reports/APARTMENT_SHARED_BUFFER_CANDIDATE_2026_12_04.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({sharedBytes:shared.length,sharedStoredBytes,originalStoredBytes:result.originalStoredBytes,splitStoredBytes:result.splitStoredBytes}));

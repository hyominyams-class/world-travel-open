/** Losslessly share repeated Meshopt payloads within a supported static GLB. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import validator from 'gltf-validator';
import {compactGlbStreams} from '../architecture/compact_glb_streams.mjs';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const [build,output,reportPath]=process.argv.slice(2);
const options=process.argv.slice(5);
const office=options.find(arg=>arg.startsWith('--asset='))?.slice('--asset='.length);
const kampong=options.includes('--kampong');
const assetId=kampong?'sg_kampong':office??'osm-way-117914845';
const archive=options.find(arg=>!arg.startsWith('--'));
assert(reportPath,'Usage: node tools/assets/build_cityhall_office_shared_streams.mjs BUILD OUTPUT_DIRECTORY REPORT [ARCHIVE_INDEX] [--asset=ID|--kampong]');
assert(!office||!kampong,'Select either a Cityhall office or Kampong Glam');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const metadataPath=kampong?'assets/singapore/kampong.json':'assets/life/cityhall.json';
const metadata=JSON.parse(await readFile(path.join(build,metadataPath)));
const url=kampong?metadata.glb:metadata.architectureAssets.find(asset=>asset.id===assetId)?.url;
assert(url?.endsWith('.glb')&&(kampong?url==='/assets/singapore/kampong.glb':url.startsWith('/assets/life/architecture/')));
const asset={url};
const sourcePath=path.join(build,asset.url);
const source=await readGlb(sourcePath);
const json=structuredClone(source.json);
const {binary,accessors,views}=compactGlbStreams(json,source.binary,{deduplicateMeshopt:true});
const expected=structuredClone(source.json);
for(const mesh of expected.meshes)for(const primitive of mesh.primitives){
 primitive.indices=accessors.get(primitive.indices);
 for(const name of Object.keys(primitive.attributes))primitive.attributes[name]=accessors.get(primitive.attributes[name]);
}
for(const image of expected.images)if(image.bufferView!==undefined)image.bufferView=views.get(image.bufferView);

// All render, transform, naming, and external-resource metadata must match.
const {accessors:oldAccessors,bufferViews:oldViews,buffers:oldBuffers,...sourceStructure}=expected;
const {accessors:newAccessors,bufferViews:newViews,buffers:newBuffers,...candidateStructure}=json;
assert.deepEqual(sourceStructure,candidateStructure);
for(const [before,after] of accessors)assert.deepEqual({...oldAccessors[before],bufferView:views.get(oldAccessors[before].bufferView)},newAccessors[after]);
const payload=(stream,bin)=>bin.subarray(stream.byteOffset??0,(stream.byteOffset??0)+stream.byteLength);
for(const [before,after] of views){
 const old=oldViews[before],next=newViews[after];
 const oldStream=old.extensions?.EXT_meshopt_compression??old;
 const nextStream=next.extensions?.EXT_meshopt_compression??next;
 assert.deepEqual({...oldStream,byteOffset:undefined}, {...nextStream,byteOffset:undefined});
 assert(payload(oldStream,source.binary).equals(payload(nextStream,binary)));
}
assert.deepEqual(oldBuffers.map(b=>({...b,byteLength:undefined})),newBuffers.map(b=>({...b,byteLength:undefined})));

await mkdir(output,{recursive:true});
const candidatePath=path.join(output,path.basename(asset.url,'.glb')+'-shared-streams.glb');
await writeGlb(candidatePath,json,binary);
const candidate=await readGlb(candidatePath);
assert.deepEqual(candidate.json,json);
assert(candidate.bytes.length<source.bytes.length);
const meshoptRanges=views=>new Set(views.flatMap(view=>{
 const stream=view.extensions?.EXT_meshopt_compression;
 return stream?[[stream.buffer,stream.byteOffset??0,stream.byteLength].join(':')]:[];
})).size;
const check=bytes=>validator.validateBytes(new Uint8Array(bytes),{
 uri:asset.url,maxIssues:1000,
 externalResourceFunction:async resource=>new Uint8Array(await readFile(path.join(path.dirname(sourcePath),resource))),
});
const [originalValidation,candidateValidation]=await Promise.all([check(source.bytes),check(candidate.bytes)]);
assert.equal(candidateValidation.issues.numErrors,0,JSON.stringify(candidateValidation.issues.messages));
assert(candidateValidation.issues.numWarnings<=originalValidation.issues.numWarnings);
const compress=promisify(gzip),decompress=promisify(gunzip);
const compressed=async bytes=>{
 const payload=await compress(bytes,{level:6});
 assert((await decompress(payload)).equals(bytes));
 return {bytes:payload.length,sha256:hash(payload)};
};
const sourceGzip=await compressed(source.bytes),candidateGzip=await compressed(candidate.bytes);
if(archive){
 const indexed=JSON.parse(await readFile(archive)).files[asset.url];
 assert.equal(indexed.sha256,hash(source.bytes));
 assert.equal(indexed.storedBytes,sourceGzip.bytes);
}

const report={
 scope:'Local lossless GLB candidate. Identical stored geometry stream bytes and decoder parameters may use one physical range. Scene integration and R2 transfer are separate.',assetId,
 source:{url:asset.url,sha256:hash(source.bytes),bytes:source.bytes.length},
 candidate:{file:candidatePath,sha256:hash(candidate.bytes),bytes:candidate.bytes.length},
 savedBytes:source.bytes.length-candidate.bytes.length,accessorsChecked:accessors.size,viewsChecked:views.size,
 compressedRanges:{before:meshoptRanges(oldViews),after:meshoptRanges(newViews)},
 gzip:{scope:'Local gzip level 6, as used by the R2 packager. Decoded payloads match the GLBs.',archive,source:sourceGzip,candidate:candidateGzip,savedBytes:sourceGzip.bytes-candidateGzip.bytes},
 lodNodes:json.nodes.map(node=>node.name).filter(name=>name?.includes('_LOD')).length,
 validation:{originalErrors:originalValidation.issues.numErrors,originalWarnings:originalValidation.issues.numWarnings,
  candidateErrors:candidateValidation.issues.numErrors,candidateWarnings:candidateValidation.issues.numWarnings},
};
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

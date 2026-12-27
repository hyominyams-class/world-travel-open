import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';
import {MeshoptEncoder} from 'meshoptimizer';
import {readGlb} from '../architecture/glb_geometry.mjs';

const [build,place,output,reportFile,variantReport]=process.argv.slice(2);
const presets={
 cafe:{metadata:'assets/life/cafe.json',key:'roomLod',sidecar:'roomIndexLod',name:'cafe-room-lod'},
 observatory:{metadata:'assets/life/observatory.json',key:'cityForestLod',sidecar:'cityForestIndexLod',name:'observatory-forest-lod'},
 cityhall:{metadata:'assets/life/cityhall.json',key:'windowLod',sidecar:'windowIndexLod',name:'cityhall-window-lod'},
};
assert(build&&Object.hasOwn(presets,place)&&output&&reportFile,
 'Usage: build_index_range_sidecar.mjs BUILD cafe|observatory|cityhall OUTPUT REPORT [UNSHIPPED_VARIANT_REPORT]');
const preset=presets[place];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const metadata=JSON.parse(await fs.readFile(path.join(build,preset.metadata),'utf8'));
const unshipped=variantReport?JSON.parse(await fs.readFile(variantReport,'utf8')):undefined;
const spec=unshipped?.spec??metadata[preset.key];
assert(spec?.sourceUrl===(place==='observatory'?metadata.cityGlb:metadata.glb),'Index range source must match the active model');
const sourcePath=path.join(build,spec.sourceUrl.slice(1));
const lodPath=unshipped?.candidate?.file??path.join(build,spec.url.slice(1));
const [source,lod]=await Promise.all([sourcePath,lodPath].map(readGlb));
assert.equal(hash(source.bytes),spec.sourceSha256);
assert.equal(hash(lod.bytes),spec.sha256);
for(const key of ['nodes','meshes','materials','textures','images','scenes']){
 assert.deepEqual(lod.json[key],source.json[key],key);
}
const decoderPath=path.join(build,'assets/decoders/meshopt_decoder.js');
const decoderSource=await fs.readFile(decoderPath,'utf8');
const decoder=vm.runInNewContext(decoderSource+'\nMeshoptDecoder',{WebAssembly,Uint8Array});
await Promise.all([MeshoptEncoder.ready,decoder.ready]);
function stored(asset,id){
 const accessor=asset.json.accessors[id],view=asset.json.bufferViews[accessor.bufferView];
 const {bufferView,...layout}=accessor;
 const data=view.extensions?.EXT_meshopt_compression??view;
 const {byteOffset,buffer,...format}=data;
 assert.equal(buffer,0);
 const offset=byteOffset??0;
 return {layout,format,stride:view.byteStride,bytes:asset.binary.subarray(offset,offset+data.byteLength)};
}
const parts=[],chunks=[];
let offset=0;
for(const part of spec.parts){
 const node=source.json.nodes.find(node=>node.name===part.name);
 const {primitives}=source.json.meshes[node.mesh];
 assert.equal(primitives.length,1,part.name);
 const primitive=primitives[0];
 for(const attribute of Object.values(primitive.attributes)){
  assert.deepEqual(stored(source,attribute),stored(lod,attribute),part.name);
 }
 const original=source.accessor(primitive.indices);
 const combined=lod.accessor(primitive.indices);
 assert.equal(original.length,part.originalIndices,part.name);
 assert.equal(combined.length,part.originalIndices+part.reducedIndices,part.name);
 assert.deepEqual(combined.slice(0,part.originalIndices),original,part.name);
 const reduced=Uint32Array.from(combined.slice(part.originalIndices));
 assert(reduced.every(index=>index<source.json.accessors[primitive.attributes.POSITION].count),part.name);
 const encoded=MeshoptEncoder.encodeGltfBuffer(new Uint8Array(reduced.buffer),reduced.length,4,'INDICES');
 const decoded=new Uint8Array(reduced.byteLength);
 decoder.decodeGltfBuffer(decoded,reduced.length,4,encoded,'INDICES');
 const recovered=new Uint32Array(decoded.buffer);
 assert.equal(recovered.length,reduced.length);
 assert.deepEqual(recovered,reduced,part.name);
 parts.push({...part,mesh:node.mesh,offset,bytes:encoded.length,combinedIndicesSha256:hash(Buffer.from(Uint32Array.from(combined).buffer))});
 chunks.push(encoded);
 offset+=encoded.length;
}
const payload=Buffer.concat(chunks),sha256=hash(payload);
const url=path.posix.join(path.posix.dirname(spec.sourceUrl),`${preset.name}-${sha256.slice(0,12)}.bin`);
const sidecar={
 sourceUrl:spec.sourceUrl,sourceSha256:spec.sourceSha256,cameraBounds:spec.cameraBounds,parts:spec.parts,
 indexBuffer:{url,sha256,bytes:payload.length,ranges:parts.map(part=>({level:1,id:part.name,offset:part.offset,bytes:part.bytes,count:part.reducedIndices}))},
};
const file=path.join(output,'public',url.slice(1)),metadataFile=path.join(output,'public',preset.metadata);
await fs.mkdir(path.dirname(file),{recursive:true});
await fs.mkdir(path.dirname(metadataFile),{recursive:true});
await fs.writeFile(file,payload);
delete metadata[preset.key];
metadata[preset.sidecar]=sidecar;
await fs.writeFile(metadataFile,JSON.stringify(metadata,null,2)+'\n');
const storedBytes=bytes=>{
 const compressed=gzipSync(bytes,{level:6});
 return compressed.length+64<bytes.length?compressed.length:bytes.length;
};
const original=storedBytes(source.bytes),variant=storedBytes(lod.bytes),index=storedBytes(payload);
const report={scope:'Exact index reconstruction with the deployed Meshopt decoder. The candidate metadata and compressed index file are staged locally.',place,
 sourceUrl:spec.sourceUrl,sourceSha256:spec.sourceSha256,variantUrl:spec.url,variantSha256:spec.sha256,
 file,candidateMetadata:metadataFile,sha256,bytes:payload.length,parts,
 currentBothBytes:source.bytes.length+lod.bytes.length,indexOnlyBothBytes:source.bytes.length+payload.length,
 currentEntryBytes:lod.bytes.length,indexOnlyEntryBytes:source.bytes.length+payload.length,
 estimatedStored:{original,variant,sidecar:index,currentBoth:original+variant,indexOnlyBoth:original+index,
  savedBoth:variant-index,savedEntry:variant-original-index},
};
await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({place,parts:parts.length,bytes:payload.length,stored:report.estimatedStored,sha256}));

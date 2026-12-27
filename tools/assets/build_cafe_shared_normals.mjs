import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {externalizeImages} from './shared_glb_images.mjs';

const metadata=JSON.parse(await readFile('public/assets/life/cafe.json')),spec=metadata.roomLod;
assert.equal(spec.sourceUrl,metadata.glb);
const output='output/map-optimization/cafe-shared-normals';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir(output,{recursive:true});
const scope=[{selected:'cement',neighbours:['MD limestone','V3 wall brick','V3 wall stone']},
 {selected:'plaster',neighbours:['V3 wall charcoal','V3 wall plaster','MD plaster']}];
const assets=[],images=new Map();
let canonicalGroups;
for(const [url,digest] of [[spec.sourceUrl,spec.sourceSha256],[spec.url,spec.sha256]]){
 const source=await readGlb('public'+url),g=source.json;
 assert.equal(sha(source.bytes),digest,url);
 const bytesAt=id=>{
  const image=g.images[id],view=g.bufferViews[image.bufferView];
  assert.equal(image.mimeType,'image/webp');assert.equal(view.buffer,0);assert(!view.extensions);
  return source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
 };
 const normal=name=>{
  const material=g.materials.find(material=>material.name===name),id=material?.normalTexture?.index;
  const texture=g.textures[id],image=texture?.extensions?.EXT_texture_webp?.source;
  assert(Number.isInteger(image),name);
  assert(!texture.extensions.KHR_texture_basisu,name);
  return {id,image,sampler:texture.sampler};
 };
 const targets=new Map(),groups=[];
 for(const {selected,neighbours} of scope){
  const users=[selected,...neighbours].map(normal),first=users[0],bytes=bytesAt(first.image),digest=sha(bytes);
  const ids=new Set(users.map(user=>user.image));assert.equal(ids.size,2);
  assert(users.every(user=>user.sampler===first.sampler&&bytesAt(user.image).equals(bytes)));
  const usedForNormal=material=>{
   const forbidden=[material.pbrMetallicRoughness?.baseColorTexture,material.pbrMetallicRoughness?.metallicRoughnessTexture,
    material.occlusionTexture,material.emissiveTexture];
   assert(!forbidden.some(field=>ids.has(g.textures[field?.index]?.extensions?.EXT_texture_webp?.source)));
   return ids.has(g.textures[material.normalTexture?.index]?.extensions?.EXT_texture_webp?.source);
  };
  const uri=`${digest}.webp`;
  for(const id of ids)targets.set(id,uri);
  images.set(uri,bytes);
  groups.push({sha256:digest,bytes:bytes.length,uri,sourceImageIds:[...ids],sampler:first.sampler,
   materials:g.materials.filter(usedForNormal).map(material=>material.name)});
 }
 if(canonicalGroups)assert.deepEqual(groups,canonicalGroups);else canonicalGroups=groups;
 const packed=externalizeImages(source,targets);
 const file=path.join(output,path.basename(url));
 await writeGlb(file,packed.json,packed.binary);
 const candidate=await readGlb(file);
 for(const key of ['materials','textures','samplers','meshes','nodes','scenes'])assert.deepEqual(candidate.json[key],g[key]);
 for(const id of g.accessors.keys())assert.deepEqual(candidate.accessor(id),source.accessor(id));
 const options={maxIssues:1000,externalResourceFunction:async uri=>images.get(uri)??readFile(path.resolve(path.dirname('public'+url),uri))};
 const [before,after]=await Promise.all([source,candidate].map(asset=>validator.validateBytes(asset.bytes,options)));
 assert.equal(after.issues.numErrors,0,JSON.stringify(after.issues.messages.filter(message=>message.severity===0)));
 const warnings=result=>result.issues.messages.filter(message=>message.severity===1).map(message=>message.code).sort();
 assert.deepEqual(warnings(after),warnings(before));
 assets.push({url,file,sourceSha256:digest,sha256:sha(candidate.bytes),sourceBytes:source.bytes.length,bytes:candidate.bytes.length,validatorWarnings:after.issues.numWarnings});
}
const textures=[];
for(const [uri,bytes] of images){
 const file=path.join(output,uri);await writeFile(file,bytes);
 textures.push({url:path.posix.join(path.posix.dirname(spec.url),uri),file,sha256:sha(bytes),bytes:bytes.length});
}
const sum=(items,key)=>items.reduce((total,item)=>total+item[key],0);
const report={scope:'Local cafe normal-map deduplication across the paired original and room-LOD GLBs. Exact normal bytes, slots, sampler, geometry and draw ranges are preserved.',
 groups:canonicalGroups,assets,textures,originalBytes:sum(assets,'sourceBytes'),combinedBytes:sum(assets,'bytes')+sum(textures,'bytes'),
 coldViewBytesSaved:assets[1].sourceBytes-assets[1].bytes-sum(textures,'bytes')};
await writeFile('reports/CAFE_SHARED_NORMALS_CANDIDATE_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({groups:canonicalGroups.length,originalBytes:report.originalBytes,combinedBytes:report.combinedBytes,coldViewBytesSaved:report.coldViewBytesSaved}));

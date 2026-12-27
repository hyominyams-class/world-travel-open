import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {externalizeImages} from './shared_glb_images.mjs';

const sourceDir='public/assets/korea-props-v1';
const output='output/map-optimization/journey-props-shared-images';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const models=['hero-pine','hero-deciduous','low-shrub'];
await fs.mkdir(output,{recursive:true});
const authored=JSON.parse(await fs.readFile(`${sourceDir}/manifest.json`,'utf8'));
const rows=[];

for(const name of models){
 const entry=authored.assets.find(asset=>asset.slug===name);
 assert(entry?.lodUrl);
 const urls=[entry.url,entry.lodUrl];
 const sources=await Promise.all(urls.map(url=>readGlb('public'+url)));
 const [near,far]=sources;
 assert.equal(hash(near.bytes),entry.sha256);
 const imageBytes=({json,binary},index)=>{
  const image=json.images[index],view=json.bufferViews[image.bufferView];
  assert.equal(image.mimeType,'image/webp');
  assert.equal(view.buffer,0);
  assert(!view.extensions);
  return binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
 };
 for(const field of ['materials','textures','samplers'])assert.deepEqual(far.json[field],near.json[field],`${name}: ${field}`);
 assert.equal(near.json.images.length,3);
 assert.equal(far.json.images.length,near.json.images.length);
 const textures=new Map(),targets=new Map();
 for(const index of near.json.images.keys()){
  const bytes=imageBytes(near,index);
  assert(bytes.equals(imageBytes(far,index)),`${name}: image ${index}`);
  const sha256=hash(bytes),uri=`${sha256}.webp`;
  targets.set(index,uri);
  textures.set(uri,bytes);
  await fs.writeFile(path.join(output,uri),bytes);
 }
 const variants=[];
 for(const [index,source] of sources.entries()){
  const rebuilt=externalizeImages(source,targets);
  const filename=path.basename(urls[index]);
  const file=path.join(output,filename);
  await writeGlb(file,rebuilt.json,rebuilt.binary);
  const candidate=await readGlb(file);
  for(const field of ['materials','textures','samplers','nodes','meshes','scenes']){
   assert.deepEqual(candidate.json[field],source.json[field],`${filename}: ${field}`);
  }
  for(const id of source.json.accessors.keys())assert.deepEqual(candidate.accessor(id),source.accessor(id));
  const validation=await validator.validateBytes(candidate.bytes,{uri:filename,maxIssues:100,externalResourceFunction:async uri=>{
   const bytes=textures.get(uri);assert(bytes,uri);return bytes;
  }});
  const baseline=await validator.validateBytes(source.bytes,{uri:filename,maxIssues:100});
  const errors=validation.issues.messages.filter(message=>message.severity===0);
  assert.equal(errors.length,0,JSON.stringify(errors));
  assert(validation.issues.numWarnings<=baseline.issues.numWarnings);
  variants.push({url:urls[index],file,sourceSha256:hash(source.bytes),sha256:hash(candidate.bytes),
   sourceBytes:source.bytes.length,bytes:candidate.bytes.length,warnings:validation.issues.numWarnings});
 }
 rows.push({name,variants,textures:[...textures].map(([filename,data])=>({url:`/assets/korea-props-v1/${filename}`,
  file:path.join(output,filename),bytes:data.length,sha256:hash(data)}))});
}
const before=rows.flatMap(row=>row.variants).reduce((sum,variant)=>sum+variant.sourceBytes,0);
const after=rows.flatMap(row=>[...row.variants,...row.textures]).reduce((sum,item)=>sum+item.bytes,0);
const report={scope:'Local near/far candidates share byte-identical WebP images; all geometry accessors, materials and sampling settings are unchanged.',
 before,after,rows};
await fs.writeFile('reports/JOURNEY_PROP_SHARED_IMAGES_CANDIDATE_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({before,after,saved:before-after,files:rows.flatMap(row=>row.variants).length}));

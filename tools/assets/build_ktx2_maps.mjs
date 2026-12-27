/** Preserve geometry and original images; add standard KHR_texture_basisu alternatives. */
import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';
import validator from 'gltf-validator';import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {externalizeImages} from './shared_glb_images.mjs';
const apply=process.argv.includes('--apply'),root='public/assets/map-render-v1',cache='output/map-optimization/ktx2-cache';
const reportFile=process.argv.find(a=>a.startsWith('--report='))?.slice(9)??'reports/KTX2_MAPS_2026_12_02.json';
await fs.mkdir(root,{recursive:true});await fs.mkdir(cache,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const version=execFileSync('basisu',['-version'],{encoding:'utf8'}).split('\n')[0];
assert(version.includes('v2.50.0'),'Review encoder version/settings before regenerating');
const normalsOnly=process.argv.includes('--normals-only');
const settings=['-ktx2','-uastc','-uastc_level','3','-mipmap','-mip_filter','box','-mip_clamp','-max_threads','2'];
const maximumSizeArg=process.argv.find(a=>a.startsWith('--max-texture-size='))?.slice(19),maximumSize=maximumSizeArg?Number(maximumSizeArg):Infinity;
assert(maximumSize===Infinity||Number.isInteger(maximumSize)&&maximumSize>=16&&maximumSize%4===0,'Invalid maximum texture size');
const countries=process.argv.find(a=>a.startsWith('--countries='))?.slice(12).split(',');
const customMetadata=process.argv.find(a=>a.startsWith('--metadata='))?.slice(11),customName=process.argv.find(a=>a.startsWith('--asset-name='))?.slice(13)??'asset';
assert(/^[a-z0-9_-]+$/.test(customName),'Invalid asset name');
const targets=process.argv.includes('--all-new-map-places')?
 [['rwanda','kigali'],['rwanda','musanze'],['rwanda','kinigi'],['russia','tiksi_town'],['russia','tiksi_station'],['russia','tiksi_tundra']]:
 [['life','myeongdong'],['singapore','rainforest'],['egypt','giza'],['rwanda','kigali'],['russia','tiksi_town']];
const selected=customMetadata?[['custom',customName]]:targets.filter(([country])=>!countries||countries.includes(country));
const report={version:1,encoder:version,settings,applied:false,textures:[],models:[]},jobs=new Map(),changes=[];
const dimensions=async(file,sourceHash)=>{
 const png=`${cache}/${sourceHash}.png`,info=JSON.parse(execFileSync('python3',['-c','from PIL import Image;import sys,json;im=Image.open(sys.argv[1]);im.convert("RGBA").save(sys.argv[2]);print(json.dumps({"width":im.width,"height":im.height}))',file,png],{encoding:'utf8'}));return {png,...info};
};
for(const [country,id]of selected){
 const metaFile=customMetadata??`public/assets/${country}/${id}.json`,text=await fs.readFile(metaFile,'utf8'),meta=JSON.parse(text);
 assert(meta.glb.startsWith('/assets/')&&!meta.glb.includes('..'),'Model must be a public asset');
 const source=await readGlb('public'+meta.glb),g=source.json,imageRecords=[],targets=new Map();
 if(meta.ktx2?.version===1&&g.extensionsUsed?.includes('KHR_texture_basisu')){console.log('Already converted: '+meta.id);continue;}
 for(const [index,image]of (g.images??[]).entries()){
  const view=image.bufferView===undefined?null:g.bufferViews[image.bufferView];
  const imagePath=view?null:path.resolve(path.dirname('public'+meta.glb),decodeURIComponent(image.uri));
  if(imagePath)assert(imagePath.startsWith(path.resolve('public/assets')+path.sep),'Image must stay in public assets');
  const bytes=view?source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength):await fs.readFile(imagePath);
  const digest=hash(bytes),extension=view?({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[image.mimeType]):path.extname(image.uri).slice(1);
  assert(['png','jpg','webp'].includes(extension));const name=`${digest}.${extension}`;await fs.writeFile(`${root}/${name}`,bytes);
  const info=await dimensions(`${root}/${name}`,digest);imageRecords.push({index,bytes:bytes.length,sha256:digest,name,...info});if(view)targets.set(index,name);
 }
 const rewritten=externalizeImages(source,targets);for(const image of imageRecords)rewritten.json.images[image.index].uri=image.name;
 const candidate=rewritten.json,roles=new Map();
 const note=(info,role)=>{if(info?.index!==undefined){const set=roles.get(info.index)??new Set();set.add(role);roles.set(info.index,set);}};
 for(const material of g.materials??[]){note(material.pbrMetallicRoughness?.baseColorTexture,'color');note(material.emissiveTexture,'color');note(material.normalTexture,'normal');note(material.pbrMetallicRoughness?.metallicRoughnessTexture,'data');note(material.occlusionTexture,'data');}
 const extensionTextures=new Set();
 const findExtensionTextures=value=>{if(!value||typeof value!=='object')return;for(const [key,v]of Object.entries(value)){if(key.endsWith('Texture')&&v&&Number.isInteger(v.index))extensionTextures.add(v.index);else findExtensionTextures(v);}};
 for(const material of g.materials??[])findExtensionTextures(material.extensions);
 let count=0;const converted=[];
 for(const [index,texture]of (candidate.textures??[]).entries()){
  const uses=roles.get(index);if(!uses?.size)continue;
  if(extensionTextures.has(index))continue;
  if(uses.has('color')&&uses.size>1)continue;
  const imageIndex=texture.extensions?.EXT_texture_webp?.source??texture.source,original=imageRecords[imageIndex];if(!original)continue;
  if(original.width<16||original.height<16||original.width%4||original.height%4)continue;
  const color=uses.has('color'),normal=uses.has('normal')&&!uses.has('data'),space=color?'srgb':'linear';
  if(normalsOnly&&!normal)continue;
  const scale=Math.min(1,maximumSize/Math.max(original.width,original.height)),width=scale===1?original.width:Math.max(4,Math.round(original.width*scale/4)*4),height=scale===1?original.height:Math.max(4,Math.round(original.height*scale/4)*4);
  const command=[...settings,color?'-srgb':'-linear',...(normal?['-normal_map']:[]),...(scale<1?['-resample',String(width),String(height)]:[])];
  const key=hash(JSON.stringify([original.sha256,command,version]));let job=jobs.get(key);
  if(!job){
   const temporary=`${cache}/${key}.ktx2`;
   try{await fs.access(temporary);}catch{execFileSync('basisu',[...command,'-file',original.png,'-output_file',temporary],{stdio:'pipe',maxBuffer:4*1024*1024});}
   const bytes=await fs.readFile(temporary);assert.equal(bytes.subarray(0,12).toString('hex'),'ab4b5458203230bb0d0a1a0a');
   assert.equal(bytes.readUInt32LE(20),width);assert.equal(bytes.readUInt32LE(24),height);
   const mipLevels=bytes.readUInt32LE(40);assert.equal(mipLevels,Math.floor(Math.log2(Math.max(width,height)))+1);
   const dfd=bytes.readUInt32LE(48);assert.equal(bytes[dfd+14],color?2:1,'Transfer function changed');
   execFileSync('basisu',['-validate',temporary],{stdio:'pipe',maxBuffer:4*1024*1024});
   const sha256=hash(bytes),name=sha256+'.ktx2';await fs.writeFile(root+'/'+name,bytes);
   job={key,name,url:'/assets/map-render-v1/'+name,sha256,sourceSha256:original.sha256,width,height,sourceWidth:original.width,sourceHeight:original.height,mipLevels,space,normal,bytes:bytes.length,sourceBytes:original.bytes,command};jobs.set(key,job);report.textures.push(job);console.log(JSON.stringify({texture:count,place:meta.id,space,dimensions:[width,height],bytes:bytes.length}));
  }
  const ktxIndex=candidate.images.push({uri:job.name,mimeType:'image/ktx2',name:g.images[imageIndex].name})-1;
  texture.extensions={...texture.extensions,KHR_texture_basisu:{source:ktxIndex}};count++;converted.push({texture:index,originalImage:imageIndex,compressedImage:ktxIndex,url:job.url,space});
 }
 if(!count)continue;
 candidate.extensionsUsed=[...new Set([...(candidate.extensionsUsed??[]),'KHR_texture_basisu'])];
 const tmp=`${root}/${country}-${id}-ktx2.tmp.glb`;await writeGlb(tmp,candidate,rewritten.binary);
 const packed=await readGlb(tmp);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(packed.accessor(i),source.accessor(i));
 for(const key of ['nodes','meshes','materials','samplers','skins','animations','scenes'])assert.deepEqual(candidate[key],g[key]);
 for(let i=0;i<(g.textures?.length??0);i++){const t=structuredClone(candidate.textures[i]);delete t.extensions?.KHR_texture_basisu;if(t.extensions&&!Object.keys(t.extensions).length)delete t.extensions;assert.deepEqual(t,g.textures[i]);}
 const validation=await validator.validateBytes(new Uint8Array(packed.bytes),{maxIssues:1000,externalResourceFunction:async uri=>new Uint8Array(await fs.readFile(path.join(root,uri)))});
 const sourceValidation=await validator.validateBytes(new Uint8Array(source.bytes),{maxIssues:1000,externalResourceFunction:async uri=>new Uint8Array(await fs.readFile(path.resolve(path.dirname('public'+meta.glb),uri)))});
 assert.equal(sourceValidation.issues.numErrors,0,'Source GLB errors must be resolved before conversion');
 const sourceWarnings=sourceValidation.issues.messages.filter(m=>m.severity===1),warningKey=m=>JSON.stringify([m.code,m.pointer,m.message]),knownWarnings=new Set(sourceWarnings.map(warningKey));
 // This pinned Khronos validator does not implement KHR_texture_basisu.
 // Keep its raw warnings, reject every unrelated warning, and independently
 // validate KTX2 headers/transfer/mips plus basisu's full transcode validation.
 const ktxImages=new Set(converted.map(t=>t.compressedImage));
 const warnings=validation.issues.messages.filter(m=>m.severity===1);
 const unexpected=warnings.filter(m=>!knownWarnings.has(warningKey(m))&&!(['VALUE_NOT_IN_LIST','IMAGE_UNRECOGNIZED_FORMAT'].includes(m.code)&&ktxImages.has(Number(m.pointer.match(/^\/images\/(\d+)/)?.[1]))));
 assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages.filter(m=>m.severity===0)));assert.equal(unexpected.length,0,JSON.stringify(unexpected));
 const sha256=hash(packed.bytes),name=`${country}-${id}-ktx2-${sha256.slice(0,12)}.glb`;await fs.rename(tmp,root+'/'+name);
 const updated={...meta,glb:'/assets/map-render-v1/'+name,contentSha256:sha256,sharedTextures:[...new Set(candidate.images.map(i=>'/assets/map-render-v1/'+i.uri))],ktx2:{version:1,sourceSha256:hash(source.bytes),originalPackedPath:'public'+meta.glb}};
 changes.push({file:metaFile,text,value:updated});
 if(country==='rwanda'||country==='russia'){
  const file=`public/assets/${country}/models/manifest.json`,staged=changes.find(change=>change.file===file),text=staged?.text??await fs.readFile(file,'utf8'),value=staged?.value??JSON.parse(text);assert(value.models[id]);
  value.models[id]={...value.models[id],url:updated.glb,bytes:packed.bytes.length,sha256,source:'public'+meta.glb,sourceSha256:hash(source.bytes),beforeBytes:source.bytes.length,sharedTextures:updated.sharedTextures,ktx2:updated.ktx2,errors:validation.issues.numErrors,warnings};delete value.models[id].imageSharing;if(!staged)changes.push({file,text,value});
 }
 report.models.push({place:meta.id,source:'public'+meta.glb,sourceSha256:hash(source.bytes),url:updated.glb,sha256,sourceBytes:source.bytes.length,geometryGlbBytes:packed.bytes.length,converted,errors:validation.issues.numErrors,sourceValidatorWarnings:sourceWarnings,validatorWarnings:warnings,ktxValidatedBy:'basisu 2.50.0 -validate, header/DFD/mipmap checks',accessorsExact:true,bindingsPreserved:true});
 await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
}
if(apply&&changes.length){
 for(const c of changes)assert.equal(await fs.readFile(c.file,'utf8'),c.text,'Concurrent metadata edit: '+c.file);
 for(const model of report.models)assert.equal(hash(await fs.readFile(model.source)),model.sourceSha256,'Concurrent source GLB edit: '+model.source);
 const snapshot=changes.map(c=>({path:c.file,text:c.text})),backup=`assets-src/runtime-originals/ktx2-${hash(JSON.stringify(snapshot)).slice(0,12)}.json`;await fs.mkdir(path.dirname(backup),{recursive:true});await fs.writeFile(backup,JSON.stringify(snapshot,null,2)+'\n');
 for(const c of changes)await fs.writeFile(c.file,JSON.stringify(c.value,null,2)+'\n');report.applied=true;report.rollback=backup;
}
if(report.models.length){
 await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
 let sizes={};try{sizes=JSON.parse(await fs.readFile('src/life/ktx2Sizes.generated.json','utf8'));}catch{}
 for(const t of report.textures)sizes[t.name]={width:t.width,height:t.height};
 await fs.writeFile('src/life/ktx2Sizes.generated.json',JSON.stringify(sizes,null,2)+'\n');
}
console.log(JSON.stringify({applied:report.applied,models:report.models.length,textures:report.textures.length}));

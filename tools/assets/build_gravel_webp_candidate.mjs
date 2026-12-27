import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const root='output/map-optimization/shared-gravel-webp';
const original='public/assets/new-map-nature-v1/gravel-road.png';
const pngSha='a6d06f02264201dc3f3029e4ea9f3c93bcd01275179f92d3d54aebec4bbc7618';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const candidateReport='reports/REGIONAL_GRAVEL_WEBP_CANDIDATE_2026_12_03.json';
const placesByRegion=[['rwanda',['kigali','musanze','kinigi']],['russia',['tiksi_town','tiksi_station','tiksi_tundra']]];

async function applyVerified(){
 const renderedReport='reports/REGIONAL_GRAVEL_WEBP_BROWSER_2026_12_03.json';
 const staged=JSON.parse(await fs.readFile(candidateReport));
 const browser=JSON.parse(await fs.readFile(renderedReport));
 const hashOf=async file=>sha(await fs.readFile(file));
 assert.equal(staged.originalSha256,pngSha);
 assert.equal(await hashOf(original),pngSha);
 assert.equal(await hashOf(`public/assets/map-render-v1/${pngSha}.png`),pngSha);
 assert(staged.pixelsExact&&staged.candidateBytes<staged.originalBytes);
 assert.equal(await hashOf(staged.file),staged.candidateSha256);
 assert.equal(staged.textureUrl,`/assets/map-render-v1/${staged.candidateSha256}.webp`);
 const updates=[];
 const used=(row,url)=>row.requests.some(request=>request.url===url);
 const textureMatches=(slot,url)=>slot.ready&&slot.url.replace(/^data:/,'')===url&&
  slot.dimensions.width===1254&&slot.dimensions.height===1254;
 for(const [region,places] of placesByRegion)for(const place of places){
  const candidate=staged.rows.find(row=>row.region===region&&row.place===place);
  const spec=candidate.runtimeSpec,code=region==='rwanda'?'rw':'ru';
  const file=`public/assets/${region}/${place}.json`,before=await fs.readFile(file,'utf8'),metadata=JSON.parse(before);
  assert.equal(metadata.glb,spec.sourceUrl);
  assert.equal(await hashOf('public'+metadata.glb),spec.sourceSha256);
  assert.equal(await hashOf(candidate.file),spec.sha256);
  assert.equal(spec.url,`/assets/map-render-v1/${region}-${place}-gravel-webp-${spec.sha256.slice(0,12)}.glb`);
  assert.equal(spec.textureUrl,staged.textureUrl);assert.equal(spec.textureSha256,staged.candidateSha256);
  const normal=browser.rows.find(row=>row.place===`${code}_${place}`&&row.mode==='webp');
  assert(normal&&used(normal,spec.url)&&used(normal,spec.textureUrl)&&!used(normal,spec.sourceUrl));
  for(const role of ['path','rock'])assert(textureMatches(normal[role],spec.textureUrl));
  if(place==='kigali'||place==='tiksi_town'){
   const fallback=browser.rows.find(row=>row.place===`${code}_${place}`&&row.mode==='fallback');
   const png=`/assets/map-render-v1/${pngSha}.png`;
   assert(fallback&&used(fallback,spec.sourceUrl)&&used(fallback,png));
   for(const role of ['path','rock'])assert(textureMatches(fallback[role],png));
  }
  metadata.gravelWebp=spec;
  updates.push({file,before,metadata,source:candidate.file,spec});
 }
 // Install immutable content first so every metadata file can be replaced independently.
 await fs.copyFile(staged.file,'public'+staged.textureUrl);
 for(const item of updates)await fs.copyFile(item.source,'public'+item.spec.url);
 for(const item of updates){
  assert.equal(await fs.readFile(item.file,'utf8'),item.before,`Map metadata changed during validation: ${item.file}`);
  const temporary=`${item.file}.${process.pid}.tmp`;
  await fs.writeFile(temporary,JSON.stringify(item.metadata,null,2)+'\n');
  await fs.rename(temporary,item.file);
 }
 const report={scope:'Local product metadata selects the verified WebP variants. All original GLBs and shared PNG remain available.',
  candidateReport,renderedReport,originalBytes:staged.originalBytes,candidateBytes:staged.candidateBytes,
  imageBytesSaved:staged.originalBytes-staged.candidateBytes,
  addedGlbBytes:(await Promise.all(updates.map(item=>fs.stat(item.source)))).reduce((sum,file)=>sum+file.size,0),
  maps:updates.map(item=>({metadata:item.file,spec:item.spec}))};
 await fs.writeFile('reports/REGIONAL_GRAVEL_WEBP_APPLIED_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({maps:updates.length,imageBytesSaved:report.imageBytesSaved,addedGlbBytes:report.addedGlbBytes}));
}

if(process.argv.includes('--apply-verified')){
 await applyVerified();
 process.exit(0);
}

if(process.argv.includes('--apply-image-alias')){
 const staged=JSON.parse(await fs.readFile(candidateReport));
 const parsed=JSON.parse(await fs.readFile('reports/REGIONAL_GRAVEL_WEBP_ALIAS_PARSE_2026_12_04.json'));
 const live=JSON.parse(await fs.readFile('reports/REGIONAL_GRAVEL_WEBP_IMAGE_ALIAS_2026_12_04.json'));
 const previous=JSON.parse(await fs.readFile('reports/REGIONAL_GRAVEL_WEBP_BROWSER_2026_12_03.json'));
 const archive=path.join(root,'pre-image-alias');
 const updates=[];
 const originalUrl=`/assets/map-render-v1/${pngSha}.png`;
 assert.equal(sha(await fs.readFile('public'+originalUrl)),pngSha);
 assert.equal(sha(await fs.readFile('public'+staged.textureUrl)),staged.candidateSha256);
 for(const candidate of staged.rows){
  const {region,place,runtimeSpec:spec}=candidate;
  const file=`public/assets/${region}/${place}.json`;
  const before=await fs.readFile(file,'utf8'),metadata=JSON.parse(before);
  const backup=path.join(archive,`${region}-${place}.json`);
  const {url,sha256,...alias}=spec;
  const next={...alias,strategy:'image-alias'};
  const alreadyApplied=metadata.gravelWebp?.strategy==='image-alias';
  const proof=parsed.proof.find(item=>item.metadata===file);
  const id=`${region==='rwanda'?'rw':'ru'}_${place}`;
  const old=previous.rows.find(row=>row.place===id&&row.mode==='webp');
  const current=live.rows.find(row=>row.place===id&&row.mode==='webp');
  assert(proof?.exactGeometry&&current&&old,file);
  assert.equal(metadata.glb,spec.sourceUrl);
  assert.deepEqual(metadata.gravelWebp,alreadyApplied?next:spec,file);
  if(alreadyApplied)assert.deepEqual(JSON.parse(await fs.readFile(backup)).gravelWebp,spec,backup);
  assert.equal(proof.sourceSha256,spec.sourceSha256);
  assert.equal(sha(await fs.readFile('public'+spec.sourceUrl)),spec.sourceSha256);
  assert.equal(sha(await fs.readFile('public'+spec.url)),proof.stagedVariantSha256);
  const requested=(row,url)=>row.requests.some(request=>request.url===url);
  assert(requested(current,spec.sourceUrl)&&!requested(current,spec.url)&&requested(current,spec.textureUrl)&&!requested(current,originalUrl),id);
  for(const channel of ['path','rock'])assert.deepEqual(current[channel],old[channel],id);
  if(place==='kigali'||place==='tiksi_town'){
   const oldFallback=previous.rows.find(row=>row.place===id&&row.mode==='fallback');
   const fallback=live.rows.find(row=>row.place===id&&row.mode==='fallback');
   assert(fallback&&oldFallback&&requested(fallback,spec.sourceUrl)&&requested(fallback,originalUrl)&&!requested(fallback,spec.url),id);
   for(const channel of ['path','rock'])assert.deepEqual(fallback[channel],oldFallback[channel],id);
  }
  metadata.gravelWebp=next;
  updates.push({file,before,metadata,oldModel:url,oldModelSha256:sha256,backup,alreadyApplied});
 }
 assert.equal(updates.length,6);
 await fs.mkdir(archive,{recursive:true});
 const pending=updates.filter(item=>!item.alreadyApplied);
 for(const item of pending){
  try{await fs.writeFile(item.backup,item.before,{flag:'wx'});}
  catch(error){if(error.code!=='EEXIST')throw error;assert.equal(await fs.readFile(item.backup,'utf8'),item.before,item.backup);}
  assert.equal(await fs.readFile(item.file,'utf8'),item.before,`Map metadata changed during validation: ${item.file}`);
 }
 for(const item of pending){
  const temporary=`${item.file}.${process.pid}.tmp`;
  await fs.writeFile(temporary,JSON.stringify(item.metadata,null,2)+'\n');
  await fs.rename(temporary,item.file);
 }
 const report={scope:'Applied to local metadata after browser verification of six original GLBs, exact role properties and failure recovery. Former variant files remain available for rollback.',
  duplicateGlbBytesExcluded:parsed.duplicateGlbBytes,
  maps:updates.map(({file,metadata,oldModel,oldModelSha256,backup})=>({file,spec:metadata.gravelWebp,oldModel,oldModelSha256,backup}))};
 await fs.writeFile('reports/REGIONAL_GRAVEL_WEBP_IMAGE_ALIAS_APPLIED_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({maps:updates.length,duplicateGlbBytesExcluded:report.duplicateGlbBytesExcluded}));
 process.exit(0);
}

const source=await fs.readFile(original);
assert.equal(sha(source),pngSha);
assert(source.equals(await fs.readFile(`public/assets/map-render-v1/${pngSha}.png`)));
await fs.mkdir(root,{recursive:true});
const webp=path.join(root,'gravel-road.webp');
execFileSync('cwebp',['-quiet','-lossless','-exact','-m','6',original,'-o',webp]);
execFileSync('python3',['-c',`
import sys
from PIL import Image
with Image.open(sys.argv[1]) as source, Image.open(sys.argv[2]) as candidate:
    assert source.size == candidate.size == (1254, 1254)
    assert source.convert('RGBA').tobytes() == candidate.convert('RGBA').tobytes()
`,original,webp]);
const candidate=await fs.readFile(webp),imageSha=sha(candidate),uri=`${imageSha}.webp`;
assert(candidate.length<source.length);
const rows=[];
for(const [region,places] of placesByRegion){
 for(const place of places){
  const meta=JSON.parse(await fs.readFile(`public/assets/${region}/${place}.json`,'utf8'));
  const map=await readGlb('public'+meta.glb),g=map.json;
  const roadName=region==='rwanda'?'RW path':'RU path';
  const road=g.materials.find(material=>material.name===roadName);
  const slot=road.pbrMetallicRoughness.baseColorTexture.index;
  const originalTexture=g.textures[slot];
  assert(!originalTexture.extensions?.EXT_texture_webp&&!originalTexture.extensions?.KHR_texture_basisu);
  assert.equal(g.images[originalTexture.source].uri,`${pngSha}.png`);
  const json=structuredClone(g);
  const image=json.images.push({uri,mimeType:'image/webp'})-1;
  const texture=json.textures[slot];
  texture.extensions={...texture.extensions,EXT_texture_webp:{source:image}};
  if(!json.extensionsUsed?.includes('EXT_texture_webp'))json.extensionsUsed=[...(json.extensionsUsed??[]),'EXT_texture_webp'];
  const file=path.join(root,`${region}-${place}.glb`);
  await writeGlb(file,json,map.binary);
  const ready=await readGlb(file);
  assert(ready.binary.equals(map.binary));
  assert.equal(ready.json.images[image].uri,uri);
  assert.equal(ready.json.textures[slot].extensions.EXT_texture_webp.source,image);
  assert.equal(ready.json.textures[slot].source,originalTexture.source);
  for(const field of ['nodes','meshes','materials','samplers','accessors','bufferViews','buffers'])assert.deepEqual(ready.json[field],g[field]);
  const options={maxIssues:1000,externalResourceFunction:resource=>resource===uri?Promise.resolve(candidate):
   fs.readFile(path.join('public',path.posix.dirname(meta.glb),resource))};
  const [baseline,staged]=await Promise.all([map,ready].map(asset=>validator.validateBytes(asset.bytes,options)));
  assert.equal(staged.issues.numErrors,0,JSON.stringify(staged.issues.messages.filter(message=>message.severity===0)));
  assert(staged.issues.numWarnings<=baseline.issues.numWarnings,JSON.stringify(staged.issues.messages.filter(message=>message.severity===1)));
  const sha256=sha(ready.bytes),sourceSha256=sha(map.bytes);
  const url=`/assets/map-render-v1/${region}-${place}-gravel-webp-${sha256.slice(0,12)}.glb`;
  const runtimeSpec={sourceUrl:meta.glb,sourceSha256,url,sha256,textureUrl:`/assets/map-render-v1/${uri}`,textureSha256:imageSha};
  rows.push({place,region,source:meta.glb,sourceSha256,file,sha256,slot,warnings:staged.issues.numWarnings,runtimeSpec});
 }
}
const report={scope:'Local WebP delivery candidates for the six active map GLBs. Only the gravel albedo image binding changes; decoded pixels and geometry are exact. Requires GLB fallback and browser verification before activation.',
 originalBytes:source.length,originalSha256:pngSha,candidateBytes:candidate.length,candidateSha256:imageSha,
 textureUrl:`/assets/map-render-v1/${uri}`,file:webp,pixelsExact:true,rows};
await fs.writeFile(candidateReport,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({maps:rows.length,before:source.length,after:candidate.length,saved:source.length-candidate.length,pixelsExact:true}));

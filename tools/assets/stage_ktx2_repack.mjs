import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const args=process.argv.slice(2).map(arg=>arg==='--myeongdong'?'--place=myeongdong':arg);
const placeFiles=new Map([
 ['myeongdong','assets/life/myeongdong.json'],
 ['sg_rainforest','assets/singapore/rainforest.json'],
]);
const placeArgs=args.filter(arg=>arg.startsWith('--place='));
const selectedPlaces=new Set(placeArgs.map(arg=>arg.slice('--place='.length)));
for(const place of selectedPlaces)assert(placeFiles.has(place),`Unsupported place: ${place}`);
const [build,transcodeReport,out,...additionalReports]=args.filter(arg=>!arg.startsWith('--place='));
assert(build&&transcodeReport&&out,'Usage: stage_ktx2_repack.mjs BUILD TRANSCODE_REPORT OUTPUT [MORE_REPORTS] [--place=myeongdong|sg_rainforest]');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=file=>fs.readFile(file);
const parsed=async file=>JSON.parse(await read(file));
const save=async(file,data)=>{
 const target=path.join(out,file);
 await fs.mkdir(path.dirname(target),{recursive:true});
 await fs.writeFile(target,data);
};
const writeJson=(file,value)=>save(file,JSON.stringify(value,null,2)+'\n');
const reportPaths=[transcodeReport,...additionalReports];
const rows=(await Promise.all(reportPaths.map(parsed))).flatMap(report=>report.rows);
const profilesPath='src/life/ktx2Sizes.generated.json';
const profiles=await parsed(profilesPath),byOldName=new Map();
for(const row of rows){
 const originalName=row.sourceSha256+'.ktx2',candidateName=row.sha256+'.ktx2';
 assert(!byOldName.has(originalName),originalName);
 assert.deepEqual(row.targets.map(target=>target.label),['ASTC 4x4','BC7','RGBA8 fallback']);
 const imageProfile=profiles[originalName];
 assert(imageProfile,originalName);
 for(const target of row.targets)assert.deepEqual([target.mips[0].width,target.mips[0].height],[imageProfile.width,imageProfile.height]);
 profiles[candidateName]=imageProfile;
 byOldName.set(originalName,row);
}
const used=new Set();
async function stageImage(oldTexture){
 const originalName=path.posix.basename(oldTexture),entry=byOldName.get(originalName);
 assert(entry,oldTexture);
 const [original,replacement]=await Promise.all([read(path.join(build,oldTexture.slice(1))),read(entry.file)]);
 assert.equal(hash(original),entry.sourceSha256);
 assert.equal(hash(replacement),entry.sha256);
 const newTexture=path.posix.join(path.posix.dirname(oldTexture),entry.sha256+'.ktx2');
 await save('public'+newTexture,replacement);used.add(originalName);
 return {oldTexture,newTexture,sha256:entry.sha256,savedBytes:original.length-replacement.length};
}
const result=[];
async function stageModel(kind,metadata,metadataPath,singapore=false){
 const modelUrl=singapore?metadata.url:metadata.glb,originalSha=singapore?metadata.sha256:metadata.contentSha256;
 const sourceModel=await read(path.join(build,modelUrl.slice(1)));
 assert.equal(hash(sourceModel),originalSha);
 assert.equal(sourceModel.readUInt32LE(0),0x46546c67);
 const jsonEnd=20+sourceModel.readUInt32LE(12);
 const chunk=sourceModel.subarray(20,jsonEnd).toString('utf8'),expected=JSON.parse(chunk);
 const modelTextures=[...new Set(expected.images.map(image=>image.uri).filter(uri=>byOldName.has(uri)))];
 if(!modelTextures.length)return metadata;
 const folders=path.posix.dirname(modelUrl),changes=[];
 let newText=chunk;
 for(const name of modelTextures){
  const change=await stageImage(path.posix.join(folders,name));
  changes.push(change);
  for(const image of expected.images)if(image.uri===name)image.uri=path.posix.basename(change.newTexture);
  newText=newText.replaceAll(JSON.stringify(name),JSON.stringify(path.posix.basename(change.newTexture)));
 }
 const newChunk=Buffer.from(newText);
 assert.equal(newChunk.length,jsonEnd-20);
 assert.deepEqual(JSON.parse(newText),expected,'Only image URIs may change');
 const renamed=Buffer.concat([sourceModel.subarray(0,20),newChunk,sourceModel.subarray(jsonEnd)]);
 const modelSha256=hash(renamed);
 const newModel=modelUrl.replace(/-[a-f0-9]{12}[.]glb$/,`-${modelSha256.slice(0,12)}.glb`);
 assert.notEqual(newModel,modelUrl);
 const originalFallback=metadata.ktx2.originalPackedPath;
 assert(originalFallback.startsWith('public/assets/'),originalFallback);
 const sourceArchive=await read(path.join(build,originalFallback.slice('public/'.length))).catch(error=>{
  // Myeongdong ships fallback images inside the active GLB's bindings.
  // Its unconverted GLB is retained locally for reproducibility.
  if(error.code!=='ENOENT'||kind!=='myeongdong')throw error;
  return read(originalFallback);
 });
 assert.equal(hash(sourceArchive),metadata.ktx2.sourceSha256);
 for(const change of changes)assert(metadata.sharedTextures.includes(change.oldTexture));
 const replacement=new Map(changes.map(change=>[change.oldTexture,change.newTexture]));
 const updated={...metadata,sharedTextures:metadata.sharedTextures.map(url=>replacement.get(url)??url)};
 if(singapore){updated.url=newModel;updated.sha256=modelSha256;updated.bytes=renamed.length;}
 else{updated.glb=newModel;updated.contentSha256=modelSha256;}
 if(kind==='giza'){
  const spec=metadata.khufuTextureLod;
  assert.equal(spec.sourceUrl,modelUrl);
  const full=changes.find(change=>change.oldTexture===spec.fullUrl);
  const far=byOldName.has(path.posix.basename(spec.textureUrl))?await stageImage(spec.textureUrl):null;
  for(const [url,digest] of [[spec.textureUrl,spec.textureSha256],[spec.originalUrl,spec.originalSha256]]){
   assert.equal(hash(await read(path.join(build,url.slice(1)))),digest);
  }
  updated.khufuTextureLod={...spec,sourceUrl:newModel,sourceSha256:modelSha256,
   fullUrl:full?.newTexture??spec.fullUrl,fullSha256:full?.sha256??spec.fullSha256,
   textureUrl:far?.newTexture??spec.textureUrl,textureSha256:far?.sha256??spec.textureSha256};
  if(far)changes.push(far);
 }
 await save('public'+newModel,renamed);
 const primary=changes[0];
 result.push({kind,metadataPath,sourceModel:modelUrl,newModel,modelSha256,oldTexture:primary.oldTexture,newTexture:primary.newTexture,
  originalFallback,savedBytes:changes.reduce((total,change)=>total+change.savedBytes,0),textures:changes});
 return updated;
}
const giza='public/assets/egypt/giza.json';
await writeJson(giza,await stageModel('giza',await parsed(path.join(build,'assets/egypt/giza.json')),giza));
for(const place of selectedPlaces){
 const metadataPath=placeFiles.get(place);
 const file='public/'+metadataPath;
 const before=await parsed(path.join(build,metadataPath));
 const after=await stageModel(place,before,file);
 if(after!==before)await writeJson(file,after);
}
for(const [kind,file] of [['avatar','src/life/playerAvatarRender.generated.json'],['avatar-first-person','src/life/playerAvatarFirstPersonRender.generated.json']]){
 const before=await parsed(file),after=await stageModel(kind,before,file);
 if(after!==before)await writeJson(file,after);
}
if(reportPaths.length>1){
 const file='public/assets/singapore/models/manifest.json',before=await parsed(path.join(build,'assets/singapore/models/manifest.json'));
 for(const kind of ['buttress-tree','rain-tree','merlion'])before[kind]=await stageModel(kind,before[kind],file,true);
 await writeJson(file,before);
}
assert.equal(used.size,byOldName.size,'Some verified textures are unreferenced');
await writeJson(profilesPath,profiles);
const report={scope:'Offline deployment overlay. Only GLB image URIs, size profiles and associated content-addressed references change. Main project files are untouched.',source:transcodeReport,sources:reportPaths,output:out,result};
await writeJson('overlay.json',report);
console.log(JSON.stringify(report));

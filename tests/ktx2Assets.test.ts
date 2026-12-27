import {it,expect} from 'vitest';import {readFileSync,existsSync} from 'node:fs';import {createHash} from 'node:crypto';
import validator from 'gltf-validator';
import {missing} from './localSources';
// The heavy originals behind these conversions are not part of this repository; the files the game loads are all checked.
const reports=['tests/fixtures/reports/KTX2_MAPS_2026_12_02.json','tests/fixtures/reports/NEW_MAP_OSM_KTX2_2026_12_03.json'].map(f=>JSON.parse(readFileSync(f,'utf8')));
const report={models:reports.flatMap(r=>r.models),textures:reports.flatMap(r=>r.textures)};
type Repack={place:string;sourceModel:string;newModel:string;modelSha256:string;textures:{oldTexture:string;newTexture:string;sha256:string}[]};
const repacks:Repack[]=JSON.parse(readFileSync('tests/fixtures/reports/MAP_KTX2_MAP_REPACK_APPLIED_2026_12_04.json','utf8')).maps;
const modelRepacks=new Map(repacks.map(item=>[item.place,item]));
const textureRepacks=new Map(repacks.flatMap(item=>item.textures.map(texture=>[texture.oldTexture,texture] as const)));
const publishedModels=report.models.map(model=>{
 const repack=modelRepacks.get(model.place);
 if(!repack)return model;
 expect(model.url).toBe(repack.sourceModel);
 return {...model,url:repack.newModel,sha256:repack.modelSha256};
});
const readModel=(url:string)=>{
 const bytes=readFileSync('public'+url),end=20+bytes.readUInt32LE(12);
 return {bytes,json:JSON.parse(bytes.subarray(20,end).toString()),tail:bytes.subarray(end)};
};
it('keeps every applied place and country model manifest on the validated derivative',()=>{
 expect(publishedModels.map(model=>model.place).sort()).toEqual(['myeongdong','sg_rainforest','eg_giza','rw_kigali','rw_musanze','rw_kinigi','ru_tiksi_town','ru_tiksi_station','ru_tiksi_tundra'].sort());
 for(const model of publishedModels){
  const [country,id]=model.place.startsWith('rw_')?['rwanda',model.place.slice(3)]:model.place.startsWith('ru_')?['russia',model.place.slice(3)]:model.place.startsWith('sg_')?['singapore',model.place.slice(3)]:model.place.startsWith('eg_')?['egypt',model.place.slice(3)]:['life',model.place];
  const meta=JSON.parse(readFileSync(`public/assets/${country}/${id}.json`,'utf8'));expect(meta.glb).toBe(model.url);expect(meta.contentSha256).toBe(model.sha256);expect(meta.ktx2.sourceSha256).toBe(model.sourceSha256);
  if(existsSync(model.source))expect(createHash('sha256').update(readFileSync(model.source)).digest('hex')).toBe(model.sourceSha256);
  if(country==='rwanda'||country==='russia'){const entry=JSON.parse(readFileSync(`public/assets/${country}/models/manifest.json`,'utf8')).models[id];expect(entry.url).toBe(model.url);expect(entry.sha256).toBe(model.sha256);}
 }
});
it('preserves original texture sources and validates every current KTX2 header/mip/color space',()=>{
 for(const model of publishedModels){
  const {bytes,json:g}=readModel(model.url);expect(createHash('sha256').update(bytes).digest('hex')).toBe(model.sha256);
  for(const item of model.converted){const texture=g.textures[item.texture];expect(texture.extensions.KHR_texture_basisu.source).toBe(item.compressedImage);expect(texture.extensions?.EXT_texture_webp?.source??texture.source).toBe(item.originalImage);}
 }
 const replacements=report.textures.flatMap(texture=>{
  const repack=textureRepacks.get(texture.url);
  return repack?[{...texture,url:repack.newTexture,sha256:repack.sha256}]:[];
 });
 expect(replacements).toHaveLength(textureRepacks.size);
 for(const texture of [...report.textures,...replacements]){
  if(textureRepacks.has(texture.url)&&!existsSync('public'+texture.url))continue;
  const b=readFileSync('public'+texture.url);expect(createHash('sha256').update(b).digest('hex')).toBe(texture.sha256);expect(b.subarray(0,12).toString('hex')).toBe('ab4b5458203230bb0d0a1a0a');
  expect(b.readUInt32LE(20)).toBe(texture.width);expect(b.readUInt32LE(24)).toBe(texture.height);expect(b.readUInt32LE(40)).toBe(texture.mipLevels);expect(b[b.readUInt32LE(48)+14]).toBe(texture.space==='srgb'?2:1);
 }
},30000);
it.skipIf(missing(...repacks.map(repack=>'public'+repack.sourceModel)))('preserves the base GLB bytes and only changes verified compressed image references in repacks',()=>{
 for(const repack of repacks){
  const before=readModel(repack.sourceModel),after=readModel(repack.newModel);
  const names=new Map(repack.textures.map(texture=>[texture.oldTexture.split('/').at(-1),texture.newTexture.split('/').at(-1)]));
  for(const image of before.json.images)if(names.has(image.uri))image.uri=names.get(image.uri);
  expect(after.json).toEqual(before.json);
  expect(after.tail.equals(before.tail)).toBe(true);
 }
});
it('has no core GLB errors or warnings beyond the pinned validator’s unsupported KTX2 images',async()=>{
 for(const model of publishedModels){
  const bytes=readFileSync('public'+model.url),indices=new Set(model.converted.map((t:{compressedImage:number})=>t.compressedImage));
  const result=await validator.validateBytes(new Uint8Array(bytes),{maxIssues:1000,externalResourceFunction:async(uri:string)=>new Uint8Array(readFileSync('public/assets/map-render-v1/'+uri))});
  expect(result.issues.numErrors).toBe(0);
  const unexpected=result.issues.messages.filter(m=>m.severity===1&&!(['VALUE_NOT_IN_LIST','IMAGE_UNRECOGNIZED_FORMAT'].includes(m.code)&&indices.has(Number(m.pointer?.match(/^\/images\/(\d+)/)?.[1]))));
  expect(unexpected).toEqual([]);
 }
},30000);

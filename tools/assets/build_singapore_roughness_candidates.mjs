import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const codec=process.argv[2]??'etc1s-2k';
assert(['etc1s-2k','etc1s-1k','uastc-1k'].includes(codec));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const input=JSON.parse(await fs.readFile('reports/SINGAPORE_ROUGHNESS_LOD_FEASIBILITY_2026_12_03.json','utf8'));
assert.equal(input.complete,true,'Run the full Singapore texture comparison before staging variants');
const manifest=JSON.parse(await fs.readFile('public/assets/singapore/models/manifest.json','utf8'));
const root=`output/map-optimization/singapore-roughness-lod/${codec}`;
await fs.mkdir(root,{recursive:true});
const assets={},records=[];
for(const row of input.rows){
 const entry=manifest[row.slug],candidate=row.variants.find(variant=>variant.name===codec);
 assert.equal(entry.url,row.model);
 const source=await readGlb('public'+entry.url);
 assert.equal(hash(source.bytes),row.modelSha256);
 assert.equal(hash(await fs.readFile('public'+row.source)),row.sourceSha256);
 const bytes=await fs.readFile(candidate.file);
 assert.equal(hash(bytes),candidate.sha256);
 if(bytes.length>=row.sourceBytes)continue;
 const uri=`${candidate.sha256}.ktx2`;
 const textureUrl=path.posix.join(path.posix.dirname(entry.url),uri);
 const json=structuredClone(source.json);
 const image=json.images.push({uri,mimeType:'image/ktx2'})-1;
 for(const index of row.textureIndices){
  const texture=json.textures[index];
  assert(!texture.extensions?.KHR_texture_basisu);
  const originalImage=json.images[texture.extensions?.EXT_texture_webp?.source??texture.source];
  assert.equal(path.posix.join(path.posix.dirname(entry.url),originalImage.uri),row.source);
  texture.extensions={...texture.extensions,KHR_texture_basisu:{source:image}};
 }
 assert(json.extensionsUsed.includes('KHR_texture_basisu'));
 const staged=path.join(root,`${row.slug}.glb`);
 await writeGlb(staged,json,source.binary);
 const generated=await readGlb(staged);
 assert(generated.binary.equals(source.binary));
 for(const field of ['nodes','meshes','materials','accessors','bufferViews','samplers'])assert.deepEqual(generated.json[field],source.json[field]);
 assert.deepEqual(generated.json.images.slice(0,-1),source.json.images);
 for(const [index,texture] of generated.json.textures.entries()){
  if(row.textureIndices.includes(index)){
   assert.equal(texture.extensions.KHR_texture_basisu.source,image);
   delete texture.extensions.KHR_texture_basisu;
   if(!Object.keys(texture.extensions).length)delete texture.extensions;
  }
  assert.deepEqual(texture,source.json.textures[index]);
 }
 const sha256=hash(generated.bytes);
 const url=path.posix.join(path.posix.dirname(entry.url),`custom-sg-${row.slug}-roughness-${sha256.slice(0,12)}.glb`);
 const format=codec.startsWith('etc1s')?'etc1s':'uastc';
 manifest[row.slug]={...entry,url,bytes:generated.bytes.length,sha256,sharedTextures:[...entry.sharedTextures,textureUrl],
  textureProfiles:{...entry.textureProfiles,[textureUrl]:{width:candidate.size,height:candidate.size,codec:format}}};
 assets[url]=path.resolve(staged);assets[textureUrl]=path.resolve(candidate.file);
 records.push({slug:row.slug,url,textureUrl,textureIndices:row.textureIndices,source:row.source,
  sourceBytes:row.sourceBytes,bytes:bytes.length,textureSha256:candidate.sha256,sha256,size:candidate.size});
}
const report={scope:'Local texture-only trial manifest layered over the active Singapore normal-compression models. Color, normal, geometry, and the source fallback are retained.',
 codec,manifest,assets,records};
await fs.writeFile(path.join(root,'candidate.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({codec,models:records.length,before:records.reduce((sum,row)=>sum+row.sourceBytes,0),after:records.reduce((sum,row)=>sum+row.bytes,0)}));

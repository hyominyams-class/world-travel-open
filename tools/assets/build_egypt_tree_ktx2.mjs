/** Stage texture-only derivatives of existing Egyptian geometry LODs. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {ktx2MipSubset} from './ktx2_mip_subset.mjs';
import {execFileSync} from 'node:child_process';
import validator from 'gltf-validator';

const props=process.argv.includes('--giza-props');
const codecName=process.argv.find(arg=>arg.startsWith('--codec='))?.slice('--codec='.length)??(props?'uastc':'etc1s');
const lower=process.argv.includes('--lower-mip');
assert(props?['uastc','etc1s'].includes(codecName):codecName==='etc1s');
assert(!lower||props&&codecName==='uastc','Lower mips were prepared from the Giza props UASTC tier');
const tier=lower?`${codecName}-1k`:codecName;
const root=props?'output/map-optimization/giza-prop-textures':'output/map-optimization/egypt-tree-textures';
const input=JSON.parse(await fs.readFile(props?'reports/GIZA_PROP_TEXTURE_CODECS_2026_12_04.json':'reports/EGYPT_TREE_TEXTURE_CODECS_2026_12_03.json'));
const digest=data=>createHash('sha256').update(data).digest('hex');
const report={scope:'sRGB albedo alternatives. Geometry, original image mappings, and scalar texture roles preserved.',codec:codecName,models:[],textures:[]};
const build=path.join(root,props?`candidate-${tier}`:'candidate');
const publish=process.argv.includes('--publish');
assert(!props||!publish,'Review Giza prop candidates before updating runtime assets');
const manifest={};
const sizesPath='src/life/ktx2Sizes.generated.json';
const sizes=JSON.parse(await fs.readFile(sizesPath));
await fs.mkdir(build,{recursive:true});
for(const entry of input.rows){
 const codec=entry.candidates.find(candidate=>candidate.codec===codecName);
 assert(codec?.mipLevels===12);
 const full=await fs.readFile(codec.file);
 assert.equal(digest(full),codec.sha256);
 assert.equal(digest(await fs.readFile(entry.source)),entry.sourceSha256);
 const subset=lower?ktx2MipSubset(full,1):undefined;
 if(subset)assert.deepEqual([subset.width,subset.height,subset.levels,subset.transfer],[1024,1024,11,2]);
 const bytes=subset?.bytes??full;
 const textureSha256=digest(bytes),ktx2Name=textureSha256+'.ktx2';
 const localTexture=path.join(build,ktx2Name);
 await fs.writeFile(localTexture,bytes);
 if(subset)execFileSync('basisu',['-validate',localTexture],{stdio:'pipe',maxBuffer:4*1024*1024});
 const textureUrl=`/assets/egypt/${props?'props-v1':'models'}/textures/${ktx2Name}`;
 if(publish){await fs.writeFile('public'+textureUrl,bytes);sizes[ktx2Name]={width:2048,height:2048,codec:'etc1s'};}
 report.textures.push({slug:entry.slug,original:entry.source,originalBytes:entry.sourceBytes,codec:codecName,file:localTexture,
  sha256:textureSha256,bytes:bytes.length,levels:subset?.levels??codec.mipLevels,width:subset?.width??2048,
  ...(subset?{fullSha256:codec.sha256,retainedEncodedMipsMatch:true}:{})});
 for(const [file,expected] of Object.entries(entry.models)){
  const source=await readGlb(file);
  assert.equal(digest(source.bytes),expected);
  const json=structuredClone(source.json);
  const [material]=json.materials;
  assert.equal(material.alphaMode??'OPAQUE','OPAQUE');
  const index=material.pbrMetallicRoughness.baseColorTexture.index;
  const texture=json.textures[index];
  const original=json.images[texture.extensions.EXT_texture_webp.source];
  assert.equal(path.join(path.dirname(file),original.uri),entry.source);
  const image=json.images.push({name:original.name,uri:`textures/${ktx2Name}`,mimeType:'image/ktx2'})-1;
  texture.extensions.KHR_texture_basisu={source:image};
  json.extensionsUsed=[...new Set([...json.extensionsUsed,'KHR_texture_basisu'])];
  const output=path.join(build,`${path.basename(file,'.glb')}-${tier}.glb`);
  await writeGlb(output,json,source.binary);
  const packed=await readGlb(output);
  assert(packed.binary.equals(source.binary));
  for(const key of ['nodes','meshes','materials','samplers','accessors','bufferViews','scenes']){
   assert.deepEqual(packed.json[key],source.json[key]);
  }
  assert.deepEqual(packed.json.images.slice(0,-1),source.json.images);
  const unchanged=structuredClone(packed.json.textures);
  delete unchanged[index].extensions.KHR_texture_basisu;
  assert.deepEqual(unchanged,source.json.textures);
  const sha256=digest(packed.bytes);
  if(props){
   const validation=await validator.validateBytes(packed.bytes,{
    externalResourceFunction:uri=>uri===`textures/${ktx2Name}`?Promise.resolve(bytes):fs.readFile(path.resolve(path.dirname(file),uri)),
   });
   assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages.filter(message=>message.severity===0)));
  }
  const url=`/assets/egypt/${props?'props-v1':'models'}/${path.basename(file,'.glb')}-${tier}-${sha256.slice(0,12)}.glb`;
  if(publish){
   await fs.copyFile(output,'public'+url);
   manifest[file.slice('public'.length)]={url,sha256,sourceSha256:expected,textureUrl,textureSha256:codec.sha256,
    originalTextureUrl:entry.source.slice('public'.length),originalTextureSha256:entry.sourceSha256};
  }
  report.models.push({slug:entry.slug,source:file,sourceSha256:expected,file:output,sha256,ktx2Name,...(publish||props?{url,textureUrl}:{})});
 }
}
assert.equal(report.models.length,6);
if(publish){
 await fs.writeFile(sizesPath,JSON.stringify(sizes,null,2)+'\n');
 await fs.writeFile('src/travel/egypt/treeTextures.generated.json',JSON.stringify(manifest,null,2)+'\n');
}
const reportFile=props?`reports/GIZA_PROP_TEXTURE_${tier.toUpperCase().replace('-','_')}_CANDIDATE_2026_12_04.json`:'reports/EGYPT_TREE_KTX2_CANDIDATE_2026_12_03.json';
await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({models:report.models.length,textures:report.textures.length}));

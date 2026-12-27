/** Reuse the already encoded lower Khufu mip levels without transcoding them. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {ktx2MipSubset} from './ktx2_mip_subset.mjs';

const dir='output/map-optimization/khufu-texture-lod';
const metaPath='public/assets/egypt/giza.json';
const initialMeta=await fs.readFile(metaPath,'utf8');
const meta=JSON.parse(initialMeta);
const model=await fs.readFile('public'+meta.glb);
const gltf=JSON.parse(model.subarray(20,20+model.readUInt32LE(12)));
const material=gltf.materials.find(material=>material.name==='EG Meshy Khufu limestone');
assert(material?.pbrMetallicRoughness?.baseColorTexture);
const texture=gltf.textures[material.pbrMetallicRoughness.baseColorTexture.index];
const fullUri=gltf.images[texture.extensions.KHR_texture_basisu.source].uri;
const originalUri=gltf.images[texture.extensions.EXT_texture_webp.source].uri;
const assetRoot=path.posix.dirname(meta.glb);
const fullUrl=path.posix.join(assetRoot,fullUri),originalUrl=path.posix.join(assetRoot,originalUri);
const full=await fs.readFile('public'+fullUrl);
const hash=data=>createHash('sha256').update(data).digest('hex');
const {bytes:candidate,width,height,levels:mips,transfer}=ktx2MipSubset(full,1);
assert.deepEqual([width,height,mips,transfer],[2048,2048,12,2],'Expected the 4K sRGB authored source');
assert(candidate.length<full.length*.35);
await fs.mkdir(dir,{recursive:true});
const file=path.join(dir,'khufu-2k.ktx2');
await fs.writeFile(file,candidate);
const candidateName=`${hash(candidate)}.ktx2`;
const packed=await readGlb('public'+meta.glb);
const variantJson=structuredClone(gltf),imageIndex=texture.extensions.KHR_texture_basisu.source;
variantJson.images[imageIndex].uri=candidateName;
const variantFile=path.join(dir,'giza-khufu-2k.glb');
await writeGlb(variantFile,variantJson,packed.binary);
const variant=await readGlb(variantFile);
assert(variant.binary.equals(packed.binary));
const reverted=structuredClone(variant.json);reverted.images[imageIndex].uri=fullUri;
assert.deepEqual(reverted,gltf,'Only the Khufu texture URI may change');
const verified=process.argv.includes('--validate');
const publishAlias=process.argv.includes('--publish-image-alias');
const center=meta.khufuMeshy?.targetCentre;
assert(Array.isArray(center)&&center.length===3&&center.every(Number.isFinite));
if(verified)execFileSync('basisu',['-validate',file],{stdio:'pipe',maxBuffer:4*1024*1024});
const report={scope:'From the active Giza Khufu albedo. The 12 original lower mips are byte-identical.',
 model:meta.glb,modelSha256:hash(model),originalUrl,originalSha256:hash(await fs.readFile('public'+originalUrl)),
 fullUrl,fullSha256:hash(full),fullBytes:full.length,file,sha256:hash(candidate),bytes:candidate.length,
 variantFile,variantSha256:hash(variant.bytes),candidateUrl:path.posix.join(assetRoot,candidateName),
 originalSize:4096,size:2048,mips,verified};
const variantUrl=path.posix.join(assetRoot,`egypt-giza-khufu-2k-${report.variantSha256.slice(0,12)}.glb`);
report.runtimeSpec={sourceUrl:meta.glb,sourceSha256:report.modelSha256,url:variantUrl,sha256:report.variantSha256,
 textureUrl:report.candidateUrl,textureSha256:report.sha256,fullUrl,fullSha256:report.fullSha256,originalUrl,originalSha256:report.originalSha256,center};
if(process.argv.includes('--publish')||publishAlias){
 assert(verified,'Validate the candidate before publishing');
 const visual=JSON.parse(await fs.readFile('reports/KHUFU_TEXTURE_LOD_BROWSER_2026_12_03.json'));
 assert.equal(visual.sourceSha256,report.modelSha256);
 assert.equal(visual.candidateSha256,report.sha256);
 assert.equal(visual.errors.length,0);
 assert.deepEqual(visual.rows.map(row=>row.texture.size.width),[4096,2048,4096]);
 const evidence=publishAlias?'KHUFU_TEXTURE_LOD_IMAGE_ALIAS':'KHUFU_TEXTURE_LOD_ADAPTIVE';
 const adaptive=JSON.parse(await fs.readFile(`reports/${evidence}_2026_12_03.json`));
 assert.equal(adaptive.candidateSha256,report.sha256);
 assert.equal(adaptive.sourceSha256,report.modelSha256);
 assert.equal(adaptive.passed,true,'Verify approach, zoom, return and photo before activation');
 assert.equal(await fs.readFile(metaPath,'utf8'),initialMeta,'Giza metadata changed during generation');
 assert.equal(hash(await fs.readFile('public'+meta.glb)),report.modelSha256,'Giza model changed during generation');
 await fs.copyFile(file,'public'+report.candidateUrl);
 const sizesPath='src/life/ktx2Sizes.generated.json';
 const sizes=JSON.parse(await fs.readFile(sizesPath));
 sizes[candidateName]={width:2048,height:2048};
 await fs.writeFile(sizesPath,JSON.stringify(sizes,null,2)+'\n');
 const runtime={...report.runtimeSpec};
 if(publishAlias){
  runtime.strategy='image-alias';
  delete runtime.url;delete runtime.sha256;
 }else await fs.copyFile(variantFile,'public'+variantUrl);
 meta.khufuTextureLod=runtime;
 const temporary=`${metaPath}.${process.pid}.tmp`;
 await fs.writeFile(temporary,JSON.stringify(meta,null,2)+'\n');
 await fs.rename(temporary,metaPath);
 report.publishedUrl=runtime.url??meta.glb;
}
await fs.writeFile('reports/KHUFU_TEXTURE_LOD_BUILD_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

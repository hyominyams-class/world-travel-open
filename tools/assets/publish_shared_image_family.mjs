/** Publish a validated exact-image-deduplication family in place, with rollback copies. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const folder=path.resolve(process.argv[2]);
const manifest=JSON.parse(await fs.readFile(path.join(folder,'manifest.json'),'utf8'));
assert(['scenery','staff','namsan'].includes(manifest.family));
const backup=path.join('assets-src/runtime-originals',`${manifest.family}-shared-images-${manifest.family==='namsan'?'2026-09-30':'2026-09-25'}`);
await fs.mkdir(backup,{recursive:true});
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
for(const asset of manifest.assets){
  const candidate=await fs.readFile(asset.candidate);assert.equal(hash(candidate),asset.sha256);
  const target=path.resolve(asset.source),original=path.join(backup,path.basename(target));
  try { await fs.access(original); }
  catch { await fs.copyFile(target,original); }
  await fs.writeFile(target,candidate);
}
for(const image of manifest.sharedImages){
  const source=path.join(folder,image.name),bytes=await fs.readFile(source);
  assert.equal(bytes.length,image.bytes);
  assert(hash(bytes).startsWith(image.name.match(/shared-([a-f0-9]+)/)?.[1]??'missing'));
  await fs.writeFile(path.join(manifest.sourceDir,image.name),bytes);
}
if(manifest.family==='namsan'){
  const commonDir='public/assets/scenery-kit-v1';
  for(const image of manifest.sharedImages){
    const bytes=await fs.readFile(path.join(folder,image.name));
    const target=path.join(commonDir,image.name);
    try{assert.equal(hash(await fs.readFile(target)),hash(bytes));}catch{await fs.writeFile(target,bytes);}
    await fs.unlink(path.join(manifest.sourceDir,image.name)).catch(()=>{});
  }
  for(const asset of manifest.assets){
    // Keep model and shared-image URIs in one directory: portable glTF without
    // parent traversal or absolute-URI warnings, and no duplicated texture.
    const glb=await readGlb(asset.candidate);
    await writeGlb(path.join(commonDir,`namsan-${path.basename(asset.source)}`),glb.json,glb.binary);
    await fs.unlink(asset.source);
  }
  for(const name of ['golden-ginkgo-lod.glb','copper-maple-lod.glb']){
    const source=path.join(manifest.sourceDir,name);
    try{await fs.copyFile(source,path.join(commonDir,`namsan-${name}`));await fs.unlink(source);}catch{}
  }
  for(const file of ['public/assets/life/namsan.json','public/assets/life/namsan-autumn-v1/namsan.json']){
    const meta=JSON.parse(await fs.readFile(file,'utf8'));
    meta.sharedTextures=manifest.sharedImages.map(image=>`/assets/scenery-kit-v1/${image.name}`);
    meta.sceneryAssets={'fan-leaf-tree':'/assets/scenery-kit-v1/namsan-golden-ginkgo.glb','multi-stem-tree':'/assets/scenery-kit-v1/namsan-copper-maple.glb'};
    meta.sceneryLods={'fan-leaf-tree':'/assets/scenery-kit-v1/namsan-golden-ginkgo-lod.glb','multi-stem-tree':'/assets/scenery-kit-v1/namsan-copper-maple-lod.glb'};
    await fs.writeFile(file,JSON.stringify(meta,null,2)+'\n');
  }
}
console.log(JSON.stringify({family:manifest.family,assets:manifest.assets.length,
  sharedImages:manifest.sharedImages.length,netSavedBytes:manifest.netSavedBytes,backup}));

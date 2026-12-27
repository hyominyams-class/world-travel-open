/** Publish the validated cityhall texture-deduplication candidate. The previous
 * hashed GLBs remain in public for direct A/B and rollback. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const candidate=path.resolve(process.argv[2]??'output/perf-candidates/cityhall-shared-normal');
const manifest=JSON.parse(await fs.readFile(path.join(candidate,'manifest.json'),'utf8'));
const metaFile='public/assets/life/cityhall.json';
const backupDir='assets-src/runtime-originals/cityhall-shared-normal';
const backup=path.join(backupDir,'cityhall.json');
await fs.mkdir(backupDir,{recursive:true});
try { await fs.access(backup); }
catch { await fs.copyFile(metaFile,backup); }
const meta=JSON.parse(await fs.readFile(metaFile,'utf8'));
const replacements=new Map();
for(const asset of manifest.assets){
  const bytes=await fs.readFile(asset.candidate);
  const sha=crypto.createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha,asset.sha256);
  const name=path.basename(asset.url,'.glb')+`-shared-${sha.slice(0,12)}.glb`;
  const url='/assets/life/architecture/'+name;
  await fs.writeFile('public'+url,bytes);
  replacements.set(asset.url,url);
}
const sharedUrl='/assets/life/architecture/'+manifest.sharedTexture;
const shared=await fs.readFile(path.join(candidate,manifest.sharedTexture));
assert.equal(crypto.createHash('sha256').update(shared).digest('hex'),manifest.sharedSha256);
await fs.writeFile('public'+sharedUrl,shared);
const oldBase=meta.glb;
meta.glb=replacements.get(meta.glb)??meta.glb;
for(const asset of meta.architectureAssets)asset.url=replacements.get(asset.url)??asset.url;
assert.notEqual(meta.glb,oldBase);
assert.equal(meta.architectureAssets.filter(asset=>asset.url.includes('-shared-')).length,14);
meta.sharedAssets=[...new Set([...(meta.sharedAssets??[]),sharedUrl])];
await fs.writeFile(metaFile,JSON.stringify(meta,null,2)+'\n');
console.log(JSON.stringify({updated:metaFile,originalBackup:backup,glbs:replacements.size,
  sharedTexture:sharedUrl,netSavedBytes:manifest.totalSavedBytes}));

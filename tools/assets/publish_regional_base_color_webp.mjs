/** Promote a regional WebP overlay after the real game loader's recovery test. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const [overlay,browserReport,resultFile]=process.argv.slice(2);
assert(resultFile,'Usage: node tools/assets/publish_regional_base_color_webp.mjs OVERLAY BROWSER_REPORT RESULT');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=async file=>JSON.parse(await readFile(file));
const proposal=await read(join(overlay,'overlay.json')),browser=await read(browserReport);
const fixture=await read(browser.fixturePath);
assert.deepEqual(proposal.buildId,fixture.baseBuildId);
assert.deepEqual(proposal.maps,fixture.maps);
assert.deepEqual(proposal.images,fixture.images);
assert.deepEqual(browser.buildId,fixture.buildId);
assert(!browser.sleepInterrupted&&!browser.powerChanged);
assert.deepEqual(browser.rows.filter(row=>row.mode==='webp').map(row=>row.place),proposal.maps.map(map=>map.place));
for(const mode of ['fallback','recovered']){
 assert.deepEqual(browser.rows.filter(row=>row.mode===mode).map(row=>row.place),['rw_kinigi','ru_tiksi_tundra']);
}
for(const {file,sha256} of fixture.patched)assert.equal(sha(await readFile(file)),sha256,file);

const updates=[];
for(const {place,metadata,slots} of proposal.maps){
 const path=join('public',metadata),before=await readFile(path),current=JSON.parse(before);
 const staged=await read(join(overlay,path)),spec=staged.regionalBaseColorWebp;
 assert.equal(current.id,place);
 assert.equal(current.glb,spec.sourceUrl);
 assert.equal(sha(await readFile('public'+current.glb)),spec.sourceSha256);
 assert.equal(spec.slots.length,slots);
 const actual=browser.rows.find(row=>row.place===place&&row.mode==='webp');
 assert.equal(actual.model,current.glb);
 for(const slot of spec.slots){
  assert(proposal.images.includes(slot.textureUrl));
  assert.equal(sha(await readFile(`public/assets/map-render-v1/${slot.sourceSha256}.png`)),slot.sourceSha256);
  const loaded=actual.slots.find(item=>item.name===slot.materialName);
  assert(loaded?.ready);
  assert.equal(new URL(loaded.url,'https://local.invalid').pathname,slot.textureUrl);
 }
 current.regionalBaseColorWebp=spec;
 updates.push({place,path,before,next:Buffer.from(JSON.stringify(current,null,2)+'\n'),slots});
}
for(const url of proposal.images){
 const match=url.match(/^\/assets\/map-render-v1\/([a-f0-9]{64})\.webp$/);
 assert(match);
 const path='public'+url,bytes=await readFile(join(overlay,path));
 assert.equal(sha(bytes),match[1]);
 try{await writeFile(path,bytes,{flag:'wx'});}
 catch(error){if(error.code!=='EEXIST')throw error;assert((await readFile(path)).equals(bytes),path);}
}
for(const row of updates)assert((await readFile(row.path)).equals(row.before),row.path);
for(const {path,next} of updates){
 const temp=`${path}.${process.pid}.tmp`;
 await writeFile(temp,next,{flag:'wx'});await rename(temp,path);
}
await writeFile(resultFile,JSON.stringify({
 scope:'Local product manifests select the verified lossless WebP textures through the original GLBs. PNG sources remain the recovery path.',
 overlay,browserReport,baseBuildId:proposal.buildId,validatedBuildId:browser.buildId,images:proposal.images,
 maps:updates.map(({place,path,before,next,slots})=>({place,path,slots,beforeSha256:sha(before),afterSha256:sha(next)})),
},null,2)+'\n');
console.log(JSON.stringify({maps:updates.length,images:proposal.images.length,slots:updates.reduce((n,row)=>n+row.slots,0)}));

/** Promote only the Cityhall GLBs proven by both browser and package reports. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,rename,writeFile} from 'node:fs/promises';

const [candidateReport,packageReport,browserReport,resultFile]=process.argv.slice(2);
assert(resultFile,'Usage: node tools/assets/publish_cityhall_district_shared_streams.mjs CANDIDATES PACKAGE BROWSER REPORT');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=async file=>JSON.parse(await readFile(file));
const [candidates,pack,browser]=await Promise.all([candidateReport,packageReport,browserReport].map(read));
assert.deepEqual(candidates.buildId,pack.buildId);
assert.deepEqual(candidates.buildId,browser.buildId);
assert.equal(browser.candidateReport,candidateReport);
assert(!browser.powerChanged&&!browser.sleepInterrupted);
assert.deepEqual(browser.rows.map(row=>row.variant),['original','candidate']);
assert.deepEqual(browser.rows[0].officeGeometry,browser.rows[1].officeGeometry);
assert.deepEqual(browser.rows[0].views,browser.rows[1].views);
assert.equal(browser.rows[1].requestCount,candidates.candidates.length);
assert.equal(pack.responses.length,candidates.candidates.length);
const metadataPath='public/assets/life/cityhall.json';
const metadataBytes=await readFile(metadataPath),metadata=JSON.parse(metadataBytes);
const updates=[];
for(const row of candidates.candidates){
 const {assetId,source,candidate}=row;
 const asset=metadata.architectureAssets.find(item=>item.id===assetId);
 const route=pack.responses.find(item=>item.assetId===assetId);
 assert.equal(asset?.url,source.url);
 assert.equal(sha(await readFile('public'+source.url)),source.sha256);
 assert.equal(route?.sha256,candidate.sha256);
 assert(new RegExp(`^/assets/life/architecture/[A-Za-z0-9._-]+-${candidate.sha256.slice(0,12)}\\.glb$`).test(route.url));
 const bytes=await readFile(candidate.file);
 assert.equal(bytes.length,route.bytes);
 assert.equal(sha(bytes),route.sha256);
 assert(browser.rows[1].officeGeometry.some(item=>item.id===assetId&&item.levels.length===3));
 updates.push({assetId,previousUrl:asset.url,url:route.url,sha256:route.sha256,bytes});
 asset.url=route.url;
 asset.sha256=route.sha256;
}
// Write immutable assets first. Existing content-addressed files must match.
for(const update of updates){
 const path='public'+update.url;
 try{await writeFile(path,update.bytes,{flag:'wx'});}
 catch(error){
  if(error.code!=='EEXIST')throw error;
  assert((await readFile(path)).equals(update.bytes),path);
 }
}
assert((await readFile(metadataPath)).equals(metadataBytes),'Cityhall metadata changed during the asset update');
const next=Buffer.from(JSON.stringify(metadata,null,2)+'\n'),temp=`${metadataPath}.${process.pid}.tmp`;
await writeFile(temp,next,{flag:'wx'});await rename(temp,metadataPath);
await writeFile(resultFile,JSON.stringify({
 scope:'Applied locally to the Cityhall map metadata after actual browser and local Worker verification. Original source binaries are retained in the workspace.',
 baseBuildId:candidates.buildId,candidateReport,packageReport,browserReport,metadata:metadataPath,
 metadataBeforeSha256:sha(metadataBytes),metadataAfterSha256:sha(next),
 updates:updates.map(({bytes,...row})=>({...row,bytes:bytes.length})),
},null,2)+'\n');
console.log(JSON.stringify({applied:updates.length,metadata:metadataPath}));

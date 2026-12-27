/** Stage six map manifests and their four verified textures without duplicating GLBs. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const [build,reportFile,out]=process.argv.slice(2);
assert(out,'Usage: stage_regional_base_color_webp.mjs BUILD IMAGE_REPORT OUTPUT');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report=JSON.parse(await readFile(reportFile));
const buildId={assets:sha(await readFile(join(build,'asset-manifest.json'))),index:sha(await readFile(join(build,'index.html')))};
assert.deepEqual(buildId,report.buildId);
const stage=async(file,bytes)=>{
 const target=join(out,'public',file);
 await mkdir(dirname(target),{recursive:true});
 await writeFile(target,bytes);
};
for(const row of report.rows){
 assert.equal(sha(await readFile(join(build,row.sourceUrl.slice(1)))),row.sourceSha256);
 const bytes=await readFile(row.file);
 assert.equal(sha(bytes),row.candidateSha256);
 await stage(row.candidateUrl.slice(1),bytes);
}
const maps=[];
for(const binding of report.bindings){
 const [id,place]=binding.place.split(/_(.+)/),country={rw:'rwanda',ru:'russia'}[id];
 assert(country&&place);
 const file=`assets/${country}/${place}.json`;
 const original=JSON.parse(await readFile(join(build,file))),metadata=structuredClone(original);
 assert.equal(metadata.glb,binding.model);
 assert.equal(sha(await readFile(join(build,binding.model.slice(1)))),binding.modelSha256);
 const slots=binding.slots.map(slot=>{
  const row=report.rows.find(row=>row.candidateUrl===slot.webpUrl&&row.sourceUrl===slot.sourceUrl);
  assert(row,slot.materialName);
  return {materialName:slot.materialName,sourceSha256:row.sourceSha256,textureUrl:row.candidateUrl};
 });
 metadata.regionalBaseColorWebp={sourceUrl:binding.model,sourceSha256:binding.modelSha256,slots};
 await stage(file,JSON.stringify(metadata,null,2)+'\n');
 maps.push({place:binding.place,metadata:file,slots:slots.length});
}
await writeFile(join(out,'overlay.json'),JSON.stringify({buildId,reportFile,maps,images:report.rows.map(row=>row.candidateUrl)},null,2)+'\n');
console.log(JSON.stringify({maps:maps.length,slots:maps.reduce((sum,map)=>sum+map.slots,0),images:report.rows.length}));

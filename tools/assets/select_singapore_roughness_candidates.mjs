import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const root='output/map-optimization/singapore-roughness-lod';
const json=async path=>JSON.parse(await readFile(path));
const hash=content=>createHash('sha256').update(content).digest('hex');
const [low,full,wet,dry,original]=await Promise.all([
 json(join(root,'etc1s-1k/candidate.json')),json(join(root,'etc1s-2k/candidate.json')),
 json('reports/SINGAPORE_ROUGHNESS_WET_PIXELS_2026_12_04.json'),json('reports/SINGAPORE_ROUGHNESS_LOD_PIXELS_2026_12_04.json'),
 json('public/assets/singapore/models/manifest.json'),
]);
const detailWet=wet.rows.find(row=>row.view==='merlion-detail'),detailDry=dry.rows.find(row=>row.view==='merlion-detail');
const rainforest=wet.rows.find(row=>row.view==='sg_rainforest');
assert(detailWet.controlStableFraction>.95&&detailDry.controlStableFraction>.95);
assert.equal(detailWet.options['1k'].stableAbove32,0);
assert.equal(detailDry.options['1k'].stableAbove32,0);
assert(rainforest.options['1k'].stableAbove8>rainforest.options['2k'].stableAbove8);

const manifest=structuredClone(original),assets={},records=[];
for(const fullRecord of full.records){
 const slug=fullRecord.slug,useLower=slug==='merlion';
 const tier=useLower?low:full;
 const record=tier.records.find(item=>item.slug===slug),entry=tier.manifest[slug];
 const {url,textureUrl}=record;
 assert.equal(entry.url,url);
 assert.equal(entry.sha256,record.sha256);
 assert.equal(entry.ktx2.originalPackedPath,original[slug].ktx2.originalPackedPath);
 for(const [resource,expected] of [[url,record.sha256],[textureUrl,record.textureSha256]]){
  const file=tier.assets[resource];
  assert.equal(hash(await readFile(file)),expected,resource);
  assets[resource]=file;
 }
 manifest[slug]=entry;
 records.push({...record,tier:tier.codec});
}
assert.equal(records.length,6);
const output=join(root,'preferred');
await mkdir(output,{recursive:true});
const result={
 scope:'Local mixed-resolution roughness/metallic trial. 1K Merlion uses the stable dry and wet close-view evidence. Other models use the tested 2K ETC1S path. The mixed manifest awaits its own browser and fallback checks.',
 codec:'preferred',manifest,assets,records,
 totalOriginalBytes:records.reduce((sum,row)=>sum+row.sourceBytes,0),
 totalCandidateBytes:records.reduce((sum,row)=>sum+row.bytes,0),
 evidence:{wet:'reports/SINGAPORE_ROUGHNESS_WET_PIXELS_2026_12_04.json',dry:'reports/SINGAPORE_ROUGHNESS_LOD_PIXELS_2026_12_04.json'},
};
await writeFile(join(output,'candidate.json'),JSON.stringify(result,null,2)+'\n');
await writeFile('reports/SINGAPORE_ROUGHNESS_SELECTION_2026_12_04.json',JSON.stringify({
 scope:result.scope,evidence:result.evidence,records,totalOriginalBytes:result.totalOriginalBytes,totalCandidateBytes:result.totalCandidateBytes,
},null,2)+'\n');
console.log(JSON.stringify({models:records.map(({slug,size})=>({slug,size})),before:result.totalOriginalBytes,after:result.totalCandidateBytes}));

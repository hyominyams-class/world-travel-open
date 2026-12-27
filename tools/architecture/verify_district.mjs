import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {readGlb}from'./glb_geometry.mjs';
const results=[];
for(const place of ['cityhall','apartment','myeongdong']){
 const p=`public/assets/life/${place}.json`,before=JSON.parse(await fs.readFile('output/architecture-b4/restore/'+p)),after=JSON.parse(await fs.readFile(p));
 const strip=x=>Object.fromEntries(Object.entries(x).filter(([k])=>!['glb','architectureAssets'].includes(k)));assert.deepEqual(strip(after),strip(before),place+' navigation/save anchors');
 const changes=JSON.parse(await fs.readFile('output/architecture-b4/context-changes.json')).find(r=>r.place===place);
 const source=await readGlb(changes.source),final=await readGlb('public'+after.glb);
 assert(final.binary.subarray(0,source.binary.length).equals(source.binary));
 for(let i=0;i<source.json.meshes.length;i++)for(let j=0;j<source.json.meshes[i].primitives.length;j++)assert.deepEqual(source.json.meshes[i].primitives[j].attributes,final.json.meshes[i].primitives[j].attributes);
 results.push({place,anchors:'unchanged',renderAttributes:'unchanged',sourceBinary:'preserved',architectureAssets:after.architectureAssets.length});
}
await fs.writeFile('output/architecture-b4/preservation.json',JSON.stringify(results,null,2)+'\n');console.log(results);

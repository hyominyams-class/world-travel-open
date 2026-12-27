// Validate the candidate before replacing the running city's asset.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';
const root=new URL('../../',import.meta.url);
const candidate=await fs.readFile(new URL('output/facade-v1/cityhall-facade.glb',root));
const baseline=await fs.readFile(new URL('output/facade-v1/cityhall-before.glb',root));
const parse=b=>JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
const next=parse(candidate),prev=parse(baseline);
const issues=await validator.validateBytes(new Uint8Array(candidate),{uri:'cityhall-facade.glb',maxIssues:100});
assert.equal(issues.issues.numErrors,0,'Invalid glTF candidate');
const changed=/GEN_20_(OldHall|LibraryWindows|LibraryStoneFrames|LibraryMullions|RusticatedBase|Entry)_/;
const nodeSignature=(g,node)=>{
  const m=g.meshes?.[node.mesh];
  return {translation:node.translation,rotation:node.rotation,scale:node.scale,primitives:m?.primitives.map(p=>{
    const a=g.accessors[p.attributes.POSITION];
    return {count:a.count,min:a.min?.map(n=>Math.round(n*1000)/1000),max:a.max?.map(n=>Math.round(n*1000)/1000)};
  })};
};
let preserved=0;const mismatches=[];
for(const node of prev.nodes??[]){
  if(node.mesh===undefined||changed.test(node.name))continue;
  const n=next.nodes.find(n=>n.name===node.name);
  if(!n||JSON.stringify(nodeSignature(next,n))!==JSON.stringify(nodeSignature(prev,node)))mismatches.push(node.name);
  else preserved++;
}
const facade=next.nodes.filter(n=>n.name?.startsWith('LibraryFacade_'));
assert(facade.length>8,'Facade material batches missing');
assert(!next.nodes.some(n=>changed.test(n.name)),'Legacy opaque facade remains');
const triangles=g=>g.meshes.reduce((sum,m)=>sum+m.primitives.reduce((s,p)=>s+(p.indices!==undefined?g.accessors[p.indices].count:g.accessors[p.attributes.POSITION].count)/3,0),0);
const report={errors:issues.issues.numErrors,warnings:issues.issues.numWarnings,issues:issues.issues.messages,preservedUnrelatedMeshes:preserved,unrelatedMeshMismatches:mismatches,facadeBatches:facade.length,beforeBytes:baseline.length,afterBytes:candidate.length,beforeTriangles:triangles(prev),afterTriangles:triangles(next),beforeMeshNodes:prev.nodes.filter(n=>n.mesh!==undefined).length,afterMeshNodes:next.nodes.filter(n=>n.mesh!==undefined).length};
await fs.writeFile(new URL('reports/LIBRARY_FACADE_VALIDATION.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
assert.equal(mismatches.length,0,'Unrelated geometry changed: inspect before integration');

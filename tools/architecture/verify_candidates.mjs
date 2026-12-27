import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readGlb,connectedComponents } from './glb_geometry.mjs';
const directory='output/architecture-quality-v1/candidates/';
const original=await readGlb('public/assets/life/cityhall.glb');
const context=await readGlb(directory+'cityhall-architecture-context.glb');
const ownership=JSON.parse(await fs.readFile(directory+'osm-way-223165014-ownership.json','utf8'));
assert(context.binary.subarray(0,original.binary.length).equals(original.binary),'Original attribute/image buffers changed');
assert.deepEqual(context.json.nodes,original.json.nodes,'Unrelated node transforms or hierarchy changed');
let checkedTriangles=0;
for(const node of original.json.nodes){
  if(node.mesh===undefined)continue;
  const before=original.json.meshes[node.mesh],after=context.json.meshes[node.mesh];
  for(let p=0;p<before.primitives.length;p++){
    assert.deepEqual(after.primitives[p].attributes,before.primitives[p].attributes);
    const indices=original.accessor(before.primitives[p].indices),removed=new Set();
    const selected=ownership.components.filter(c=>c.node===node.name);
    if(selected.length||node.name==='LibraryFacade_Facade recess'){
      const selectedIds=new Set(selected.map(c=>c.component));
      const components=connectedComponents(original.accessor(before.primitives[p].attributes.POSITION),indices);
      components.forEach((c,i)=>{if(selectedIds.has(i)||(node.name==='LibraryFacade_Facade recess'&&c.min[1]>4))for(const triangle of c.triangles)removed.add(triangle);});
    }
    const expected=[];for(let i=0;i<indices.length;i+=3)if(!removed.has(i))expected.push(indices[i],indices[i+1],indices[i+2]);
    assert.deepEqual(context.accessor(after.primitives[p].indices),expected,`Unexpected geometry change: ${node.name}`);
    checkedTriangles+=expected.length/3;
  }
}
const office=await readGlb(directory+'osm-way-223165014-office.glb');
const metadata=JSON.parse(await fs.readFile(directory+'osm-way-223165014-office.json','utf8'));
const expected=metadata.windows.filter(w=>w.lod===0).map(({lod,...w})=>w);
assert.equal(expected.length,552);assert.equal(new Set(expected.map(w=>w.id)).size,552);
for(const level of [1,2])assert.deepEqual(metadata.windows.filter(w=>w.lod===level).map(({lod,...w})=>w),expected,'LOD pattern or window location mismatch');
const actualWindows={0:0,1:0,2:0};
for(const node of office.json.nodes){
  if(node.mesh===undefined)continue;
  const level=Number(node.name.match(/_LOD(\d)/)?.[1]);
  if(node.name.endsWith('__ARCH dielectric glazing')&&level<2){
    // Includes one entrance glazing panel in addition to 552 authored windows.
    const p=office.json.meshes[node.mesh].primitives[0];actualWindows[level]+=connectedComponents(office.accessor(p.attributes.POSITION),office.accessor(p.indices)).length-1;
  }else if(node.name.includes('__ARCH far glazing')){
    const p=office.json.meshes[node.mesh].primitives[0];actualWindows[level]+=connectedComponents(office.accessor(p.attributes.POSITION),office.accessor(p.indices)).length;
  }
}
assert.deepEqual(actualWindows,{0:552,1:552,2:552});
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
await fs.writeFile(directory+'preservation-and-lod.json',JSON.stringify({checkedUnrelatedTriangles:checkedTriangles,originalRenderBuffersPreserved:true,
  nodeHierarchyPreserved:true,actualWindows,windowPatternsAcrossLods:'equal',sourceSha256:sha(original.bytes),contextSha256:sha(context.bytes),officeSha256:sha(office.bytes)},null,2)+'\n');
console.log({checkedTriangles,actualWindows,checks:'pass'});

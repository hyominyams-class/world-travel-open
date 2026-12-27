import fs from 'node:fs/promises';import assert from 'node:assert/strict';
import {readGlb,writeGlb,connectedComponents} from './glb_geometry.mjs';
const meta=JSON.parse(await fs.readFile('output/residential-v1/apartment-before.json','utf8'));
const s=await readGlb('public'+meta.glb),g=structuredClone(s.json);let bin=Buffer.from(s.binary);let removed=0;
for(const n of g.nodes){
 if(!n.name?.startsWith('Exterior_Residence')||n.mesh===undefined)continue;assert(!n.rotation&&!n.matrix&&!n.scale);
 const tr=n.translation??[0,0,0];
 for(const p of g.meshes[n.mesh].primitives){const pos=s.accessor(p.attributes.POSITION),idx=s.accessor(p.indices);const gone=new Set();
  for(const c of connectedComponents(pos,idx)){
   const lo=c.min.map((x,i)=>x+tr[i]),hi=c.max.map((x,i)=>x+tr[i]);
   if(lo[0]>=-15&&hi[0]<=-5&&lo[2]>=-26.5&&hi[2]<=-16.8&&lo[1]>=-5.8&&hi[1]<=12.3)for(const t of c.triangles)gone.add(t);
  }
  if(!gone.size)continue;const keep=[];for(let i=0;i<idx.length;i+=3)if(!gone.has(i))keep.push(...idx.slice(i,i+3));assert(keep.length>0);
  const bytes=Buffer.alloc(keep.length*4);keep.forEach((v,i)=>bytes.writeUInt32LE(v,i*4));const offset=bin.length;bin=Buffer.concat([bin,bytes]);const vi=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target:34963});p.indices=g.accessors.length;g.accessors.push({bufferView:vi,componentType:5125,count:keep.length,type:'SCALAR'});removed+=gone.size;
 }
}
assert(removed>0);g.buffers[0].byteLength=bin.length;await writeGlb('assets-src/blender/residential-v1/apartment-context.glb',g,bin);await fs.writeFile('output/residential-v1/home-removal.json',JSON.stringify({removedTriangles:removed,source:meta.glb,preservedBinaryPrefix:true},null,2));console.log({removed});

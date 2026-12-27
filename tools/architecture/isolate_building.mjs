// Remove only a verified building's components from the deployed shared batches.
// Original render buffers/attributes and all unrelated primitive indices survive.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { readGlb,writeGlb,connectedComponents } from './glb_geometry.mjs';
const root=path.resolve(import.meta.dirname,'../..');
const id=process.argv[2]??'osm-way-223165014';
const inventory=JSON.parse(await fs.readFile(path.join(root,'output/architecture-b0-2026-09-13/inventory.json'),'utf8'));
const building=inventory.contextBuildings.find(v=>v.id===id);if(!building)throw Error('Unknown building ID');
const source=path.join(root,'public/assets/life/cityhall.glb');
const glb=await readGlb(source),json=structuredClone(glb.json),chunks=[Buffer.from(glb.binary)];
let offset=glb.binary.length;
const records=[],removedComponents=[];
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const distance=(x,z)=>Math.min(...building.ringXZ.slice(1).map((b,i)=>{
  const a=building.ringXZ[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}));
const bounds=building.boundsXZ;
for(const node of json.nodes){
  if(!node.name?.startsWith('GEN_30_')||node.mesh===undefined)continue;
  if(node.matrix||node.translation||node.rotation||node.scale)throw Error('Explicit node transform mapping is required');
  const mesh=json.meshes[node.mesh];
  for(const primitive of mesh.primitives){
    const positions=glb.accessor(primitive.attributes.POSITION),indices=glb.accessor(primitive.indices);
    const components=connectedComponents(positions,indices),removed=new Set();
    for(const [componentIndex,g] of components.entries()){
      const contains=g.min[0]>=bounds[0]-.45&&g.max[0]<=bounds[1]+.45&&g.min[2]>=bounds[2]-.45&&g.max[2]<=bounds[3]+.45&&g.min[1]>=-.1&&g.max[1]<=building.heightM+.6;
      if(!contains)continue;
      const body=node.name.includes('OSM_Context');
      const boundaryError=Math.max(...[...g.vertices].map(i=>distance(positions[i*3],positions[i*3+2])));
      // Body footprint vertices, window corners, ribs and parapets all belong
      // within 45 cm of this exact authored footprint, not merely its AABB.
      if(boundaryError>.45)throw Error(`Ambiguous component ${node.name}:${componentIndex} (${boundaryError}m)`);
      if(body && (Math.abs(g.max[1]-building.heightM)>.01||Math.abs(g.min[1])>.01))throw Error('Height provenance does not match body');
      for(const t of g.triangles)removed.add(t);
      removedComponents.push({node:node.name,component:componentIndex,min:g.min,max:g.max,center:g.center,triangles:g.triangles.length,boundaryError});
    }
    if(!removed.size)continue;
    const retained=[];for(let i=0;i<indices.length;i+=3)if(!removed.has(i))retained.push(...indices.slice(i,i+3));
    if(!retained.length)throw Error('Refuse to erase a whole shared batch');
    const bytes=Buffer.alloc(retained.length*4);retained.forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
    const bufferView=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target:34963});
    const accessor=json.accessors.length;json.accessors.push({bufferView,componentType:5125,count:retained.length,type:'SCALAR',min:[Math.min(...retained.slice(0,1))],max:[0]});
    let min=Infinity,max=0;for(const v of retained){min=Math.min(min,v);max=Math.max(max,v);}json.accessors[accessor].min=[min];json.accessors[accessor].max=[max];
    const originalIndex=primitive.indices;primitive.indices=accessor;
    chunks.push(bytes);offset+=bytes.length;
    records.push({node:node.name,originalIndex,removedTriangles:removed.size,retainedTriangles:retained.length/3,
      retainedIndexSha256:digest(bytes),attributesUnchanged:JSON.stringify(primitive.attributes)===JSON.stringify(glb.json.meshes[node.mesh].primitives.find(p=>p.indices===originalIndex).attributes)});
  }
}
if(removedComponents.filter(g=>g.node.includes('OSM_Context')).length!==1)throw Error('Expected exactly one body ownership component');
if(!removedComponents.some(g=>g.node.includes('OfficeWindows')))throw Error('Missing window ownership');
json.buffers[0].byteLength=offset;
const out=path.join(root,'output/architecture-quality-v1/candidates');await fs.mkdir(out,{recursive:true});
const target=path.join(out,`${id}-context-without-target.glb`);
await writeGlb(target,json,Buffer.concat(chunks));
await fs.writeFile(path.join(out,`${id}-ownership.json`),JSON.stringify({id,source:path.relative(root,source),sourceSha256:digest(glb.bytes),
  candidate:path.relative(root,target),candidateSha256:digest(await fs.readFile(target)),building,records,components:removedComponents,
  originalBufferBytesPreserved:glb.binary.length,originalRenderAttributesPreserved:true},null,2)+'\n');
console.log(JSON.stringify({id,removedComponents:removedComponents.length,removedTriangles:records.reduce((s,r)=>s+r.removedTriangles,0),batches:records.length,target}));

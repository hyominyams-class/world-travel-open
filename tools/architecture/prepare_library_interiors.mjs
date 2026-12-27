import fs from 'node:fs/promises';
import path from 'node:path';
import { readGlb,writeGlb,connectedComponents } from './glb_geometry.mjs';
const root=path.resolve(import.meta.dirname,'../..'),out=path.join(root,'output/architecture-quality-v1/candidates');
const source=await readGlb(path.join(out,'osm-way-223165014-context-without-target.glb'));
const json=structuredClone(source.json);
const raw=JSON.parse(await fs.readFile(path.join(root,'data/processed/geo/cityhall/scene-input.json'),'utf8')).landmarks.library.rings[0];
const ring=raw.map(([x,y])=>[5+(x-5)*.78,-y]);
const node=json.nodes.find(n=>n.name==='LibraryFacade_Facade recess');
if(!node)throw Error('Library recess batch not found');
const primitive=json.meshes[node.mesh].primitives[0],positions=source.accessor(primitive.attributes.POSITION),indices=source.accessor(primitive.indices);
const removed=new Set(),windows=[];
for(const g of connectedComponents(positions,indices)){
  if(g.min[1]<4)continue; // Preserve door vestibules and the entrance.
  if(Math.abs(g.max[1]-g.min[1]-2.5)>.01)throw Error('Unexpected window recess height');
  const [x,y,z]=g.center;
  const edges=ring.slice(1).map((b,i)=>{
    const a=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(length*length)));
    const point=[a[0]+t*dx,a[1]+t*dz];return {edge:i,point,along:[dx/length,dz/length],u:t*length,distance:Math.hypot(x-point[0],z-point[1])};
  }).sort((a,b)=>a.distance-b.distance);
  const edge=edges[0];if(Math.abs(edge.distance-.58)>.03)throw Error('Window footprint correspondence failed');
  const out=[(edge.point[0]-x)/edge.distance,(edge.point[1]-z)/edge.distance];
  const coordinates=[...g.vertices].map(i=>positions[i*3]*edge.along[0]+positions[i*3+2]*edge.along[1]);
  windows.push({id:`library:e${edge.edge}:u${Math.round(edge.u*1000)}:y${Math.round(y*1000)}`,point:edge.point,along:edge.along,out,
    y,width:Math.max(...coordinates)-Math.min(...coordinates),height:2.5,edge:edge.edge});
  for(const t of g.triangles)removed.add(t);
}
if(windows.length!==207)throw Error(`Expected 207 windows, got ${windows.length}`);
const retained=[];for(let i=0;i<indices.length;i+=3)if(!removed.has(i))retained.push(...indices.slice(i,i+3));
const added=Buffer.alloc(retained.length*4);retained.forEach((v,i)=>added.writeUInt32LE(v,i*4));
const view=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:source.binary.length,byteLength:added.length,target:34963});
primitive.indices=json.accessors.length;json.accessors.push({bufferView:view,componentType:5125,count:retained.length,type:'SCALAR',min:[Math.min(...retained)],max:[Math.max(...retained)]});
json.buffers[0].byteLength=source.binary.length+added.length;
const palette=[[.60,.565,.49],[.625,.588,.51],[.582,.55,.478],[.610,.578,.505]];
const materials=[];
for(const m of json.materials){
  const before=structuredClone(m),p=m.pbrMetallicRoughness;
  if(m.name.startsWith('Facade limestone ')){
    p.baseColorFactor=[...palette[Number(m.name.at(-1))],1];p.roughnessFactor=.94;if(m.normalTexture)m.normalTexture.scale=.12;
  }else if(m.name==='Facade glazing'){
    p.baseColorFactor=[.47,.56,.57,.28];p.metallicFactor=0;p.roughnessFactor=.12;
  }else if(m.name==='Facade blind')p.baseColorFactor=[.49,.46,.38,1];
  if(JSON.stringify(m)!==JSON.stringify(before))materials.push({name:m.name,before,after:m});
}
await writeGlb(path.join(out,'cityhall-architecture-context.glb'),json,Buffer.concat([source.binary,added]));
await fs.writeFile(path.join(out,'library-window-specs.json'),JSON.stringify({windows,removedTriangles:removed.size,retainedVestibuleTriangles:retained.length/3,materials,
  note:'Existing openings, frames, stone geometry and door interiors retained. Deeper exterior-view rooms are authored representations, not a surveyed interior.'},null,2)+'\n');
console.log({windows:windows.length,removedTriangles:removed.size,retainedVestibuleTriangles:retained.length/3});

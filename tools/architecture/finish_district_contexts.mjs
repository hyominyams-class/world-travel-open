import fs from 'node:fs/promises';import assert from 'node:assert/strict';
import {readGlb,writeGlb,connectedComponents} from './glb_geometry.mjs';
const records=[];
for(const [place,source] of [['cityhall','output/architecture-b4/context.glb'],['apartment','public/assets/life/apartment-third-person.glb'],['myeongdong','public/assets/life/myeongdong.glb']]){
 const s=await readGlb(source),g=structuredClone(s.json);let bin=Buffer.from(s.binary);const removed=[];
 for(const n of g.nodes){if(n.mesh===undefined)continue;if(place==='cityhall'){
  if(n.name.startsWith('GEN_21_NewHallGlass')){removed.push({node:n.name,role:'replaced civic glass panels'});delete n.mesh;}continue;
 }
 const t=n.translation??[0,0,0];if(n.rotation||n.scale||n.matrix)continue;
 for(const p of g.meshes[n.mesh].primitives){const mat=g.materials[p.material].name;
  if(place==='apartment'&&!n.name.startsWith('Exterior_Residence'))continue;
  if(place==='myeongdong'&&!['ceramic','book2','wall','stone','oak','dark','window_glass'].includes(mat))continue;
  const pos=s.accessor(p.attributes.POSITION),idx=s.accessor(p.indices),remove=new Set();
  for(const c of connectedComponents(pos,idx)){
   const min=c.min.map((v,i)=>v+t[i]),max=c.max.map((v,i)=>v+t[i]),size=max.map((v,i)=>v-min[i]),center=max.map((v,i)=>(v+min[i])/2);
   let match=false;
   if(place==='apartment'){
    const first=min[0]>=-14.61&&max[0]<=-5.39&&min[1]>=-5.61&&max[1]<=11.81;
    match=first&&((mat==='ResidencePlaster'&&Math.abs(size[0]-9)<.01&&Math.abs(size[1]-17.4)<.01&&Math.abs(size[2]-8)<.01)||(['ResidenceRecess','ResidenceWindows'].includes(mat)&&center[2]>-18.05&&center[2]<-17.8)||(mat==='ResidenceStone'&&Math.abs(size[0]-9.1)<.01&&Math.abs(size[1]-1.4)<.01&&Math.abs(center[2]+17.95)<.02));
   }else {
    const shops=[[19.15,5.5,4.78,18],[14.3,4.2,5.18,9],[9.1,6.2,4.78,15]];
    const body=shops.some(([z,w,x,h])=>['wall','stone','oak'].includes(mat)&&Math.abs(center[0]-(x+3.52))<.02&&Math.abs(center[2]-z)<.02&&Math.abs(size[0]-7)<.02&&Math.abs(size[2]-(w-.1))<.02&&Math.abs(min[1]-3.25)<.02&&Math.abs(max[1]-h)<.02);
    const window=shops.some(([z,w,x,h])=>Math.abs(center[0]-(x-(mat==='window_glass'?.08:0)))<.02&&center[2]>=z-w/2&&center[2]<=z+w/2&&center[1]>4&&center[1]<h&&((mat==='dark'&&Math.abs(size[1]-1.65)<.02&&Math.abs(size[0]-.12)<.02)||(mat==='window_glass'&&Math.abs(size[1]-1.49)<.02&&Math.abs(size[0]-.018)<.01)));
    match=body||window||(center[0]>4.7&&center[0]<5.5&&center[2]>6&&center[2]<21.9&&Math.abs(size[1]-.4)<.01&&Math.abs(size[0]-.36)<.01&&Math.abs(center[1]-1)<.01);
   }
   if(match){for(const i of c.triangles)remove.add(i);removed.push({node:n.name,material:mat,min,max,triangles:c.triangles.length});}
  }
  if(!remove.size)continue;const keep=[];for(let i=0;i<idx.length;i+=3)if(!remove.has(i))keep.push(...idx.slice(i,i+3));assert(keep.length);const b=Buffer.alloc(keep.length*4);keep.forEach((v,i)=>b.writeUInt32LE(v,i*4));const view=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:b.length,target:34963});p.indices=g.accessors.length;g.accessors.push({bufferView:view,componentType:5125,count:keep.length,type:'SCALAR'});bin=Buffer.concat([bin,b]);
 }}
 if(place==='apartment'){assert.equal(removed.filter(r=>r.material==='ResidencePlaster').length,1);assert.equal(removed.filter(r=>r.material==='ResidenceWindows').length,18);assert.equal(removed.filter(r=>r.material==='ResidenceRecess').length,18);assert.equal(removed.filter(r=>r.material==='ResidenceStone').length,1);}
 if(place==='myeongdong')assert.equal(removed.length,56);
 const materials=[];
 for(const m of g.materials){const before=JSON.stringify(m),p=m.pbrMetallicRoughness;if(place==='cityhall'){
   if(/^waveGlass/.test(m.name)){p.metallicFactor=0;p.roughnessFactor=.17;p.baseColorFactor=[.15,.25,.28,1];}
   if(m.name==='officeStone'){p.baseColorFactor=[.52,.54,.51,1];p.metallicFactor=0;p.roughnessFactor=.82;}
   if(m.name==='officeDark'){p.baseColorFactor=[.25,.29,.30,1];p.metallicFactor=0;p.roughnessFactor=.73;}
   if(m.name==='windowCool'){p.baseColorFactor=[.14,.22,.25,1];p.metallicFactor=0;p.roughnessFactor=.22;}
   if(m.name==='windowWarm'){p.baseColorFactor=[.25,.28,.26,1];p.metallicFactor=0;p.roughnessFactor=.25;}
  }else if(place==='apartment'&&m.name==='ResidenceWindows'){p.metallicFactor=0;p.roughnessFactor=.18;}
  if(JSON.stringify(m)!==before)materials.push(m.name);
 }
 g.buffers[0].byteLength=bin.length;const target=`output/architecture-b4/${place}-context.glb`;await writeGlb(target,g,bin);records.push({place,source,target,removed,materials,originalBinaryPreserved:bin.subarray(0,s.binary.length).equals(s.binary)});
}
await fs.writeFile('output/architecture-b4/context-changes.json',JSON.stringify(records,null,2)+'\n');console.log(records.map(r=>({place:r.place,removed:r.removed.length})));

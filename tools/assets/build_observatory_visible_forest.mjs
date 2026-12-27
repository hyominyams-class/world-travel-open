import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
import validator from 'gltf-validator';
import {connectedComponents,readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const sourceUrl='/assets/life/seoul-north.glb';
const runtime=process.argv.includes('--runtime');
const simplify=runtime||process.argv.includes('--simplify');
const cameraBounds={min:[-64,-32,-64],max:[64,48,64]};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

/** Only certified closed convex crowns can omit far-side triangles. Other components keep all faces. */
function invisibleFaces(component,indices,position){
 const unique=new Map(), vertices=new Map(), edges=new Map(), discarded=[];
 for(const i of component.vertices){
  const p=position.slice(i*3,i*3+3),key=p.join(',');
  if(!unique.has(key))unique.set(key,unique.size);
  vertices.set(i,{id:unique.get(key),p});
 }
 if(unique.size<4||unique.size>128)return;
 const points=[...vertices.values()].map(v=>v.p);
 // All supported player cameras remain above the crown and outside its convex volume.
 if(component.max[1]>=cameraBounds.min[1])return;
 for(const offset of component.triangles){
  const v=[0,1,2].map(i=>vertices.get(indices[offset+i]));
  for(let i=0;i<3;i++){
   const a=v[i].id,b=v[(i+1)%3].id;
   const key=Math.min(a,b)*unique.size+Math.max(a,b);
   const edge=edges.get(key)??{count:0,winding:0};
   edge.count++;edge.winding+=a<b?1:-1;edges.set(key,edge);
  }
  const [a,b,c]=v.map(v=>v.p),n=cross(sub(b,a),sub(c,a));
  const length=Math.hypot(...n);if(length<1e-8)return;
  const tolerance=length*1e-6;
  // The outward oriented triangle must be a supporting plane, with the crown on the inner side.
  let inside=false;
  for(const point of points){const d=dot(n,sub(point,a));if(d>tolerance)return;if(d<-tolerance)inside=true;}
  if(!inside)return;
  const farthest=cameraBounds.max.map((max,i)=>n[i]>=0?max:cameraBounds.min[i]);
  if(dot(n,sub(farthest,a)) < -length*.01)discarded.push(offset);
 }
 if([...edges.values()].some(edge=>edge.count!==2||edge.winding!==0))return;
 return discarded;
}

await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const source=await readGlb('public'+sourceUrl),json=structuredClone(source.json);
assert.equal(json.bufferViews.length,json.accessors.length);
assert.equal(json.buffers.length,2);
const replacements=new Map(), report={sourceUrl,sourceSha256:sha(source.bytes),sourceBytes:source.bytes.length,cameraBounds,simplify,runtime,meshes:[]};
for(const [i,mesh] of json.meshes.entries()){
 if(!/^Forest[0-7]$/.test(mesh.name))continue;
 const node=json.nodes.find(node=>node.mesh===i);
 assert(node&&!node.matrix&&!node.translation&&!node.rotation&&!node.scale);
 assert.equal(mesh.primitives.length,1);
 const p=mesh.primitives[0];
 assert.equal(p.mode??4,4);
 assert.equal(json.materials[p.material].alphaMode??'OPAQUE','OPAQUE');
 const posId=p.attributes.POSITION,normId=p.attributes.NORMAL;
 assert.deepEqual(Object.keys(p.attributes).sort(),['NORMAL','POSITION']);
 const position=source.accessor(posId),normal=source.accessor(normId),indices=source.accessor(p.indices);
 const components=connectedComponents(position,indices);
 let certified=0;
 const remaining=[];
 const bands=[[250,.52],[400,.95],[600,1.2],[Infinity,1.65]].map(([distance,error])=>({distance,error,indices:[]}));
 if(simplify){
  for(const component of components){
   const band=bands.find(b=>Math.hypot(...component.center)<b.distance);
   for(const off of component.triangles)band.indices.push(indices[off],indices[off+1],indices[off+2]);
  }
  const xyz=Float32Array.from(position),norm=Float32Array.from(normal);
  for(const band of bands){
   if(!band.indices.length)continue;
   const [reduced,error]=MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(band.indices),xyz,3,norm,3,[.05,.05,.05],null,Math.floor(band.indices.length*.33/3)*3,band.error,['ErrorAbsolute','LockBorder']);
   band.errorAchieved=error;band.triangles=reduced.length/3;
   for(const index of reduced)remaining.push(index);
  }
  assert.equal(connectedComponents(position,remaining).length,components.length,'A tree crown was removed');
 }else{
  const visible=new Uint8Array(indices.length/3).fill(1);
  for(const component of components){
   const removed=invisibleFaces(component,indices,position);
   if(!removed)continue;
   certified++;
   for(const off of removed)visible[off/3]=0;
  }
  for(let t=0;t<visible.length;t++)if(visible[t])for(let j=0;j<3;j++)remaining.push(indices[t*3+j]);
 }
 const remap=new Map(),kept=[],positions=[],normals=[];
 if(!runtime)for(const v of remaining){
  if(!remap.has(v)){
   remap.set(v,remap.size);
   positions.push(...position.slice(v*3,v*3+3));normals.push(...normal.slice(v*3,v*3+3));
  }
  kept.push(remap.get(v));
 }
 const indexValues=runtime?indices.concat(remaining):kept;
 assert(indexValues.length>0&&indexValues.length%3===0);
 const targets=runtime?[[p.indices,indexValues]]:[[posId,positions],[normId,normals],[p.indices,indexValues]];
 for(const [id,values] of targets){
  const a=json.accessors[id];assert.equal(a.bufferView,id);assert(!a.byteOffset);
  const view=json.bufferViews[id],block=view.extensions.EXT_meshopt_compression;
  assert.equal(view.buffer,1);assert.equal(block.buffer,0);
  const isIndex=id===p.indices;
  const typed=isIndex?(a.componentType===5123?Uint16Array.from(values):Uint32Array.from(values)):Float32Array.from(values);
  if(isIndex)assert(values.every(value=>value<=(a.componentType===5123?65535:4294967295)));
  else assert.equal(a.componentType,5126);
  a.count=isIndex?indexValues.length:remap.size;
  view.byteLength=typed.byteLength;block.count=a.count;delete block.filter;
  if(id===posId){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let j=0;j<positions.length;j++){const c=j%3;a.min[c]=Math.min(a.min[c],positions[j]);a.max[c]=Math.max(a.max[c],positions[j]);}}
  const raw=new Uint8Array(typed.buffer);
  if(!isIndex){
   const filtered=MeshoptEncoder.encodeFilterExp(typed,a.count,block.byteStride,24,'Separate');
   const packed=MeshoptEncoder.encodeGltfBuffer(filtered,block.count,block.byteStride,block.mode);
   const decoded=new Uint8Array(raw.length);
   MeshoptDecoder.decodeGltfBuffer(decoded,block.count,block.byteStride,packed,block.mode,'EXPONENTIAL');
   if(Buffer.from(raw).equals(Buffer.from(decoded))){block.filter='EXPONENTIAL';replacements.set(id,Buffer.from(packed));continue;}
  }
  replacements.set(id,Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw,block.count,block.byteStride,block.mode)));
 }
 report.meshes.push({name:mesh.name,components:components.length,certified,sourceTriangles:indices.length/3,triangles:remaining.length/3, ...(simplify?{bands:bands.map(b=>({distance:b.distance,errorLimit:b.error,sourceTriangles:b.indices.length/3,triangles:b.triangles??0,errorAchieved:b.errorAchieved??0}))}:{})});
}
assert.equal(report.meshes.length,8);
let physical=0,logical=0;const chunks=[];
for(const [id,view] of json.bufferViews.entries()){
 const block=view.extensions.EXT_meshopt_compression;
 assert.equal(view.buffer,1);assert.equal(block.buffer,0);
 const old=source.json.bufferViews[id].extensions.EXT_meshopt_compression;
 const bytes=replacements.get(id)??source.binary.subarray(old.byteOffset,old.byteOffset+old.byteLength);
 const pad=(-physical)&3;chunks.push(Buffer.alloc(pad),bytes);physical+=pad;
 block.byteOffset=physical;block.byteLength=bytes.length;physical+=bytes.length;
 logical+=(4-logical%4)%4;view.byteOffset=logical;logical+=view.byteLength;
}
json.buffers[0].byteLength=physical;json.buffers[1].byteLength=logical;
const output='output/map-optimization/observatory-forest';await fs.mkdir(output,{recursive:true});
const temporary=`${output}/${runtime?"runtime":"candidate"}.glb`;await writeGlb(temporary,json,Buffer.concat(chunks));
const candidate=await readGlb(temporary);
for(let i=0;i<json.accessors.length;i++)if(!replacements.has(i))assert.deepEqual(candidate.accessor(i),source.accessor(i));
if(runtime)for(const mesh of json.meshes.filter(m=>/^Forest[0-7]$/.test(m.name))){
 const index=mesh.primitives[0].indices,original=source.accessor(index);
 assert.deepEqual(candidate.accessor(index).slice(0,original.length),original);
}
for(const field of ['materials','nodes','scenes','meshes'])assert.deepEqual(candidate.json[field],source.json[field]);
const validation=await validator.validateBytes(candidate.bytes,{maxIssues:100});
assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages));
assert.equal(validation.issues.numWarnings,0,JSON.stringify(validation.issues.messages));
report.sha256=sha(candidate.bytes);report.bytes=candidate.bytes.length;
report.url=`/assets/life/seoul-north-${runtime?"forest-ranges":simplify?"forest-lod":"visible"}-${report.sha256.slice(0,12)}.glb`;
if(process.argv.includes('--publish')){
 assert.equal(sha(await fs.readFile('public'+sourceUrl)),report.sourceSha256);
 assert(report.meshes.reduce((sum,m)=>sum+m.triangles,0)<report.meshes.reduce((sum,m)=>sum+m.sourceTriangles,0)*.8);
 await fs.copyFile(temporary,'public'+report.url);
 if(runtime){
  const metadata='public/assets/life/observatory.json';
  const spec=JSON.parse(await fs.readFile(metadata,'utf8'));
  assert.equal(spec.cityGlb,sourceUrl);
  spec.cityForestLod={sourceUrl,sourceSha256:report.sourceSha256,url:report.url,sha256:report.sha256,cameraBounds,
   parts:report.meshes.map(m=>({name:'seoul-north_'+m.name,originalIndices:m.sourceTriangles*3,reducedIndices:m.triangles*3}))};
  await fs.writeFile(metadata+'.tmp',JSON.stringify(spec,null,2)+'\n');
  await fs.rename(metadata+'.tmp',metadata);
 }
}
await fs.writeFile(runtime?'reports/OBSERVATORY_FOREST_LOD_RUNTIME_BUILD_2026_12_03.json':simplify?'reports/OBSERVATORY_FOREST_LOD_BUILD_2026_12_03.json':'reports/OBSERVATORY_FOREST_VISIBILITY_BUILD_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

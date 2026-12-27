/** Reconstruct lighter leaf strips from the authored Siwa vertex positions. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {connectedComponents,readGlb} from '../architecture/glb_geometry.mjs';
import {repackGlbIndices} from '../architecture/repack_glb_indices.mjs';

const metadataPath='public/assets/egypt/siwa.json';
const metadataBytes=await fs.readFile(metadataPath,'utf8');
const metadata=JSON.parse(metadataBytes);
const sourcePath=metadata.cropTopology?.sourcePath??'public'+metadata.glb;
const source=await readGlb(sourcePath);
const meshName='EG siwa scenery EG crop leaves';
const node=source.json.nodes.find(node=>node.name===meshName);
assert(node&&!node.translation&&!node.rotation&&!node.scale&&!node.matrix);
const [primitive]=source.json.meshes[node.mesh].primitives;
const position=source.accessor(primitive.attributes.POSITION);
const normal=source.accessor(primitive.attributes.NORMAL);
const indices=source.accessor(primitive.indices);
const point=index=>position.slice(index*3,index*3+3);
const key=index=>point(index).join(',');
const crops=connectedComponents(position,indices);
assert(crops.length===1152&&crops.every(plant=>plant.triangles.length===48),'Unexpected crop authoring topology');
const nondegenerate=[];
for(let offset=0;offset<indices.length;offset+=3){
 const vertices=indices.slice(offset,offset+3);
 if(new Set(vertices.map(key)).size===3)nondegenerate.push(...vertices);
}
assert.equal(nondegenerate.length/3,41472,'Unexpected crop end caps');
const lods=[
 {name:'three-segments',choices:[[0,1,2,4],[0,1,3,4],[0,2,3,4]]},
 {name:'two-segments',choices:[[0,1,4],[0,2,4],[0,3,4]]},
].map(lod=>({...lod,index:[],maxRimError:0,patterns:{}}));

function cross(a,b,c){
 const ab=b.map((value,i)=>value-a[i]),ac=c.map((value,i)=>value-a[i]);
 return [ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
}

function leafSections(plant){
 const groups=new Map();
 for(const index of plant.vertices){
  const id=key(index),part=groups.get(id)??{pos:point(index),indices:[],neighbours:new Set()};
  part.indices.push(index);groups.set(id,part);
 }
 const minimumY=Math.min(...Array.from(groups.values(),vertex=>vertex.pos[1]));
 const roots=[...groups.values()].filter(vertex=>vertex.pos[1]===minimumY);
 assert.equal(roots.length,1,'Each plant must have a single welded root');
 const origin=roots[0];
 for(const offset of plant.triangles){
  const triangle=indices.slice(offset,offset+3).map(index=>groups.get(key(index)));
  for(const a of triangle)for(const b of triangle)if(a!==b&&a!==origin&&b!==origin)a.neighbours.add(b);
 }
 const seen=new Set([origin]),leaves=[];
 for(const vertex of groups.values()){
  if(seen.has(vertex))continue;
  const blade=[vertex];seen.add(vertex);
  for(const section of blade)for(const next of section.neighbours)if(!seen.has(next)){seen.add(next);blade.push(next);}
  assert.equal(blade.length,7,'A leaf must have three interior pairs and one merged tip');
  const delta=(p,axis)=>p.pos[axis]-origin.pos[axis];
  const radius2=p=>delta(p,0)**2+delta(p,2)**2;
  const tip=blade.reduce((a,b)=>radius2(a)>radius2(b)?a:b);
  const r=Math.sqrt(radius2(tip));assert(r>0);
  const ux=delta(tip,0)/r,uz=delta(tip,2)/r;
  const along=p=>delta(p,0)*ux+delta(p,2)*uz;
  const across=p=>-delta(p,0)*uz+delta(p,2)*ux;
  blade.sort((a,b)=>along(a)-along(b));
  assert.equal(blade.at(-1),tip);
  const slices=[[origin,origin]];
  for(let i=0;i<6;i+=2){
   const pair=blade.slice(i,i+2).sort((a,b)=>across(a)-across(b));
   assert(Math.abs(along(pair[0])-along(pair[1]))<.0001&&across(pair[0])<across(pair[1]));
   slices.push(pair);
  }
  slices.push([tip,tip]);
  leaves.push({slices,along});
 }
 assert.equal(leaves.length,6,'A plant must retain its six authored leaves');
 return leaves;
}

function triangle(indicesOut,a,b,c){
 if(a===b||a===c||b===c)return;
 const direction=cross(a.pos,b.pos,c.pos);
 for(const vertex of [a,b,c]){
  const agreement=vertex=>normal[vertex*3]*direction[0]+normal[vertex*3+1]*direction[1]+normal[vertex*3+2]*direction[2];
  const aligned=vertex.indices.reduce((first,second)=>agreement(first)>=agreement(second)?first:second);
  assert(agreement(aligned)>0,'The new face must match the source leaf winding');
  indicesOut.push(aligned);
 }
}

function rimError(slices,along,keep){
 let largest=0;
 for(let i=1;i<keep.length;i++){
  const first=keep[i-1],last=keep[i],start=slices[first],end=slices[last];
  for(let omitted=first+1;omitted<last;omitted++)for(let side=0;side<2;side++){
   const a=start[side],b=end[side],c=slices[omitted][side];
   const t=(along(c)-along(a))/(along(b)-along(a));
   const difference=c.pos.map((value,axis)=>value-(a.pos[axis]+(b.pos[axis]-a.pos[axis])*t));
   largest=Math.max(largest,Math.hypot(...difference));
  }
 }
 return largest;
}

for(const plant of crops)for(const {slices,along} of leafSections(plant))for(const lod of lods){
 const {keep,error}=lod.choices.map(keep=>({keep,error:rimError(slices,along,keep)})).reduce((a,b)=>a.error<=b.error?a:b);
 const pattern=keep.join('/');
 lod.patterns[pattern]=(lod.patterns[pattern]??0)+1;
 lod.maxRimError=Math.max(lod.maxRimError,error);
 for(let i=1;i<keep.length;i++){
  const start=slices[keep[i-1]],end=slices[keep[i]];
  triangle(lod.index,start[0],end[0],end[1]);
  triangle(lod.index,start[0],end[1],start[1]);
 }
}

const folder='output/map-optimization/siwa-crop-lod';
await fs.mkdir(folder,{recursive:true});
const digest=data=>createHash('sha256').update(data).digest('hex');
const report={scope:'Extracted active leaf strips, matching source roots and tips. Measured omitted rim displacement is a geometry estimate; visual and runtime checks are separate.',
  glb:sourcePath.slice('public'.length),sourceSha256:digest(source.bytes),mesh:meshName,plants:crops.length,leaves:crops.length*6,
  originalTriangles:indices.length/3,levels:[]};
for(const lod of [{name:'nondegenerate',index:nondegenerate,maxRimError:0},...lods]){
 const file=`${folder}/${lod.name}.indices`;
 const data=Buffer.alloc(lod.index.length*4);
 lod.index.forEach((v,i)=>data.writeUInt32LE(v,i*4));
 await fs.writeFile(file,data);
 report.levels.push({name:lod.name,patterns:lod.patterns,triangles:lod.index.length/3,bytes:data.length,file,sha256:digest(data),
  maxRimErrorM:lod.maxRimError,onePixelDistanceAt1080p82:lod.maxRimError*(540/Math.tan(.82/2))});
}

const publish=process.argv.includes('--publish-exact');
const packIndices=(file,indices)=>repackGlbIndices(source,sourcePath,new Map([[primitive.indices,indices]]),file);

const spatial=process.argv.includes('--pack-spatial');
const beds=process.argv.includes('--pack-beds');
if(publish||spatial||beds||process.argv.includes('--pack-exact')){
 const file=`${folder}/siwa-nondegenerate.glb`;
 report.exactCandidate=await packIndices(file,nondegenerate);
 if(metadata.contentSha256===report.exactCandidate.sha256)report.exactCandidate.publishedUrl=metadata.glb;
 if(publish){
  const visual=JSON.parse(await fs.readFile('reports/SIWA_CROP_LOD_BROWSER_2026_12_03.json'));
  assert.equal(visual.sourceSha256,report.sourceSha256);
  assert.equal(visual.exactIndicesSha256,report.levels[0].sha256);
  assert.equal(visual.comparisons.length,2);
  assert(visual.comparisons.every(view=>view.exactMatches&&view.restoredMatches),'Nondegenerate geometry has not matched both original views');
  assert.equal(await fs.readFile(metadataPath,'utf8'),metadataBytes,'Siwa metadata changed during generation');
  assert.equal(digest(await fs.readFile(sourcePath)),report.sourceSha256,'Siwa source changed during generation');
  const url=`/assets/egypt/siwa-nondegenerate-${report.exactCandidate.sha256.slice(0,12)}.glb`;
  await fs.copyFile(file,'public'+url);
  metadata.cropTopology={sourcePath,sourceSha256:report.sourceSha256,removedTriangles:report.originalTriangles-nondegenerate.length/3};
  metadata.glb=url;metadata.contentSha256=report.exactCandidate.sha256;
  const temp=`${metadataPath}.${process.pid}.tmp`;
  await fs.writeFile(temp,JSON.stringify(metadata,null,2)+'\n');
  await fs.rename(temp,metadataPath);
  report.exactCandidate.publishedUrl=url;
 }
}

async function packGroups(groups,name){
 const packed=nondegenerate.slice();
 const used=new Set();
 const ranges=groups.map(({id,plants,simplify})=>{
  const exact=[],coarse=[],far=[];
  for(const plantId of plants){
   assert(!used.has(plantId));used.add(plantId);
   for(const offset of crops[plantId].triangles){
    const vertices=indices.slice(offset,offset+3);
    if(new Set(vertices.map(key)).size===3)exact.push(...vertices);
   }
   if(simplify)for(const [i,value] of [coarse,far].entries()){
    const perPlant=lods[i].index.length/crops.length;
    assert(Number.isInteger(perPlant)&&perPlant%3===0);
    value.push(...lods[i].index.slice(plantId*perPlant,(plantId+1)*perPlant));
   }
  }
  assert.equal(exact.length,plants.length*36*3);
  if(simplify){assert.equal(coarse.length,plants.length*24*3);assert.equal(far.length,plants.length*12*3);}
  const span=(values,errorM)=>{
   const start=packed.length;for(const value of values)packed.push(value);
   return {start,count:values.length,errorM};
  };
  return {id,plants:plants.length,exact:span(exact,0),lods:simplify?[span(coarse,lods[0].maxRimError),span(far,lods[1].maxRimError)]:[]};
 });
 assert.equal(used.size,crops.length);
 assert.equal(ranges.reduce((count,cell)=>count+cell.exact.count,0),nondegenerate.length);
 const originalCounts=new Map();
 for(let i=0;i<nondegenerate.length;i+=3){
  const triple=nondegenerate.slice(i,i+3).join(',');originalCounts.set(triple,(originalCounts.get(triple)??0)+1);
 }
 for(const {exact} of ranges)for(let i=exact.start;i<exact.start+exact.count;i+=3){
  const triple=packed.slice(i,i+3).join(','),count=originalCounts.get(triple);
  assert(count>0,'An authored triangle was added or reordered inside its face');
  if(count===1)originalCounts.delete(triple);else originalCounts.set(triple,count-1);
 }
 assert.equal(originalCounts.size,0,'An authored face is missing from the spatial ranges');
 return {...await packIndices(`${folder}/${name}.glb`,packed),ranges,fullIndices:nondegenerate.length,
  fullGeometrySha256:report.exactCandidate.sha256};
}

if(spatial){
 const cells=new Map(),cellSize=32;
 for(const [plantId,plant] of crops.entries()){
  const id=[plant.center[0],plant.center[2]].map(value=>Math.floor(value/cellSize)).join(',');
  const cell=cells.get(id)??[];cell.push(plantId);cells.set(id,cell);
 }
 report.spatialCandidate={...await packGroups(Array.from(cells,([id,plants])=>({id,plants,simplify:true})),'siwa-crop-spatial'),cellSize};
}

if(beds){
 const joinDistance=1.8,seen=new Set(),groups=[],loose=[];
 const centers=crops.map(plant=>[plant.center[0],plant.center[2]]);
 for(const start of centers.keys()){
  if(seen.has(start))continue;
  const plants=[start];seen.add(start);
  for(const i of plants)for(const [j,center] of centers.entries()){
   if(seen.has(j)||Math.hypot(centers[i][0]-center[0],centers[i][1]-center[1])>joinDistance)continue;
   seen.add(j);plants.push(j);
  }
  if(plants.length>=100)groups.push({id:`bed-${groups.length+1}`,plants,simplify:true});
  else loose.push(...plants);
 }
 if(loose.length)groups.push({id:'small-patches',plants:loose,simplify:false});
 report.bedCandidate={...await packGroups(groups,'siwa-crop-beds'),joinDistance};
}
await fs.writeFile('reports/SIWA_CROP_LOD_CANDIDATE_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,spatialCandidate:report.spatialCandidate&&{...report.spatialCandidate,ranges:report.spatialCandidate.ranges.length}}));

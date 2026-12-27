import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {connectedComponents,readGlb} from '../architecture/glb_geometry.mjs';
import {repackGlbIndices} from '../architecture/repack_glb_indices.mjs';

const {glb:url,walkBounds}=JSON.parse(await fs.readFile('public/assets/life/cityhall.json','utf8'));
const ranges=process.argv.includes('--ranges');
const cameraBounds={min:[walkBounds.minX-1,0,walkBounds.minZ-1],max:[walkBounds.maxX+1,4,walkBounds.maxZ+1]};
const minimumDistanceM=75;
const sourcePath='public'+url;
const source=await readGlb(sourcePath);
const {json:g}=source;
const names=['GEN_30_BackgroundGlazing_windowCool','GEN_30_OfficeWindows_windowCool','GEN_30_OfficeWindows_windowWarm'];
const replacements=new Map(),parts=[];
const vec=(values,index)=>values.slice(index*3,index*3+3);
const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
const distanceToCameraBounds=({min,max})=>Math.hypot(...min.map((value,i)=>
 Math.max(cameraBounds.min[i]-max[i],value-cameraBounds.max[i],0)));

// The authoring tool uses 25 mm thick boxes for these three opaque window sets.
// Keep opposing broad faces and leave ambiguous or touching boxes untouched.
function narrowFaces(triangles,indices,positions,normals){
 if(triangles.length!==12)return;
 const faces=new Map();
 for(const offset of triangles){
  const vertices=indices.slice(offset,offset+3),normal=vec(normals,vertices[0]);
  const key=normal.join(',');
  if(!vertices.every(vertex=>vec(normals,vertex).join(',')===key))return;
  const [a,b,c]=vertices.map(vertex=>vec(positions,vertex));
  const u=b.map((value,i)=>value-a[i]),v=c.map((value,i)=>value-a[i]);
  const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
  if(!(area>0))return;
  const face=faces.get(key)??{normal,anchor:a,area:0,offsets:[]};
  face.area+=area;face.offsets.push(offset);faces.set(key,face);
 }
 if(faces.size!==6||[...faces.values()].some(face=>face.offsets.length!==2))return;
 const [front,back,...sides]=[...faces.values()].sort((a,b)=>b.area-a.area);
 const depth=Math.abs(dot(front.normal,front.anchor.map((value,i)=>value-back.anchor[i])));
 if(Math.abs(front.normal[1])>.03||dot(front.normal,back.normal)>-.995||
    depth<.018||depth>.032||back.area<front.area*.98||sides[0].area>back.area*.12)return;
 return {depth,offsets:sides.flatMap(face=>face.offsets)};
}

for(const name of names){
 const node=g.nodes.find(n=>n.name===name);
 assert(node&&!node.matrix&&!node.scale&&!node.rotation&&!node.translation&&g.scenes[g.scene??0].nodes.includes(g.nodes.indexOf(node)));
 const [primitive,...rest]=g.meshes[node.mesh].primitives;
 assert(!rest.length&&primitive.indices!==undefined&&(primitive.mode??4)===4);
 const material=g.materials[primitive.material];
 assert.equal(material.alphaMode??'OPAQUE','OPAQUE');
 const indices=source.accessor(primitive.indices),positions=source.accessor(primitive.attributes.POSITION),normals=source.accessor(primitive.attributes.NORMAL);
 const groups=connectedComponents(positions,indices),remove=new Set();
 let changedPanels=0,maxDepthM=0,nearestChangedPanelM=Infinity;
 for(const group of groups){
  const distance=distanceToCameraBounds(group);
  if(ranges&&distance<minimumDistanceM)continue;
  const result=narrowFaces(group.triangles,indices,positions,normals);
  if(!result)continue;
  changedPanels++;maxDepthM=Math.max(maxDepthM,result.depth);
  nearestChangedPanelM=Math.min(nearestChangedPanelM,distance);
  for(const offset of result.offsets)remove.add(offset);
 }
 const kept=indices.filter((_,index)=>!remove.has(index-index%3));
 assert.equal(kept.length,indices.length-changedPanels*8*3);
 assert(changedPanels>0);
 replacements.set(primitive.indices,ranges?indices.concat(kept):kept);
 parts.push({name,sourceTriangles:indices.length/3,candidateTriangles:kept.length/3,changedPanels,
  untouchedComponents:groups.length-changedPanels,maxDepthM,nearestChangedPanelM});
}
const directory='output/map-optimization/cityhall-window-lod';
await fs.mkdir(directory,{recursive:true});
const kind=ranges?'ranges':'candidate';
const candidate=await repackGlbIndices(source,sourcePath,replacements,`${directory}/${kind}.glb`,{compressRaw:ranges});
const sourceSha256=createHash('sha256').update(source.bytes).digest('hex');
const spec=ranges?{sourceUrl:url,sourceSha256,
 url:url.replace(/[^/]+\.glb$/,`cityhall-window-ranges-${candidate.sha256.slice(0,12)}.glb`),sha256:candidate.sha256,
 cameraBounds,parts:parts.map(part=>({name:part.name,originalIndices:part.sourceTriangles*3,reducedIndices:part.candidateTriangles*3}))}:undefined;
const report={scope:ranges?'Local shared-buffer candidate. Original ranges are stored verbatim. Reduced ranges apply only beyond the certified camera-to-panel separation.':'Local mesh LOD candidate. Removes narrow side faces on verified window boxes and preserves the original front and back faces and attributes. Photo, near and shadow passes require the original ranges before activation.',
 source:url,sourceSha256,minimumDistanceM:ranges?minimumDistanceM:undefined,parts,candidate,spec};
await fs.writeFile(`reports/CITYHALL_WINDOW_LOD_${kind.toUpperCase()}_2026_12_03.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

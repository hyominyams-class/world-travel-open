import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {connectedComponents,readGlb} from '../architecture/glb_geometry.mjs';
import {repackGlbIndices} from '../architecture/repack_glb_indices.mjs';
import {simplifyEvergreenLeaves} from './evergreen_leaf_lod.mjs';

const specs=[
 {asset:'fan-leaf-tree',kind:'ginkgo',material:'Leaf Namsan Gold',trianglesPerLeaf:8,rims:[[0,2,3,4,5,6,8],[0,2,4,6,8]]},
 {asset:'multi-stem-tree',kind:'maple',material:'Leaf Namsan Copper',trianglesPerLeaf:12,reduced:[10,8]},
];
const nearMaple=process.argv.includes('--near-maple');
const directory=nearMaple?'output/map-optimization/namsan-maple-mid-lods':'output/map-optimization/namsan-canopy-lods';
const map=JSON.parse(await readFile('public/assets/life/namsan.json'));
const placements=(await Promise.all(['namsanTrees','namsanMidTrees'].map(async group=>
 JSON.parse(await readFile(`src/life/${group}.generated.json`))))).flat();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir(directory,{recursive:true});

function distanceToEdge(point,a,b){
 const direction=b.map((value,i)=>value-a[i]),relative=point.map((value,i)=>value-a[i]);
 const length=direction.reduce((sum,value)=>sum+value*value,0);
 assert(length>0);
 const projection=Math.max(0,Math.min(1,relative.reduce((sum,value,i)=>sum+value*direction[i],0)/length));
 return Math.hypot(...relative.map((value,i)=>value-projection*direction[i]));
}

function reduceGinkgo(positions,indices,components,keptRim){
 const result=[];
 let localError=0;
 for(const leaf of components){
  const faces=leaf.triangles.map(offset=>Array.from(indices.subarray(offset,offset+3)));
  const center=faces[0].find(index=>faces.every(face=>face.includes(index)));
  assert(center!==undefined);
  const edges=new Map(),endpoints=new Set();
  for(const face of faces){
   const corner=face.indexOf(center),a=face[(corner+1)%3],b=face[(corner+2)%3];
   assert(!edges.has(a));edges.set(a,b);endpoints.add(b);
  }
  const starts=[...edges.keys()].filter(index=>!endpoints.has(index));
  assert.equal(starts.length,1);
  const rim=[starts[0]];
  while(edges.has(rim.at(-1))&&rim.length<=8)rim.push(edges.get(rim.at(-1)));
  assert.equal(rim.length,9);assert(!edges.has(rim.at(-1)));
  const point=i=>positions.subarray(rim[i]*3,rim[i]*3+3);
  for(let i=1;i<keptRim.length;i++){
   const from=keptRim[i-1],to=keptRim[i];
   result.push(center,rim[from],rim[to]);
   for(let j=from+1;j<to;j++)localError=Math.max(localError,distanceToEdge(point(j),point(from),point(to)));
  }
 }
 return {indices:Uint32Array.from(result),localError};
}

const rows=[];
for(const spec of nearMaple?[specs[1]]:specs){
 const nearUrl=map.sceneryAssets[spec.asset],sourceUrl=nearMaple?nearUrl:map.sceneryLods[spec.asset],sourcePath='public'+sourceUrl;
 const source=await readGlb(sourcePath),near=await readGlb('public'+nearUrl),g=source.json;
 const matches=g.meshes.flatMap(mesh=>mesh.primitives).filter(primitive=>g.materials[primitive.material].name===spec.material);
 assert.equal(matches.length,1);
 const [primitive]=matches;
 assert.equal(primitive.mode??4,4);
 const positions=Float32Array.from(source.accessor(primitive.attributes.POSITION));
 const indices=Uint32Array.from(source.accessor(primitive.indices));
 const colors=Float32Array.from(source.accessor(primitive.attributes.COLOR_0));
 const components=connectedComponents(positions,indices);
 assert.equal(components.length,nearMaple?5760:2880);assert(components.every(leaf=>leaf.triangles.length===spec.trianglesPerLeaf));
 const maxPlacementScale=Math.max(...placements.filter(p=>p.asset===spec.asset).map(p=>p.scale??1));
 const reduced=[],referenceDistance=nearMaple?20:42;
 const pixelsPerLocalMeter=maxPlacementScale/referenceDistance*(1080/2)/Math.tan(.78/2);
 const options=nearMaple?[10,8,6,...[.75,1,1.5].map(maxPixels=>({maxPixels}))]:spec.rims??spec.reduced;
 for(const option of options){
  const bounded=!Array.isArray(option)&&typeof option==='object';
  const trianglesPerLeaf=bounded?6:Array.isArray(option)?option.length-1:option;
  const geometry=Array.isArray(option)?reduceGinkgo(positions,indices,components,option):
   simplifyEvergreenLeaves(positions,indices,colors,trianglesPerLeaf,bounded?option.maxPixels/pixelsPerLocalMeter:Infinity);
  if(bounded){
   assert.equal(connectedComponents(positions,geometry.indices).length,components.length);
   assert(geometry.localError*pixelsPerLocalMeter<=option.maxPixels+1e-6);
  }else assert.equal(geometry.indices.length,components.length*trianglesPerLeaf*3);
  assert(geometry.indices.every(index=>index<positions.length/3));
  if(bounded&&geometry.indices.length===indices.length){
   reduced.push({maxProjectedPixels:option.maxPixels,referenceDistance,triangles:indices.length/3,referencePixelError:0,unchanged:true});
   continue;
  }
  const built=await repackGlbIndices(source,sourcePath,new Map([[primitive.indices,Array.from(geometry.indices)]]),
   `${directory}/${spec.kind}-${bounded?option.maxPixels+'px':trianglesPerLeaf}.glb`,{preserveTriangleCodec:true});
  const maxWorldErrorM=geometry.localError*maxPlacementScale;
  const referencePixelError=maxWorldErrorM/referenceDistance*(1080/2)/Math.tan(.78/2);
  reduced.push({...(bounded?{maxProjectedPixels:option.maxPixels}:{trianglesPerLeaf}),triangles:geometry.indices.length/3,maxLocalEdgeErrorM:geometry.localError,
   maxPlacementScale,maxWorldErrorM,referenceDistance,referencePixelError,metersForOnePixel:maxWorldErrorM*(1080/2)/Math.tan(.78/2),...built});
 }
 rows.push({asset:spec.asset,material:spec.material,sourceUrl,sourceSha256:sha(source.bytes),nearUrl,nearSha256:sha(near.bytes),
  preservedLeaves:components.length,sourceTriangles:indices.length/3,sourceBytes:source.bytes.length,reduced});
}
const scope=nearMaple?'Uninstalled mid-distance maple leaf-index candidates. All near leaves and other primitives are retained. Projection is an estimate at 1080p/FOV 0.78 and 20m.':
 'Uninstalled Namsan distant leaf-index candidates. Near assets unchanged, each existing distant leaf kept. Pixel estimate uses 1080p/FOV 0.78 and 42m only; silhouette, shading, shadow, and photo checks are pending.';
const report={scope,rows};
await writeFile(nearMaple?'reports/NAMSAN_MAPLE_MID_LOD_2026_12_04.json':'reports/NAMSAN_CANOPY_LOD_CANDIDATES_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
for(const row of rows)console.log(JSON.stringify(row));

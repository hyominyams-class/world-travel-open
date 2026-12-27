import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {readGlb} from '../architecture/glb_geometry.mjs';
import {repackGlbIndices} from '../architecture/repack_glb_indices.mjs';

const meta=JSON.parse(await readFile('public/assets/life/gangnam.json'));
const far=meta.farArchitecture;
assert.equal(far.sourceUrl,meta.glb);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(await readFile('public'+meta.glb)),far.sourceSha256);
const sourcePath='public'+far.url;
const source=await readGlb(sourcePath),g=source.json;
assert.equal(hash(source.bytes),far.sha256);
const presets=['cyan','ledwhite','pink','warm'];
const replacements=new Map(),changes=[];
const matches=(values,a,b)=>values[a*3]===values[b*3]&&values[a*3+1]===values[b*3+1]&&values[a*3+2]===values[b*3+2];

for(const color of presets){
 const name=`Sign text GN ${color}`,node=g.nodes.find(node=>node.name===name);
 assert(node&&node.skin===undefined&&!node.extensions);
 const [p,...rest]=g.meshes[node.mesh].primitives;
 assert(!rest.length&&(p.mode??4)===4&&p.indices!==undefined&&!p.targets&&!p.extensions);
 const mat=g.materials[p.material];
 assert.equal(mat.name,`GN ${color}`);assert.equal(mat.alphaMode??'OPAQUE','OPAQUE');
 assert.deepEqual(Object.keys(p.attributes).sort(),['NORMAL','POSITION','TEXCOORD_0']);
 assert.equal(g.accessors[p.attributes.POSITION].type,'VEC3');assert.equal(g.accessors[p.attributes.NORMAL].type,'VEC3');
 const positions=source.accessor(p.attributes.POSITION),normals=source.accessor(p.attributes.NORMAL),indices=source.accessor(p.indices);
 const coincides=(a,b)=>matches(positions,a,b)&&matches(normals,a,b);
 const kept=[];
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  // Native opaque signs have no vertex deformation. Matching position and normal
  // stays coincident in the color pass and under directional shadow normal bias.
  if(!coincides(a,b)&&!coincides(a,c)&&!coincides(b,c))kept.push(a,b,c);
 }
 assert(kept.length>0&&kept.length<indices.length);
 replacements.set(p.indices,kept);
 changes.push({name,original:indices.length/3,candidate:kept.length/3,removed:(indices.length-kept.length)/3});
}

for(const part of far.parts){
 const node=g.nodes.find(node=>node.name===part.name);
 assert(node&&!g.meshes[node.mesh].primitives.some(p=>replacements.has(p.indices)));
}
const output='output/map-optimization/gangnam-sign-topology';await mkdir(output,{recursive:true});
const candidate=await repackGlbIndices(source,sourcePath,replacements,`${output}/gangnam-far-ranges-signs.glb`,{preserveTriangleCodec:true});
const report={scope:'Local Gangnam candidate for four static opaque emissive signs. Removes faces degenerate in both the color pass and directional normal-bias positions. Existing far-architecture ranges are retained.',
 sourceUrl:far.url,sourceSha256:far.sha256,baseUrl:meta.glb,baseSha256:far.sourceSha256,
 changes,removedTriangles:changes.reduce((total,row)=>total+row.removed,0),candidate,
 renderSpec:{...far,url:far.url.replace(/[^/]+\.glb$/,`gangnam-far-ranges-signs-${candidate.sha256.slice(0,12)}.glb`),sha256:candidate.sha256}};
await writeFile('reports/GANGNAM_SIGN_TOPOLOGY_CANDIDATE_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({removed:report.removedTriangles,changes,sourceBytes:candidate.sourceBytes,bytes:candidate.bytes,warnings:candidate.validatorWarnings}));

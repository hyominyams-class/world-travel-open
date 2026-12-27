/** Keep the original draw range and add spatially grouped, quantization-preserving ranges. */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
import validator from 'gltf-validator';
import {connectedComponents,readGlb,writeGlb} from '../architecture/glb_geometry.mjs';

const metadataPath='public/assets/life/gangnam.json';
const originalMeta=await fs.readFile(metadataPath,'utf8'),metadata=JSON.parse(originalMeta);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=await readGlb('public'+metadata.glb),g=structuredClone(source.json);
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const replacements=new Map(),parts=[];
const sectors=new Set([
 'GEN_SignatureFar sector -1 0 Tower Signature frame',
 'GEN_SignatureFar sector -1 0 Tower Signature metal',
 'GEN_SignatureFar sector -1 -1 Tower Signature metal',
 'GEN_SignatureFar sector -1 -2 Tower Signature metal',
]);
const denominators={5120:127,5121:255,5122:32767,5123:65535};
const normalized=(id)=>{const a=g.accessors[id];return Float32Array.from(source.accessor(id),v=>a.normalized?Math.max(-1,v/denominators[a.componentType]):v);};
for(const node of g.nodes.filter(n=>sectors.has(n.name))){
 const mesh=g.meshes[node.mesh];assert.equal(mesh.primitives.length,1);
 const p=mesh.primitives[0],posId=p.attributes.POSITION,indicesId=p.indices;
 assert.equal(p.mode??4,4);assert(!node.rotation&&!node.matrix);
 assert(g.scenes[g.scene??0].nodes.includes(g.nodes.indexOf(node)),'World cell mapping assumes a direct root');
 const raw=source.accessor(posId),positions=normalized(posId),indices=source.accessor(indicesId);
 const localMetres=Float32Array.from(positions,(v,i)=>v*node.scale[i%3]);
 const components=connectedComponents(raw,indices),groups=new Map();
 for(const component of components){
  const key=component.center.map((x,i)=>Math.floor((x*node.scale[i]/32767+node.translation[i])/64)).join(',');
  const group=groups.get(key)??[];groups.set(key,group);
  for(const offset of component.triangles)group.push(indices[offset],indices[offset+1],indices[offset+2]);
 }
 const canSimplify=/sector -1 0/.test(node.name);
 const attributes=new Float32Array(raw.length/3*5),normals=normalized(p.attributes.NORMAL),uv=normalized(p.attributes.TEXCOORD_0);
 for(let i=0;i<raw.length/3;i++){attributes.set(normals.subarray(i*3,i*3+3),i*5);attributes.set(uv.subarray(i*2,i*2+2),i*5+3);}
 const stored=indices.slice(),cells=[];
 for(const group of groups.values()){
  const start=stored.length;for(const index of group)stored.push(index);
  const cell={start,count:group.length};
  if(canSimplify&&group.length>2400){
   const [reduced,error]=MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(group),localMetres,3,attributes,5,[.03,.03,.03,.12,.12],null,Math.floor(group.length*.42/3)*3,.065,['ErrorAbsolute','Permissive','LockBorder']);
   if(reduced.length<=group.length*.7){
    cell.lodStart=stored.length;cell.lodCount=reduced.length;cell.errorM=error;
    for(const index of reduced)stored.push(index);
   }
  }
  cells.push(cell);
 }
 assert.equal(cells.reduce((n,c)=>n+c.count,0),indices.length);
 const accessor=structuredClone(g.accessors[indicesId]);
 const view=structuredClone(g.bufferViews[accessor.bufferView]),ext=view.extensions.EXT_meshopt_compression;
 const array=accessor.componentType===5123?Uint16Array.from(stored):Uint32Array.from(stored);
 accessor.count=stored.length;accessor.byteOffset=0;view.byteLength=array.byteLength;ext.count=stored.length;
 accessor.bufferView=g.bufferViews.push(view)-1;p.indices=g.accessors.push(accessor)-1;
 replacements.set(accessor.bufferView,{bytes:Buffer.from(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer),ext.count,ext.byteStride,ext.mode)),originalAccessor:indicesId,newAccessor:p.indices});
 parts.push({name:node.name,originalIndices:indices.length,totalIndices:stored.length,cells});
}
assert.equal(parts.length,sectors.size);
let physical=0,logical=0;const chunks=[];
function append(bytes){const pad=(-physical)&3;chunks.push(Buffer.alloc(pad),bytes);physical+=pad;const start=physical;physical+=bytes.length;return start;}
for(const [id,view] of g.bufferViews.entries()){
 const old=source.json.bufferViews[id],ext=view.extensions?.EXT_meshopt_compression;
 if(ext){
  assert.equal(view.buffer,1);assert.equal(ext.buffer,0);
  const replacement=replacements.get(id);
  const sourceExt=old?.extensions.EXT_meshopt_compression;
  const bytes=replacement?.bytes??source.binary.subarray(sourceExt.byteOffset??0,(sourceExt.byteOffset??0)+sourceExt.byteLength);
  ext.byteOffset=append(bytes);ext.byteLength=bytes.length;logical=(logical+3)&~3;view.byteOffset=logical;logical+=view.byteLength;
 }else{
  assert.equal(view.buffer,0);view.byteOffset=append(source.binary.subarray(old.byteOffset??0,(old.byteOffset??0)+old.byteLength));
 }
}
g.buffers[0].byteLength=physical;g.buffers[1].byteLength=logical;
const dir='output/map-optimization/gangnam-far-ranges';await fs.mkdir(dir,{recursive:true});
const temp=dir+'/candidate.glb';await writeGlb(temp,g,Buffer.concat(chunks));
const candidate=await readGlb(temp);
for(let i=0;i<source.json.accessors.length;i++)assert.deepEqual(candidate.accessor(i),source.accessor(i));
for(const replacement of replacements.values()){
 const before=source.accessor(replacement.originalAccessor),after=candidate.accessor(replacement.newAccessor);
 assert.deepEqual(after.slice(0,before.length),before);
}
for(const key of ['nodes','scenes','materials','images','textures','samplers'])assert.deepEqual(g[key],source.json[key]);
for(const view of g.images??[]){const old=source.json.bufferViews[view.bufferView],next=g.bufferViews[view.bufferView];assert.deepEqual(candidate.binary.subarray(next.byteOffset,next.byteOffset+next.byteLength),source.binary.subarray(old.byteOffset,old.byteOffset+old.byteLength));}
const validation=await validator.validateBytes(candidate.bytes,{maxIssues:100});
assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages));
const hash=sha(candidate.bytes),url=`/assets/life/gangnam-windows-media-v9/gangnam-far-ranges-${hash.slice(0,12)}.glb`;
const spec={sourceUrl:metadata.glb,sourceSha256:sha(source.bytes),url,sha256:hash,parts};
if(process.argv.includes('--publish')){
 assert.equal(await fs.readFile(metadataPath,'utf8'),originalMeta);
 assert.equal(sha(await fs.readFile('public'+metadata.glb)),spec.sourceSha256);
 await fs.copyFile(temp,'public'+url);
 metadata.farArchitecture=spec;await fs.writeFile(metadataPath+'.tmp',JSON.stringify(metadata,null,2)+'\n');await fs.rename(metadataPath+'.tmp',metadataPath);
}
const report={...spec,sourceBytes:source.bytes.length,bytes:candidate.bytes.length,validatorWarnings:validation.issues.numWarnings};
await fs.writeFile('reports/GANGNAM_FAR_RANGES_BUILD_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({source:report.sourceBytes,bytes:report.bytes,parts:parts.map(p=>({name:p.name,cells:p.cells.length,original:p.originalIndices/3,availableLods:p.cells.filter(c=>c.lodCount).length})),issues:validation.issues.numWarnings}));

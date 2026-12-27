import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {MeshoptEncoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb, writeGlb} from '../architecture/glb_geometry.mjs';

const folder = 'output/map-optimization/apartment-frame-lod';
const metadataPath='public/assets/life/apartment.json';
const metadataBytes=await fs.readFile(metadataPath,'utf8');
const metadata = JSON.parse(metadataBytes);
const [source, control, replacement] = await Promise.all([
  readGlb('public'+metadata.glb), readGlb(`${folder}/control.glb`), readGlb(`${folder}/candidate.glb`),
]);
const name = 'Exterior_ResidenceFrame';
function frameGeometry({json}) {
  const node = json.nodes.find(node=>node.name===name);
  assert(node && !node.rotation && !node.scale && !node.matrix);
  const mesh = json.meshes[node.mesh];
  assert.equal(mesh.primitives.length, 1);
  return {node, primitive:mesh.primitives[0]};
}
const geometry = [source,control,replacement].map(frameGeometry);
const [original, authored, simplified] = geometry;
for (const item of [authored,simplified]) assert.deepEqual(item.node.translation, original.node.translation);
const [originalTriangles, controlTriangles, reducedTriangles] = geometry.map(({primitive},i) =>
  [source,control,replacement][i].json.accessors[primitive.indices].count/3);
assert.equal(controlTriangles,originalTriangles,'Authored control must match the active geometry');
assert(reducedTriangles <= originalTriangles*.30);
const positionBounds = geometry.map(({primitive},i) => {
  const {min,max} = [source,control,replacement][i].json.accessors[primitive.attributes.POSITION];
  return [...min,...max];
});
assert(positionBounds.every(bounds=>bounds.every((value,i)=>Math.abs(positionBounds[0][i]-value)<=.0001)),
  'Authored frame bounds diverge from active bounds');

const json = structuredClone(source.json);
const pairs = [[original.primitive.indices,simplified.primitive.indices],
  ...Object.entries(original.primitive.attributes).map(([kind,id])=>[id,simplified.primitive.attributes[kind]])];
const replacements = new Map();
await MeshoptEncoder.ready;
for (const [oldId,newId] of pairs) {
  const previous = json.accessors[oldId], next = replacement.json.accessors[newId], view = previous.bufferView;
  assert.equal(previous.type,next.type);
  assert.equal(previous.componentType,next.componentType);
  assert.equal(json.accessors.filter(a=>a.bufferView===view).length,1,'Source stream is shared');
  assert(!json.images?.some(image=>image.bufferView===view),'Source stream is used by an image');
  const rawView = replacement.json.bufferViews[next.bufferView];
  assert.equal(rawView.buffer,0);
  assert(!rawView.byteStride && !next.byteOffset && !next.sparse);
  const raw = replacement.binary.subarray(rawView.byteOffset??0,(rawView.byteOffset??0)+rawView.byteLength);
  const mode = next.type==='SCALAR'?'INDICES':'ATTRIBUTES';
  const stride = raw.length/next.count;
  const bytes = MeshoptEncoder.encodeGltfBuffer(raw,next.count,stride,mode);
  const block = json.bufferViews[view].extensions.EXT_meshopt_compression;
  Object.assign(block,{mode,count:next.count,byteStride:stride,byteLength:bytes.length});
  delete block.filter;
  json.bufferViews[view].byteLength=raw.length;
  json.accessors[oldId]={...next,bufferView:view};
  replacements.set(view,bytes);
}

let physical=0,logical=0;
const buffers=[];
function append(bytes) {
  const pad=(-physical)&3;
  buffers.push(Buffer.alloc(pad),bytes);
  physical+=pad;
  const start=physical;
  physical+=bytes.length;
  return start;
}
for (const [id,view] of json.bufferViews.entries()) {
  const prior=source.json.bufferViews[id], block=view.extensions?.EXT_meshopt_compression;
  if (block) {
    assert.equal(view.buffer,1);
    assert.equal(block.buffer,0);
    const originalBlock=prior.extensions.EXT_meshopt_compression;
    block.byteOffset=append(replacements.get(id)??source.binary.subarray(originalBlock.byteOffset??0,
      (originalBlock.byteOffset??0)+originalBlock.byteLength));
    logical=(logical+3)&~3;
    view.byteOffset=logical;
    logical+=view.byteLength;
  } else {
    assert.equal(view.buffer,0);
    view.byteOffset=append(source.binary.subarray(prior.byteOffset??0,(prior.byteOffset??0)+prior.byteLength));
  }
}
json.buffers[0].byteLength=physical;
json.buffers[1].byteLength=logical;
const file=`${folder}/apartment-candidate.glb`;
await writeGlb(file,json,Buffer.concat(buffers));
const packaged=await readGlb(file);
for (const [oldId,newId] of pairs) assert.deepEqual(packaged.accessor(oldId),replacement.accessor(newId));
for (const key of ['nodes','meshes','materials','images','textures','scenes']) assert.deepEqual(packaged.json[key],source.json[key]);
const storedView=(glb,id)=>{
  const view=glb.json.bufferViews[id];
  const block=view.extensions?.EXT_meshopt_compression??view;
  const offset=block.byteOffset??0;
  return glb.binary.subarray(offset,offset+block.byteLength);
};
for (const id of json.bufferViews.keys()) {
  if (!replacements.has(id)) assert(storedView(packaged,id).equals(storedView(source,id)),`Non-frame bytes changed in buffer view ${id}`);
}
const [before,after]=await Promise.all([source,packaged].map(glb=>validator.validateBytes(glb.bytes,{maxIssues:100})));
assert.equal(after.issues.numErrors,0,JSON.stringify(after.issues.messages));
assert(after.issues.numWarnings<=before.issues.numWarnings);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={scope:'Only the residence facade vertex and index streams were replaced.',
  source:metadata.glb, sourceSha256:digest(source.bytes), file, sha256:digest(packaged.bytes), originalTriangles,reducedTriangles,
  sourceBytes:source.bytes.length, bytes:packaged.bytes.length, originalDecodedBytes:source.json.buffers[1].byteLength,
  decodedBytes:packaged.json.buffers[1].byteLength, preservedBufferViews:json.bufferViews.length-replacements.size,
  validatorWarnings:after.issues.numWarnings};
if(process.argv.includes('--publish')){
  const url=`/assets/life/architecture/apartment-visit-lod-${report.sha256.slice(0,12)}.glb`;
  assert.equal(await fs.readFile(metadataPath,'utf8'),metadataBytes,'Apartment metadata changed during generation');
  assert.equal(digest(await fs.readFile('public'+metadata.glb)),report.sourceSha256,'Apartment source changed during generation');
  await fs.copyFile(file,'public'+url);
  metadata.restExteriorLod={sourceUrl:metadata.glb,sourceSha256:report.sourceSha256,url,sha256:report.sha256,triangles:reducedTriangles};
  const temp=`${metadataPath}.${process.pid}.tmp`;
  await fs.writeFile(temp,JSON.stringify(metadata,null,2)+'\n');
  await fs.rename(temp,metadataPath);
  report.publishedUrl=url;
}
await fs.writeFile('reports/APARTMENT_FRAME_LOD_CANDIDATE_2026_12_03.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

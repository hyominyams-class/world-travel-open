import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {MeshoptEncoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {compactGlbStreams} from '../architecture/compact_glb_streams.mjs';

const {glb:url}=JSON.parse(await readFile('public/assets/life/convenience.json'));
const source=await readGlb('public'+url),g=structuredClone(source.json);
const scene=g.scenes[g.scene??0],groups=new Map(),removed=new Set();
const canonicalPack=g.materials.findIndex(material=>material.name==='CV pack0');
assert(canonicalPack>=0&&g.buffers.length===1&&g.scenes.length===1);
assert.equal(new Set(g.nodes.map(node=>node.mesh)).size,g.nodes.length);
assert(scene.nodes.length===g.nodes.length&&scene.nodes.every((id,i)=>id===i));
function materialData(material){
 const copy=structuredClone(material);delete copy.name;
 const albedo=copy.pbrMetallicRoughness.baseColorTexture;
 copy.pbrMetallicRoughness.baseColorTexture={...albedo,index:g.textures[albedo.index]};
 return copy;
}
for(const material of g.materials.filter(material=>/^CV pack[0-7]$/.test(material.name))){
 assert.deepEqual(materialData(material),materialData(g.materials[canonicalPack]));
}

for(const [id,node] of g.nodes.entries()){
 const aisle=node.name.match(/^GEN_(.+) goods_CV /)?.[1];
 if(!aisle)continue;
 assert(!node.translation&&!node.rotation&&!node.scale&&!node.matrix&&!node.children?.length&&node.skin===undefined&&!node.extensions);
 const [primitive,...rest]=g.meshes[node.mesh].primitives;
 assert(!rest.length&&primitive.indices!==undefined&&(primitive.mode??4)===4&&!primitive.targets&&!primitive.extensions);
 const material=g.materials[primitive.material];
 assert.equal(material.alphaMode??'OPAQUE','OPAQUE');
 const materialId=/^CV pack[0-7]$/.test(material.name)?canonicalPack:primitive.material;
 const key=JSON.stringify([aisle,materialId]);
 const group=groups.get(key)??{aisle,materialId,members:[]};
 group.members.push({id,primitive});groups.set(key,group);
}

const blocks=[source.binary],expected=new Map(),batches=[];
let offset=source.binary.length;
function append(values,type,count,componentType,target,bounds){
 const bytes=new Uint8Array(values.buffer),pad=(-offset)&3;
 blocks.push(Buffer.alloc(pad),bytes);offset+=pad;
 const bufferView=g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target})-1;
 const id=g.accessors.push({bufferView,type,componentType,count,...bounds})-1;
 offset+=bytes.length;expected.set(id,Array.from(values));
 return id;
}

for(const {aisle,materialId,members} of groups.values()){
 if(members.length===1)continue;
 const attributes={POSITION:[],NORMAL:[],TEXCOORD_0:[]},indices=[];
 let vertices=0;
 for(const {id,primitive} of members){
  removed.add(id);
  const count=g.accessors[primitive.attributes.POSITION].count;
  assert.deepEqual(Object.keys(primitive.attributes).sort(),Object.keys(attributes).sort());
  for(const name of Object.keys(attributes)){
   const accessor=g.accessors[primitive.attributes[name]];
   assert.equal(accessor.count,count);assert.equal(accessor.componentType,5126);
   for(const value of source.accessor(primitive.attributes[name]))attributes[name].push(value);
  }
  for(const index of source.accessor(primitive.indices)){assert(index<count);indices.push(vertices+index);}
  vertices+=count;
 }
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const [i,value] of attributes.POSITION.entries()){
  const axis=i%3;min[axis]=Math.min(min[axis],value);max[axis]=Math.max(max[axis],value);
 }
 const batched={POSITION:append(Float32Array.from(attributes.POSITION),'VEC3',vertices,5126,34962,{min,max}),
  NORMAL:append(Float32Array.from(attributes.NORMAL),'VEC3',vertices,5126,34962),
  TEXCOORD_0:append(Float32Array.from(attributes.TEXCOORD_0),'VEC2',vertices,5126,34962)};
 assert(vertices<=65536);
 const primitive={attributes:batched,indices:append(Uint16Array.from(indices),'SCALAR',indices.length,5123,34963),material:materialId};
 const mesh=g.meshes.push({primitives:[primitive]})-1;
 const name=`GEN_${aisle} goods_${g.materials[materialId].name} batched`;
 scene.nodes.push(g.nodes.push({name,mesh})-1);
 batches.push({name,members:members.length,triangles:indices.length/3});
}

g.nodes=scene.nodes.filter(id=>!removed.has(id)).map(id=>g.nodes[id]);
g.meshes=g.nodes.map((node,index)=>{const mesh=g.meshes[node.mesh];node.mesh=index;return mesh;});
scene.nodes=g.nodes.map((_,index)=>index);
const {binary,accessors,views}=compactGlbStreams(g,Buffer.concat(blocks));
const output='output/map-optimization/convenience-shelf-batches';
await mkdir(output,{recursive:true});
const plainFile=`${output}/convenience-shelf-batches.glb`;
await writeGlb(plainFile,g,binary);

// Compress dedicated geometry views losslessly, leaving original image payloads and their sample state alone.
await MeshoptEncoder.ready;
const byView=Object.groupBy(g.accessors,accessor=>accessor.bufferView),packed=[];
let physical=0,logical=0,compressedViews=0;
for(const [id,view] of g.bufferViews.entries()){
 const original=binary.subarray(view.byteOffset,view.byteOffset+view.byteLength);
 const entries=byView[id]??[],accessor=entries[0];
 const stride=accessor?original.length/accessor.count:0;
 const attributes=view.target===34962,indices=view.target===34963;
 const eligible=entries.length===1&&!accessor.byteOffset&&(attributes&&[8,12].includes(stride)||indices&&[2,4].includes(stride));
 const mode=attributes?'ATTRIBUTES':'INDICES';
 const candidate=eligible?MeshoptEncoder.encodeGltfBuffer(original,accessor.count,stride,mode):undefined;
 const stored=candidate&&candidate.length+100<original.length?candidate:original;
 const pad=(-physical)&3;packed.push(Buffer.alloc(pad),stored);physical+=pad;
 if(stored!==original){
  if(attributes)view.byteStride=stride;
  view.buffer=1;logical=(logical+3)&~3;view.byteOffset=logical;logical+=original.length;
  view.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:physical,byteLength:stored.length,byteStride:stride,count:accessor.count,mode}};
  compressedViews++;
 }else view.byteOffset=physical;
 physical+=stored.length;
}
assert(compressedViews>0);
g.buffers[0].byteLength=physical;g.buffers.push({byteLength:logical,extensions:{EXT_meshopt_compression:{fallback:true}}});
g.extensionsUsed=[...g.extensionsUsed,'EXT_meshopt_compression'];g.extensionsRequired=['EXT_meshopt_compression'];
const file=`${output}/convenience-shelf-batches-meshopt.glb`;
await writeGlb(file,g,Buffer.concat(packed));

const plain=await readGlb(plainFile),candidate=await readGlb(file);
const statistics=asset=>({primitives:asset.json.meshes.reduce((sum,mesh)=>sum+mesh.primitives.length,0),
 triangles:asset.json.meshes.flatMap(mesh=>mesh.primitives).reduce((sum,p)=>sum+asset.json.accessors[p.indices].count/3,0)});
const before=statistics(source),after=statistics(candidate);
assert.equal(after.triangles,before.triangles);assert.equal(before.primitives-after.primitives,removed.size-batches.length);
for(const [id,node] of source.json.nodes.entries())if(!removed.has(id)){
 const kept=candidate.json.nodes.find(item=>item.name===node.name);
 assert.deepEqual({...kept,mesh:node.mesh},node);
 const before=source.json.meshes[node.mesh],after=candidate.json.meshes[kept.mesh];
 assert(before.primitives.every((part,index)=>part.material===after.primitives[index]?.material));
}
for(const [id,values] of expected)assert.deepEqual(candidate.accessor(accessors.get(id)),values);
for(const [original,retained] of accessors)if(original<source.json.accessors.length)assert.deepEqual(candidate.accessor(retained),source.accessor(original));
for(const field of ['materials','textures','samplers'])assert.deepEqual(candidate.json[field],source.json[field]);
for(const image of source.json.images){
 const old=source.json.bufferViews[image.bufferView],next=candidate.json.bufferViews[views.get(image.bufferView)];
 assert(source.binary.subarray(old.byteOffset,old.byteOffset+old.byteLength).equals(candidate.binary.subarray(next.byteOffset,next.byteOffset+next.byteLength)));
}
const [originalValidation,...validations]=await Promise.all([source,plain,candidate].map(x=>validator.validateBytes(x.bytes,{maxIssues:1000})));
const warnings=result=>result.issues.messages.filter(message=>message.severity===1).map(message=>message.code).sort();
for(const result of validations){
 assert.equal(result.issues.numErrors,0,JSON.stringify(result.issues.messages.filter(message=>message.severity===0)));
 assert.deepEqual(warnings(result),warnings(originalValidation));
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function compressLabelAtlas(){
 const json=structuredClone(candidate.json),imageId=json.images.findIndex(image=>image.name==='snack-atlas');
 assert(imageId>=0);
 const image=json.images[imageId],view=json.bufferViews[image.bufferView];
 assert.equal(image.mimeType,'image/png');assert.equal(view.buffer,0);
 const png=candidate.binary.subarray(view.byteOffset,view.byteOffset+view.byteLength);
 const original=`${output}/snack-atlas-original.png`,webp=`${output}/snack-atlas-lossless.webp`;
 await writeFile(original,png);
 execFileSync('cwebp',['-quiet','-lossless','-exact','-m','4',original,'-o',webp]);
 execFileSync('python3',['-c',`
import sys
from PIL import Image
with Image.open(sys.argv[1]) as original, Image.open(sys.argv[2]) as candidate:
    assert original.size == candidate.size == (1254, 1254)
    assert original.convert('RGBA').tobytes() == candidate.convert('RGBA').tobytes()
`,original,webp]);
 const replacement=await readFile(webp);assert(replacement.length<png.length);
 const pad=(-candidate.binary.length)&3;
 image.mimeType='image/webp';view.byteOffset=candidate.binary.length+pad;view.byteLength=replacement.length;
 const users=json.textures.filter(texture=>texture.source===imageId);assert.equal(users.length,8);
 for(const texture of users){
  assert(!texture.extensions);
  delete texture.source;texture.extensions={EXT_texture_webp:{source:imageId}};
 }
 json.extensionsRequired.push('EXT_texture_webp');json.extensionsUsed.push('EXT_texture_webp');
 const {binary,accessors,views}=compactGlbStreams(json,Buffer.concat([candidate.binary,Buffer.alloc(pad),replacement]));
 const file=`${output}/convenience-shelf-batches-webp.glb`;
 await writeGlb(file,json,binary);
 const atlas=await readGlb(file);
 for(const [prior,after] of accessors)assert.deepEqual(atlas.accessor(after),candidate.accessor(prior));
 assert.deepEqual(statistics(atlas),statistics(candidate));
 for(const [id,img] of candidate.json.images.entries())if(id!==imageId){
  const old=candidate.json.bufferViews[img.bufferView],next=atlas.json.bufferViews[views.get(img.bufferView)];
  assert(candidate.binary.subarray(old.byteOffset,old.byteOffset+old.byteLength).equals(atlas.binary.subarray(next.byteOffset,next.byteOffset+next.byteLength)));
 }
 const check=await validator.validateBytes(atlas.bytes,{maxIssues:1000});
 assert.equal(check.issues.numErrors,0,JSON.stringify(check.issues.messages.filter(message=>message.severity===0)));
 assert.deepEqual(warnings(check),warnings(originalValidation));
 return {file,sha256:digest(atlas.bytes),bytes:atlas.bytes.length,labelBytes:replacement.length,originalLabelBytes:png.length,pixelExact:true};
}
const report={scope:'Local shelf-zone batching for opaque static stock only. Identical atlas materials are shared; labels, glass and interactive props are preserved. Geometry compression is lossless.',
 sourceUrl:url,sourceSha256:digest(source.bytes),sourceBytes:source.bytes.length,before,after,batches,
 plain:{file:plainFile,sha256:digest(plain.bytes),bytes:plain.bytes.length},
 meshopt:{file,sha256:digest(candidate.bytes),bytes:candidate.bytes.length,compressedViews,validatorWarnings:validations[1].issues.numWarnings},
 ...(process.argv.includes('--lossless-labels')&&{webp:await compressLabelAtlas()})};
await writeFile('reports/CONVENIENCE_SHELF_BATCH_CANDIDATE_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

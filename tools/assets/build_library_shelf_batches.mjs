import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {MeshoptEncoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {compactGlbStreams} from '../architecture/compact_glb_streams.mjs';

const metadata=JSON.parse(await readFile('public/assets/life/library.json'));
const sourcePath='public'+metadata.glb,source=await readGlb(sourcePath),g=structuredClone(source.json);
const directory='output/map-optimization/library-shelf-batches';
const scene=g.scenes[g.scene??0],materials=['Cloth binding 00 spine art','Display front art 0.004'];
const shelfMeshes=g.nodes.filter(node=>/^library_Cloth binding \d{2}$/.test(node.name));
const groups=materials.map(name=>({name,parts:[]}));
assert.equal(shelfMeshes.length,12);
assert.equal(g.scenes.length,1);assert(!g.animations&&!g.skins&&!g.extensions);
assert(g.nodes.every(node=>node.mesh!==undefined&&!node.children?.length&&node.skin===undefined));
assert.equal(new Set(g.nodes.map(node=>node.mesh)).size,g.nodes.length);
for(const node of shelfMeshes){
 assert(node.translation?.length===3&&node.scale?.length===3&&!node.rotation&&!node.matrix);
 assert(node.scale.every(value=>value===node.scale[0]&&value>0));
 const mesh=g.meshes[node.mesh];
 for(const group of groups){
  const matches=mesh.primitives.filter(part=>g.materials[part.material].name===group.name);
  assert.equal(matches.length,1);
  group.parts.push({part:matches[0],node});
  mesh.primitives=mesh.primitives.filter(part=>part!==matches[0]);
 }
 assert.equal(mesh.primitives.length,1);
}

const blocks=[source.binary],expected=new Map();
let offset=source.binary.length,logical=g.buffers[1].byteLength,maxPositionRoundoffM=0;
await MeshoptEncoder.ready;
function append(values,{count,stride,type,componentType,normalized=false,mode='ATTRIBUTES',bounds}){
 const bytes=new Uint8Array(values.buffer);
 assert.equal(bytes.length,count*stride);
 const compressed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode);
 const pad=(-offset)&3;blocks.push(Buffer.alloc(pad),compressed);offset+=pad;
 logical=(logical+3)&~3;
 const codec={buffer:0,byteOffset:offset,byteLength:compressed.length,byteStride:stride,count,mode};
 const view={buffer:1,byteOffset:logical,byteLength:bytes.length,target:mode==='ATTRIBUTES'?34962:34963,
  extensions:{EXT_meshopt_compression:codec}};
 if(mode==='ATTRIBUTES')view.byteStride=stride;
 const bufferView=g.bufferViews.push(view)-1;
 const accessor=g.accessors.push({bufferView,componentType,count,type,...(normalized?{normalized}:{}),...bounds})-1;
 offset+=compressed.length;logical+=bytes.length;
 return accessor;
}

const batches=[];
for(const {name,parts} of groups){
 const material=parts[0].part.material;
 const values={POSITION:[],NORMAL:[],TEXCOORD_0:[],TEXCOORD_1:[]},indices=[];
 let vertices=0;
 for(const {part,node} of parts){
  assert.equal(part.material,material);assert((part.mode??4)===4&&part.indices!==undefined&&!part.targets&&!part.extensions);
  assert.deepEqual(Object.keys(part.attributes).sort(),Object.keys(values).sort());
  const count=g.accessors[part.attributes.POSITION].count;
  for(const [field,data] of Object.entries(values)){
   const id=part.attributes[field],accessor=g.accessors[id];
   const [size,component]=field==='POSITION'?[3,5122]:field==='NORMAL'?[3,5120]:[2,5123];
   assert.equal(accessor.type,`VEC${size}`);assert.equal(accessor.componentType,component);
   assert(accessor.normalized);assert.equal(accessor.count,count);
   const incoming=source.accessor(id);
   for(const [i,value] of incoming.entries()){
    if(field==='POSITION'){
     const axis=i%3,world=node.translation[axis]+Math.max(-1,value/32767)*node.scale[axis];
     const rounded=Math.fround(world);
     maxPositionRoundoffM=Math.max(maxPositionRoundoffM,Math.abs(rounded-world));data.push(rounded);
    }else data.push(value);
   }
  }
  for(const index of source.accessor(part.indices)){assert(index<count);indices.push(vertices+index);}
  vertices+=count;
 }
 assert(vertices<=65536);
 const position=Float32Array.from(values.POSITION),normals=new Int8Array(vertices*4);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<vertices;i++)for(let axis=0;axis<3;axis++){
  const slot=i*3+axis,coordinate=position[slot];
  min[axis]=Math.min(min[axis],coordinate);max[axis]=Math.max(max[axis],coordinate);
  normals[i*4+axis]=values.NORMAL[slot];
 }
 const uv={count:vertices,stride:4,type:'VEC2',componentType:5123,normalized:true};
 const attributes={POSITION:append(position,{count:vertices,stride:12,type:'VEC3',componentType:5126,bounds:{min,max}}),
  NORMAL:append(normals,{count:vertices,stride:4,type:'VEC3',componentType:5120,normalized:true}),
  TEXCOORD_0:append(Uint16Array.from(values.TEXCOORD_0),uv),TEXCOORD_1:append(Uint16Array.from(values.TEXCOORD_1),uv)};
 const indexAccessor=append(Uint16Array.from(indices),{count:indices.length,stride:2,type:'SCALAR',componentType:5123,mode:'INDICES'});
 for(const [field,id] of Object.entries(attributes))expected.set(id,values[field]);
 expected.set(indexAccessor,indices);
 const mesh=g.meshes.push({primitives:[{attributes,indices:indexAccessor,material}]})-1;
 const node=g.nodes.push({mesh,name:`Library static shelf ${name}`})-1;
 scene.nodes.push(node);
 batches.push({material:name,parts:parts.length,triangles:indices.length/3,bounds:{min,max}});
}

const prior=Buffer.concat(blocks),priorViews=g.bufferViews;
const {binary,views,accessors}=compactGlbStreams(g,prior);
const file=`${directory}/library-shelf-batches.glb`;
await mkdir(directory,{recursive:true});await writeGlb(file,g,binary);
const candidate=await readGlb(file);
const count=value=>({primitives:value.meshes.reduce((sum,mesh)=>sum+mesh.primitives.length,0),
 triangles:value.meshes.flatMap(mesh=>mesh.primitives).reduce((sum,p)=>sum+value.accessors[p.indices].count/3,0)});
const before=count(source.json),after=count(candidate.json);
assert.equal(before.triangles,after.triangles);assert.equal(before.primitives-after.primitives,22);
for(const [id,values] of expected)assert.deepEqual(candidate.accessor(accessors.get(id)),values);
for(const [before,after] of views){
 const old=priorViews[before].extensions?.EXT_meshopt_compression??priorViews[before];
 const next=candidate.json.bufferViews[after].extensions?.EXT_meshopt_compression??candidate.json.bufferViews[after];
 const start=old.byteOffset??0;
 assert(candidate.binary.subarray(next.byteOffset,next.byteOffset+next.byteLength).equals(prior.subarray(start,start+old.byteLength)));
}
for(const field of ['materials','samplers','textures'])assert.deepEqual(candidate.json[field],source.json[field]);
assert.deepEqual(candidate.json.nodes.slice(0,source.json.nodes.length),source.json.nodes);
const originalImages=source.json.images.map(image=>image.bufferView===undefined?image:{...image,bufferView:views.get(image.bufferView)});
assert.deepEqual(candidate.json.images,originalImages);
const validation={maxIssues:1000,externalResourceFunction:uri=>readFile(resolve(dirname(sourcePath),uri))};
const [baseline,result]=await Promise.all([source,candidate].map(asset=>validator.validateBytes(asset.bytes,validation)));
assert.equal(result.issues.numErrors,0,JSON.stringify(result.issues.messages.filter(message=>message.severity===0)));
const warningCodes=report=>report.issues.messages.filter(message=>message.severity===1).map(message=>message.code).sort();
assert.deepEqual(warningCodes(result),warningCodes(baseline));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={scope:'Local static book spine/cover art batching. Interactable display and checkout props, lightmap UVs, and original topology are preserved. Browser comparisons pending.',
 sourceUrl:metadata.glb,sourceSha256:hash(source.bytes),file,sha256:hash(candidate.bytes),sourceBytes:source.bytes.length,bytes:candidate.bytes.length,
 before,after,maxPositionRoundoffM,batches,validatorErrors:result.issues.numErrors,validatorWarnings:result.issues.numWarnings};
await writeFile('reports/LIBRARY_SHELF_BATCH_CANDIDATE_2026_12_04.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));

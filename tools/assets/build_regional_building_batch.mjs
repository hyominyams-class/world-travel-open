import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {MeshoptEncoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {compactGlbStreams} from '../architecture/compact_glb_streams.mjs';

const [place,rawOffset='0']=process.argv.slice(2);
const output=`output/map-optimization/regional-building-batches/${place}`;
assert(/^(rw_(kigali|musanze|kinigi)|ru_tiksi_town)$/.test(place??''),'Choose a surveyed city with merge candidates');
const {results}=JSON.parse(await readFile('reports/REGIONAL_BUILDING_BATCH_SCREEN_2026_12_04.json'));
const row=results.find(item=>item.place===place);
const option=row.options.find(item=>item.meters===60&&item.offset===Number(rawOffset));
assert(option?.groups.length,'Choose a nonempty 60m candidate at offset 0 or 30');
const sourcePath='public'+row.source;
const source=await readGlb(sourcePath);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(source.bytes),row.sourceSha256,'Resurvey the changed base GLB');
const g=structuredClone(source.json),scene=g.scenes[g.scene??0];
assert(g.buffers[1]?.extensions?.EXT_meshopt_compression?.fallback);
assert(g.scenes.length===1&&!g.animations&&!g.skins&&!g.extensions);
assert(g.extensionsUsed.every(name=>name==='EXT_meshopt_compression'||name==='KHR_texture_basisu'));
const roots=new Map(scene.nodes.map(i=>[g.nodes[i].name,i]));
assert.equal(roots.size,scene.nodes.length);
const removed=new Set(),added=[],expected=new Map();
const blocks=[source.binary];
let physical=source.binary.length,logical=g.buffers[1].byteLength;
await MeshoptEncoder.ready;

function append(values,type,componentType,mode,bounds){
 const stride=values.BYTES_PER_ELEMENT*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type]);
 const count=values.byteLength/stride;
 const compressed=MeshoptEncoder.encodeGltfBuffer(new Uint8Array(values.buffer),count,stride,mode);
 const pad=(-physical)&3;
 blocks.push(Buffer.alloc(pad),compressed);physical+=pad;
 logical=(logical+3)&~3;
 const codec={buffer:0,byteOffset:physical,byteLength:compressed.length,byteStride:stride,count,mode};
 const view={buffer:1,byteOffset:logical,byteLength:values.byteLength,target:mode==='ATTRIBUTES'?34962:34963,
  extensions:{EXT_meshopt_compression:codec}};
 if(mode==='ATTRIBUTES')view.byteStride=stride;
 const bufferView=g.bufferViews.push(view)-1;
 const accessor=g.accessors.push({bufferView,componentType,count,type,...bounds})-1;
 physical+=compressed.length;logical+=values.byteLength;
 expected.set(accessor,values);
 return accessor;
}

for(const [index,names] of option.groups.entries()){
 const parts=names.map(name=>{
  const id=roots.get(name),node=g.nodes[id];
  assert(node&&!removed.has(id)&&!node.matrix&&!node.translation&&!node.rotation&&!node.scale&&!node.children?.length);
  removed.add(id);
  const [part,...rest]=g.meshes[node.mesh].primitives;
  assert(!rest.length&&(part.mode??4)===4&&part.indices!==undefined&&!part.targets&&!part.extensions);
  return part;
 });
 const material=parts[0].material,fields=Object.keys(parts[0].attributes).sort();
 const indices=[],data=Object.fromEntries(fields.map(field=>[field,[]]));
 let vertices=0;
 for(const part of parts){
  assert.equal(part.material,material);
  assert.deepEqual(Object.keys(part.attributes).sort(),fields);
  const count=g.accessors[part.attributes.POSITION].count;
  for(const field of fields){
   const accessor=g.accessors[part.attributes[field]];
   assert.equal(accessor.componentType,5126);
   assert.equal(accessor.type,g.accessors[parts[0].attributes[field]].type);
   assert.equal(accessor.count,count);
   for(const value of source.accessor(part.attributes[field]))data[field].push(value);
  }
  for(const value of source.accessor(part.indices)){assert(value<count);indices.push(vertices+value);}
  vertices+=count;
 }
 const attributes={};
 for(const field of fields){
  const type=g.accessors[parts[0].attributes[field]].type,values=Float32Array.from(data[field]);
  const bounds=field==='POSITION'?{
   min:[0,1,2].map(axis=>Math.min(...parts.map(part=>g.accessors[part.attributes[field]].min[axis]))),
   max:[0,1,2].map(axis=>Math.max(...parts.map(part=>g.accessors[part.attributes[field]].max[axis]))),
  }:undefined;
  attributes[field]=append(values,type,5126,'ATTRIBUTES',bounds);
 }
 const wide=vertices>65536,values=wide?Uint32Array.from(indices):Uint16Array.from(indices);
 const primitive={attributes,material,indices:append(values,'SCALAR',wide?5125:5123,'INDICES')};
 const mesh=g.meshes.push({primitives:[primitive]})-1;
 added.push(g.nodes.push({name:`Spatial ${g.materials[material].name} batch ${index}`,mesh})-1);
}

scene.nodes=[...scene.nodes.filter(i=>!removed.has(i)),...added];
assert.equal(scene.nodes.length,option.primitives);

// Drop old streams only when neither a retained mesh nor a texture references them.
// Copy every remaining stored stream without re-encoding.
const priorBinary=Buffer.concat(blocks),priorViews=g.bufferViews;
g.nodes=scene.nodes.map(i=>g.nodes[i]);
assert(g.nodes.every(node=>!node.children?.length&&node.skin===undefined&&!node.extensions));
g.meshes=g.nodes.map((node,i)=>{
 const mesh=structuredClone(g.meshes[node.mesh]);node.mesh=i;return mesh;
});
scene.nodes=g.nodes.map((_,i)=>i);
const {binary,accessors,views}=compactGlbStreams(g,priorBinary);
await mkdir(output,{recursive:true});
const candidateFile=`${output}/cell-60-offset-${rawOffset}.glb`;
await writeGlb(candidateFile,g,binary);
const candidate=await readGlb(candidateFile);
for(const [id,values] of expected)assert.deepEqual(candidate.accessor(accessors.get(id)),Array.from(values));
for(const [before,after] of views){
 const old=priorViews[before].extensions?.EXT_meshopt_compression??priorViews[before];
 const next=candidate.json.bufferViews[after].extensions?.EXT_meshopt_compression??candidate.json.bufferViews[after];
 const start=old.byteOffset??0,end=start+old.byteLength;
 assert(candidate.binary.subarray(next.byteOffset,next.byteOffset+next.byteLength).equals(priorBinary.subarray(start,end)));
}
const counted=asset=>asset.scenes[asset.scene??0].nodes.reduce((total,i)=>total+asset.meshes[asset.nodes[i].mesh].primitives
 .reduce((triangles,primitive)=>triangles+asset.accessors[primitive.indices].count/3,0),0);
assert.equal(counted(candidate.json),counted(source.json));
for(const key of ['materials','textures','samplers'])assert.deepEqual(candidate.json[key],source.json[key]);
assert.deepEqual(candidate.json.images,source.json.images.map(image=>image.bufferView===undefined?image:{...image,bufferView:views.get(image.bufferView)}));
const validation={maxIssues:1000,externalResourceFunction:uri=>readFile(resolve(dirname(sourcePath),uri))};
const [baseline,check]=await Promise.all([source,candidate].map(asset=>validator.validateBytes(asset.bytes,validation)));
assert.equal(check.issues.numErrors,0,JSON.stringify(check.issues.messages.filter(message=>message.severity===0)));
const warnings=report=>report.issues.messages.filter(message=>message.severity===1).map(message=>message.code).sort();
assert.deepEqual(warnings(check),warnings(baseline));
const result={place,source:row.source,sourceSha256:row.sourceSha256,file:candidateFile,sha256:hash(candidate.bytes),
 sourceBytes:source.bytes.length,bytes:candidate.bytes.length,originalPrimitives:row.primitives,primitives:scene.nodes.length,
 triangles:counted(candidate.json),exactRoundTripAccessors:expected.size,validatorErrors:check.issues.numErrors,
 validatorWarnings:check.issues.numWarnings,sourceValidatorWarnings:baseline.issues.numWarnings};
await writeFile(`${output}/cell-60-offset-${rawOffset}.json`,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));

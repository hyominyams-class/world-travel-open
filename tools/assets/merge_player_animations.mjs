// Lossless packing: retain one supplied skin and append only animation samples.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { readGlb, writeGlb } from '../architecture/glb_geometry.mjs';
import { validateBytes } from 'gltf-validator';

const report=[];
const config=process.argv[2]?JSON.parse(await fs.readFile(process.argv[2],'utf8')):null;
for(const sex of config?[config.id]:['woman','man']) {
  const paths=config?.paths??['-idle','','-run'].map(s=>`public/assets/characters/meshy-temp-${sex}${s}.glb`);
  const sources=[];
  for(const path of paths)sources.push(await readGlb(path));
  const base=sources[0],json=structuredClone(base.json);
  const chunks=[base.binary];let length=base.binary.length;
  for(const source of sources.slice(1)) {
    // Reject incompatible rigs or appearance instead of silently retargeting.
    for(const key of ['nodes','meshes','skins','materials','images','textures','samplers'])assert.deepEqual(source.json[key],base.json[key]);
    const geometry=new Set();
    for(const mesh of json.meshes)for(const p of mesh.primitives){Object.values(p.attributes).forEach(i=>geometry.add(i));if(p.indices!==undefined)geometry.add(p.indices);}
    for(const skin of json.skins)geometry.add(skin.inverseBindMatrices);
    for(const i of geometry)assert.deepEqual(source.accessor(i),base.accessor(i));
    for(const image of json.images){const a=base.json.bufferViews[image.bufferView],b=source.json.bufferViews[image.bufferView];assert.deepEqual(base.binary.subarray(a.byteOffset??0,(a.byteOffset??0)+a.byteLength),source.binary.subarray(b.byteOffset??0,(b.byteOffset??0)+b.byteLength));}
    const accessors=new Map(),views=new Map();
    const copyAccessor=index=>{
      if(accessors.has(index))return accessors.get(index);
      const accessor=structuredClone(source.json.accessors[index]);
      assert(!accessor.sparse,'Sparse animation accessor unsupported');
      const original=accessor.bufferView;
      if(!views.has(original)) {
        const view=structuredClone(source.json.bufferViews[original]);
        assert(!view.extensions && view.buffer===0,'Compressed/external animation buffer unsupported');
        const pad=Buffer.alloc((4-length%4)%4);chunks.push(pad);length+=pad.length;
        const bytes=source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
        view.byteOffset=length;chunks.push(bytes);length+=bytes.length;
        views.set(original,json.bufferViews.length);json.bufferViews.push(view);
      }
      accessor.bufferView=views.get(original);
      accessors.set(index,json.accessors.length);json.accessors.push(accessor);
      return accessors.get(index);
    };
    for(const original of source.json.animations) {
      const animation=structuredClone(original);
      for(const sampler of animation.samplers){sampler.input=copyAccessor(sampler.input);sampler.output=copyAccessor(sampler.output);}
      json.animations.push(animation);
    }
  }
  if(config?.referenceIdle){
    // No idle was supplied: hold the authored bind pose, not a walking/drinking frame.
    const add=(values,type)=>{const bytes=Buffer.from(new Float32Array(values).buffer);const pad=Buffer.alloc((4-length%4)%4);chunks.push(pad);length+=pad.length;const bufferView=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length});chunks.push(bytes);length+=bytes.length;const index=json.accessors.length;json.accessors.push({bufferView,componentType:5126,count:2,type,...(type==='SCALAR'?{min:[0],max:[1]}:{})});return index;};
    const input=add([0,1],'SCALAR'),samplers=[],channels=[];
    for(const c of base.json.animations[0].channels){
      const {node,path}=c.target;const value=json.nodes[node][path];
      assert(value,`Missing authored rest ${path}`);
      const output=add([...value,...value],path==='rotation'?'VEC4':'VEC3');
      channels.push({sampler:samplers.length,target:{node,path}});samplers.push({input,output,interpolation:'LINEAR'});
    }
    json.animations.push({name:'Idle_ReferencePose',samplers,channels});
  }
  json.buffers=[{byteLength:length}];
  const output=config?.output??`public/assets/characters/player-${sex}-combined.glb`;
  await writeGlb(output,json,Buffer.concat(chunks));
  const packed=await readGlb(output);
  // Exact sample/timing/target comparison for every channel of every motion.
  for(const [i,source] of sources.entries()) {
    const expected=source.json.animations[0],actual=packed.json.animations[i];
    assert.deepEqual(actual.channels,expected.channels);
    assert.equal(actual.name,expected.name);
    for(const [s,sampler] of expected.samplers.entries()) {
      assert.equal(actual.samplers[s].interpolation,sampler.interpolation);
      for(const field of ['input','output'])assert.deepEqual(packed.accessor(actual.samplers[s][field]),source.accessor(sampler[field]));
    }
  }
  const validation=await validateBytes(new Uint8Array(packed.bytes));
  assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues));
  report.push({sex,output,beforeBytes:sources.reduce((n,s)=>n+s.bytes.length,0),afterBytes:packed.bytes.length,meshes:json.meshes.length,skins:json.skins.length,images:json.images.length,clips:json.animations.map(a=>a.name),exactSamples:true,errors:validation.issues.numErrors,warnings:validation.issues.numWarnings});
}
await fs.writeFile(config?.report??'reports/PLAYER_PACKING.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));

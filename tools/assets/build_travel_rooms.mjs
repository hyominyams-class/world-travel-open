// Offline variants for the performance tier. Use the same codec prefix as build_travel_lite.mjs.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,basename,dirname} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {MeshoptEncoder} from 'meshoptimizer';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import validator from 'gltf-validator';

const sharp=createRequire(import.meta.url)(resolve(process.argv[2]??'/tmp/city-codecs','node_modules/sharp'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const folder='/assets/travel-rooms/';
await mkdir('public'+folder,{recursive:true});
const temp=await mkdtemp(join(tmpdir(),'travel-rooms-'));
const mappings={};
const save=async(bytes,ext)=>{
 const url=folder+hash(bytes)+'.'+ext;
 await writeFile('public'+url,bytes);
 return url;
};
await MeshoptEncoder.ready;
try{
 for(const place of ['apartment','cityhall','convenience','cafe','namsan','observatory','gangnam']){
  const meta=JSON.parse(await readFile('public/assets/life/'+place+'.json'));
  // Preserve the existing rest visit, range and sidecar geometry contracts.
  const url=meta.restExteriorLod?.url??meta.farArchitecture?.url??meta.cityGlb??meta.glb;
  const model=await readGlb('public'+url),g=model.json;
  assert(!g.animations&&!g.skins&&!g.nodes.some(n=>n.extensions?.EXT_mesh_gpu_instancing));
  const used=new Map();
  for(const mesh of g.meshes)for(const p of mesh.primitives){
   assert(!p.targets);
   for(const [key,id] of Object.entries(p.attributes))used.set(id,key);
   used.set(p.indices,'indices');
  }
  // Remove unreferenced accessors, including the apartment's retired high-detail tangent.
  const slots=new Map([...used.keys()].map((id,i)=>[id,i]));
  const oldViews=g.bufferViews;
  const keep=new Set(g.images?.map(i=>i.bufferView).filter(i=>i!==undefined));
  for(const id of used.keys())keep.add(g.accessors[id].bufferView);
  const replacements=new Map();
  for(const [id,key] of used){
   if(!['NORMAL','TANGENT'].includes(key))continue;
   const a=g.accessors[id],v=oldViews[a.bufferView],c=v.extensions?.EXT_meshopt_compression;
   const stride=key==='NORMAL'?12:16;
   if(!c||a.count<1000||a.componentType!==5126||c.byteStride!==stride||a.byteOffset||a.count!==c.count||a.min||a.max)continue;
   if(g.accessors.filter(other=>other.bufferView===a.bufferView).length!==1)continue;
   // Preserve UVs, positions, topology and vertex order. Round only unit vectors.
   const values=Float32Array.from(model.accessor(id));
   const filtered=MeshoptEncoder.encodeFilterExp(values,a.count,stride,12,'SharedVector');
   const packed=MeshoptEncoder.encodeGltfBuffer(filtered,a.count,stride,'ATTRIBUTES');
   if(packed.length<c.byteLength){c.filter='EXPONENTIAL';replacements.set(a.bufferView,packed);}
  }
  for(const image of g.images??[]){
   const v=oldViews[image.bufferView];
   const bytes=v?model.binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength):await readFile(join('public',dirname(url),image.uri));
   if(bytes.length<260000&&v)continue;
   const texture=sharp(bytes).resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true});
   const ext=image.mimeType==='image/webp'?'webp':image.mimeType==='image/png'?'png':'jpg';
   const out=await (ext==='webp'?texture.webp({quality:91}):ext==='png'?texture.png():texture.jpeg({quality:88,chromaSubsampling:'4:4:4'})).toBuffer();
   if(v){if(out.length<bytes.length)replacements.set(image.bufferView,out);}
   else image.uri=basename(await save(out.length<bytes.length?out:bytes,ext));
  }
  const ids=new Map(),chunks=[];let offset=0;
  g.bufferViews=[];
  for(const [id,view] of oldViews.entries()){
   if(!keep.has(id))continue;
   const r=view.extensions?.EXT_meshopt_compression??view;
   assert.equal(r.buffer,0);
   const start=r.byteOffset??0,data=replacements.get(id)??model.binary.subarray(start,start+r.byteLength);
   const pad=(-offset)&3;
   chunks.push(Buffer.alloc(pad),data);
   r.byteOffset=offset+pad;r.byteLength=data.length;offset=r.byteOffset+r.byteLength;
   ids.set(id,g.bufferViews.push(view)-1);
  }
  g.buffers[0].byteLength=offset;
  g.accessors=[...slots.keys()].map(id=>{const a=g.accessors[id];assert(!a.sparse);a.bufferView=ids.get(a.bufferView);return a;});
  for(const m of g.meshes)for(const p of m.primitives){
   p.indices=slots.get(p.indices);
   for(const k of Object.keys(p.attributes))p.attributes[k]=slots.get(p.attributes[k]);
  }
  for(const image of g.images??[])if(image.bufferView!==undefined)image.bufferView=ids.get(image.bufferView);
  const file=join(temp,place+'.glb');
  await writeGlb(file,g,Buffer.concat(chunks));
  const bytes=await readFile(file);
  const before=gzipSync(model.bytes).length,after=gzipSync(bytes).length;
  console.log(place,before,after);
  if(after>before*.95)continue;
  const {issues}=await validator.validateBytes(bytes,{externalResourceFunction:uri=>readFile('public'+folder+uri)});
  assert.equal(issues.numErrors,0,JSON.stringify(issues.messages.filter(m=>m.severity===0).slice(0,3)));
  mappings[url]=await save(bytes,'glb');
 }
 await writeFile('src/life/travelRooms.generated.json',JSON.stringify(mappings,null,2)+'\n');
}finally{await rm(temp,{recursive:true,force:true});}

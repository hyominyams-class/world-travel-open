/** Preserve the shipped quantized vertex values; simplify only connectivity. */
import fs from 'node:fs/promises';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {MeshoptSimplifier as S,MeshoptEncoder as E} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
await Promise.all([S.ready,E.ready]);
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const id=process.argv.find(arg=>arg.startsWith('--id='))?.slice(5)??'coupe';
assert(['coupe','jeep','audi'].includes(id),'Unknown traffic model');
const sourceUrl=`/assets/life/traffic-meshy-v1/${id}.glb`,source=await readGlb('public'+sourceUrl),g=source.json;
assert(!g.skins?.length&&!g.animations?.length);const family={sourceUrl,sha256:hash(source.bytes),parts:[],levels:[]};
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},formats={5120:[1,'setInt8'],5121:[1,'setUint8'],5122:[2,'setInt16'],5123:[2,'setUint16'],5125:[4,'setUint32'],5126:[4,'setFloat32']};
const normalized=(values,a)=>Float32Array.from(values,v=>!a.normalized?v:Math.max(a.componentType===5120||a.componentType===5122?-1:0,v/({5120:127,5121:255,5122:32767,5123:65535}[a.componentType])));
const folder='public/assets/life/traffic-meshy-v1/lods';await fs.mkdir(folder,{recursive:true});
const targets=id==='jeep'?[[1,.20,.006],[2,.065,.012]]:[[1,.5,.002],[2,.2,.004]];
for(const[level,ratio,limit]of targets){
 const json={asset:{version:'2.0',generator:'3d-city quantization-preserving traffic LOD'},scene:g.scene??0,scenes:structuredClone(g.scenes),nodes:structuredClone(g.nodes),meshes:[],accessors:[],bufferViews:[],buffers:[],extensionsUsed:['EXT_meshopt_compression','KHR_mesh_quantization'],extensionsRequired:['EXT_meshopt_compression','KHR_mesh_quantization']};
 const chunks=[];let length=0,fallback=0;const parts=[];
 const append=bytes=>{const pad=(-length)&3;chunks.push(Buffer.alloc(pad));length+=pad;const at=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return at;};
 const accessor=(values,a,index=false,position=false)=>{
  const width=widths[a.type],[size,set]=formats[a.componentType];assert(width&&size);
  const count=values.length/width,stride=Math.ceil(width*size/4)*4,bytes=new Uint8Array(count*stride),view=new DataView(bytes.buffer);
  for(let i=0;i<count;i++)for(let k=0;k<width;k++)view[set](i*stride+k*size,values[i*width+k],true);
  const packed=E.encodeGltfBuffer(bytes,count,stride,index?'TRIANGLES':'ATTRIBUTES');
  const bufferView={buffer:1,byteOffset:fallback,byteLength:bytes.length,...(!index?{byteStride:stride}:{}),target:index?34963:34962,extensions:{EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode:index?'TRIANGLES':'ATTRIBUTES'}}};fallback+=bytes.length;
  const out={bufferView:json.bufferViews.push(bufferView)-1,componentType:a.componentType,type:a.type,count,...(a.normalized?{normalized:true}:{})};
  if(position){out.min=Array(width).fill(Infinity);out.max=Array(width).fill(-Infinity);for(let i=0;i<values.length;i++){const k=i%width;out.min[k]=Math.min(out.min[k],values[i]);out.max[k]=Math.max(out.max[k],values[i]);}}
  return json.accessors.push(out)-1;
 };
 for(const[mi,mesh]of g.meshes.entries()){
  const next={name:mesh.name,primitives:[]};json.meshes.push(next);
  for(const[pi,p]of mesh.primitives.entries()){
   assert((p.mode??4)===4&&!p.targets&&!p.extensions);
   const raw=Object.fromEntries(Object.entries(p.attributes).map(([name,ai])=>[name,source.accessor(ai)]));
   const values=Object.fromEntries(Object.entries(p.attributes).map(([name,ai])=>[name,normalized(raw[name],g.accessors[ai])]));
   const positions=values.POSITION,indices=Uint32Array.from(source.accessor(p.indices));
   const names=['NORMAL','TEXCOORD_0','COLOR_0',...(id==='jeep'?['TANGENT']:[])].filter(name=>values[name]),weights=names.flatMap(name=>Array(widths[g.accessors[p.attributes[name]].type]).fill(name==='NORMAL'?.05:name==='TEXCOORD_0'?.01:name==='TANGENT'?.015:.1));
   const stride=weights.length,appearance=new Float32Array(positions.length/3*stride);
   for(let v=0;v<positions.length/3;v++){let offset=0;for(const name of names){const width=widths[g.accessors[p.attributes[name]].type];for(let k=0;k<width;k++)appearance[v*stride+offset++]=values[name][v*width+k];}}
   const[reduced,error]=S.simplifyWithAttributes(indices,positions,3,appearance,stride,weights,null,Math.max(3,Math.floor(indices.length*ratio/3)*3),limit,id==='jeep'?['LockBorder','Permissive','Prune']:['LockBorder']);
   const[remap,count]=S.compactMesh(reduced),out={attributes:{},indices:accessor(reduced,{type:'SCALAR',componentType:5125},true)};
   for(const[name,sourceValues]of Object.entries(raw)){
    const a=g.accessors[p.attributes[name]],width=widths[a.type],compact=new Array(count*width);
    for(let v=0;v<remap.length;v++)if(remap[v]!==0xffffffff)for(let k=0;k<width;k++)compact[remap[v]*width+k]=sourceValues[v*width+k];
    out.attributes[name]=accessor(compact,a,false,name==='POSITION');
   }
   next.primitives.push(out);parts.push({id:`/meshes/${mi}/primitives/${pi}`,sourceVertices:positions.length/3,sourceIndices:indices.length,vertices:count,indices:reduced.length,localError:error*S.getScale(positions,3),material:g.materials[p.material]?.name});
  }
 }
 json.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
 const temp=`${folder}/${id}-${level}.tmp.glb`;await writeGlb(temp,json,Buffer.concat(chunks));
 const result=await readGlb(temp),validation=await validator.validateBytes(new Uint8Array(result.bytes),{maxIssues:1000});
 assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages));assert.equal(validation.issues.numWarnings,0,JSON.stringify(validation.issues.messages));
 for(const m of result.json.meshes)for(const p of m.primitives)assert(result.accessor(p.indices).every(i=>i<result.json.accessors[p.attributes.POSITION].count));
 const sha256=hash(result.bytes),url=`/assets/life/traffic-meshy-v1/lods/${id}-lod${level}-${sha256.slice(0,12)}.glb`;await fs.rename(temp,'public'+url);
 family.levels.push({url,sha256,bytes:result.bytes.length,decodedBufferBytes:fallback,parts});
 if(level===1)family.parts=parts.map(({id,sourceVertices,sourceIndices,material})=>({id,sourceVertices,sourceIndices,material}));
 console.log({level,bytes:result.bytes.length,decodedBufferBytes:fallback,parts});
}
assert.equal(hash(await fs.readFile('public'+sourceUrl)),family.sha256,'Source changed while building');
const manifestFile='src/life/trafficLods.generated.json';
if(process.argv.includes('--apply')){
 const manifest=JSON.parse(await fs.readFile(manifestFile,'utf8'));
 manifest.families[id]=family;
 await fs.writeFile(manifestFile+'.tmp',JSON.stringify(manifest,null,2)+'\n');
 await fs.rename(manifestFile+'.tmp',manifestFile);
}
const reportFile=id==='coupe'?'reports/TRAFFIC_LOD_BUILD_2026_12_03.json':`reports/TRAFFIC_LOD_${id.toUpperCase()}_BUILD_2026_12_03.json`;
await fs.writeFile(reportFile,JSON.stringify({scope:'Geometry candidate; raw quantized attributes, node transforms and source retained. Visual/runtime acceptance separate.',families:{[id]:family}},null,2)+'\n');

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import {readGlb,writeGlb,connectedComponents} from './glb_geometry.mjs';
const out='public/assets/life/architecture-surfaces';await fs.mkdir(out,{recursive:true});
const records=[];
for(const [place,file,width,kind,period] of [['convenience','convenience',2.5,'porcelain',1.2],['library','library',6.8,'limestone',[1.25,1]],['cafe','cafe',7.9,'cement',[1.3,1.25]]]){
 const source=await readGlb(`public/assets/life/${file}.glb`),g=structuredClone(source.json);let bin=Buffer.from(source.binary);
 const append=(bytes,target)=>{const pad=Buffer.alloc((4-bin.length%4)%4);bin=Buffer.concat([bin,pad]);const i=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:bytes.length,...(target?{target}:{})});bin=Buffer.concat([bin,bytes]);return i;};
 const accessor=(values,components,type=5126)=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>type===5126?b.writeFloatLE(v,i*4):b.writeUInt32LE(v,i*4));const i=g.accessors.length;g.accessors.push({bufferView:append(b,components===1?34963:34962),componentType:type,count:values.length/components,type:components===1?'SCALAR':`VEC${components}`});return i;};
 const valuesByAccessor=new Map();
 const tangents=(p,originalIndices)=>{
  const pos=source.accessor(p.attributes.POSITION),norm=source.accessor(p.attributes.NORMAL),tex=valuesByAccessor.get(p.attributes.TEXCOORD_0),idx=originalIndices;
  const a=new Float64Array(pos.length),b=new Float64Array(pos.length);
  for(let i=0;i<idx.length;i+=3){const [i0,i1,i2]=idx.slice(i,i+3),s1=tex[i1*2]-tex[i0*2],s2=tex[i2*2]-tex[i0*2],t1=tex[i1*2+1]-tex[i0*2+1],t2=tex[i2*2+1]-tex[i0*2+1],det=s1*t2-s2*t1;if(Math.abs(det)<1e-12)continue;for(let k=0;k<3;k++){const e1=pos[i1*3+k]-pos[i0*3+k],e2=pos[i2*3+k]-pos[i0*3+k],u=(e1*t2-e2*t1)/det,v=(e2*s1-e1*s2)/det;for(const vertex of [i0,i1,i2]){a[vertex*3+k]+=u;b[vertex*3+k]+=v;}}}
  const result=[];for(let i=0;i<pos.length;i+=3){const n=norm.slice(i,i+3),dot=n.reduce((v,x,k)=>v+x*a[i+k],0);let t=n.map((x,k)=>a[i+k]-x*dot),len=Math.hypot(...t);if(len<1e-10){t=Math.abs(n[1])<.9?[-n[2],0,n[0]]:[0,n[2],-n[1]];len=Math.hypot(...t);}t=t.map(v=>v/len);const cross=[n[1]*t[2]-n[2]*t[1],n[2]*t[0]-n[0]*t[2],n[0]*t[1]-n[1]*t[0]];result.push(...t,cross.reduce((v,x,k)=>v+x*b[i+k],0)<0?-1:1);}p.attributes.TANGENT=accessor(result,4);
 };
 const textures=new Map();
 const texture=async(name)=>{if(textures.has(name))return textures.get(name);const image=g.images.length;g.images.push({name,mimeType:'image/png',bufferView:append(await fs.readFile(`assets-src/textures/architecture-surfaces/${name}.png`))});g.samplers??=[];const sampler=g.samplers.length;g.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497});const i=g.textures.length;g.textures.push({sampler,source:image});textures.set(name,i);return i;};
 const makeMaterial=async(original,kind,name)=>{const m=structuredClone(original);m.name=name;const p=m.pbrMetallicRoughness;p.baseColorFactor=[1,1,1,1];p.baseColorTexture={index:await texture(kind+'-color')};p.metallicFactor=0;p.roughnessFactor=1;p.metallicRoughnessTexture={index:await texture(kind+'-orm')};m.normalTexture={index:await texture(kind+'-normal'),scale:1};const i=g.materials.length;g.materials.push(m);return i;};
 const uv=(p,n,period)=>{assert(!n.matrix&&!n.rotation&&!n.scale,'Explicit transform support required');const pu=Array.isArray(period)?period[0]:period,pv=Array.isArray(period)?period[1]:period;const pos=source.accessor(p.attributes.POSITION),normal=source.accessor(p.attributes.NORMAL),t=n.translation??[0,0,0],values=[];for(let i=0;i<pos.length;i+=3){const [x,y,z]=pos.slice(i,i+3).map((v,a)=>v+t[a]);const [nx,ny,nz]=normal.slice(i,i+3).map(Math.abs);if(ny>=nx&&ny>=nz)values.push(x/pu,-z/pv);else if(nx>=nz)values.push(z/pu,-y/pv);else values.push(x/pu,-y/pv);}const id=accessor(values,2);valuesByAccessor.set(id,values);return id;};
 let floorCount=0;const changes=[],removedByMesh=new Map();
 for(const n of g.nodes){if(n.mesh===undefined)continue;const mesh=g.meshes[n.mesh];for(const p of [...mesh.primitives]){
  const mat=g.materials[p.material];
  if(mat.name==='grout'&&['library','cafe'].includes(place)){
   const idx=source.accessor(p.indices),pos=source.accessor(p.attributes.POSITION),t=n.translation??[0,0,0],depth=place==='library'?6:10.2;
   const components=connectedComponents(pos,idx).filter(c=>c.max[1]+t[1]<.01&&c.min[0]+t[0]>=-width/2-.01&&c.max[0]+t[0]<=width/2+.01&&c.min[2]+t[2]>=-depth/2-.01&&c.max[2]+t[2]<=depth/2+.01);
   assert.equal(components.length,place==='library'?10:12);
   const removed=new Set(components.flatMap(c=>c.triangles)),retained=[];for(let i=0;i<idx.length;i+=3)if(!removed.has(i))retained.push(...idx.slice(i,i+3));p.indices=accessor(retained,1,5125);removedByMesh.set(n.mesh,removed.size*3);changes.push({role:'floor joints',removedOverlappingTriangles:removed.size,preservedSpacing:period});
  }
  if(mat.name===(place==='cafe'?'cement':'stone')){
   const pos=source.accessor(p.attributes.POSITION),indices=source.accessor(p.indices);
   const floor=connectedComponents(pos,indices).filter(c=>Math.abs(c.max[0]-c.min[0]-width)<.001&&c.max[1]-c.min[1]<.15&&Math.abs(c.max[1]+(n.translation?.[1]??0))<.001);
   for(const component of floor){floorCount++;const selected=new Set(component.triangles),a=[],b=[];for(let i=0;i<indices.length;i+=3)(selected.has(i)?a:b).push(...indices.slice(i,i+3));assert(b.length>0);const q=structuredClone(p);p.indices=accessor(b,1,5125);q.indices=accessor(a,1,5125);q.material=await makeMaterial(mat,kind,`Architecture ${place} floor`);q.attributes.TEXCOORD_0=uv(q,n,period);tangents(q,a);mesh.primitives.push(q);changes.push({role:'floor',width,period,triangles:a.length/3,tileSize:kind==='porcelain'?period/2:null});}
  }
  if(place==='cafe'&&mat.name==='terrazzo'){p.material=await makeMaterial(mat,'terrazzo','Architecture terrazzo countertop');p.attributes.TEXCOORD_0=uv(p,n,.4);tangents(p,source.accessor(p.indices));changes.push({role:'countertop',period:.4});}
  if(place==='cafe'&&/^tile\d$/.test(mat.name)){mat.normalTexture={index:await texture('glaze-normal'),scale:1};p.attributes.TEXCOORD_0=uv(p,n,.25);tangents(p,source.accessor(p.indices));}
 }}
 assert.equal(floorCount,1);g.buffers[0].byteLength=bin.length;
 // Existing geometry, UV1 bake charts and nodes are untouched; only floor triangle ownership and surface UV0 change.
 assert.deepEqual(g.nodes,source.json.nodes);assert(bin.subarray(0,source.binary.length).equals(source.binary));
 for(let i=0;i<source.json.meshes.length;i++){const before=source.json.meshes[i],after=g.meshes[i];assert.equal(before.primitives.reduce((n,p)=>n+source.json.accessors[p.indices].count,0),after.primitives.reduce((n,p)=>n+g.accessors[p.indices].count,0)+(removedByMesh.get(i)??0));for(let j=0;j<before.primitives.length;j++)for(const attr of ['POSITION','NORMAL','TEXCOORD_1'])assert.equal(after.primitives[j].attributes[attr],before.primitives[j].attributes[attr]);}
 const temporary=`${out}/${place}.next.glb`;await writeGlb(temporary,g,bin);const bytes=await fs.readFile(temporary),hash=crypto.createHash('sha256').update(bytes).digest('hex');const validation=await validator.validateBytes(bytes,{maxIssues:100});assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues));const sourceValidation=await validator.validateBytes(source.bytes,{maxIssues:100});assert(validation.issues.numWarnings<=sourceValidation.issues.numWarnings);const filename=`${place}-${hash.slice(0,12)}.glb`;await fs.rename(temporary,`${out}/${filename}`);
 const metaPath=`public/assets/life/${place}.json`,meta=JSON.parse(await fs.readFile(metaPath,'utf8'));meta.glb=`/assets/life/architecture-surfaces/${filename}`;await fs.writeFile(metaPath,JSON.stringify(meta,null,2)+'\n');
 records.push({place,source:`public/assets/life/${file}.glb`,output:`${out}/${filename}`,sha256:hash,changes,preservation:{nodes:true,originalBinary:true,triangleCountExceptReplacedJoints:true,lightmapUV:true},sourceWarnings:sourceValidation.issues.numWarnings,validation:validation.issues});
}
await fs.writeFile('reports/INTERIOR_SURFACES.json',JSON.stringify({records},null,2)+'\n');console.log(records.map(r=>({place:r.place,errors:r.validation.numErrors,warnings:r.validation.numWarnings,changes:r.changes})));

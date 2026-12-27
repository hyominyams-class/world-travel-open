/** Geometry-only LODs. Keep source GLBs untouched; lock seams/borders, never prune components. */
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {MeshoptSimplifier,MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import validator from 'gltf-validator';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import {simplifyEvergreenLeaves} from './evergreen_leaf_lod.mjs';
import {simplifyDrySeeds} from './dry_seed_lod.mjs';
await Promise.all([MeshoptSimplifier.ready,MeshoptEncoder.ready,MeshoptDecoder.ready]);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const authored=['round-planter','planted-trough','ornamental-grass'];
const selected=process.argv.find(arg=>arg.startsWith('--asset='))?.slice('--asset='.length);
const apply=!selected||process.argv.includes('--apply');
const seedShape=process.argv.includes('--seed-shape');
const leafShape=process.argv.includes('--leaf-shape');
assert(!selected||[...authored,'evergreen-shrub'].includes(selected)||leafShape&&selected==='multi-stem-tree','Unknown scenery asset');
assert(!seedShape||!apply&&['round-planter','ornamental-grass'].includes(selected),'Dry-seed geometry is a local LOD2 trial');
assert(!leafShape||!apply&&['planted-trough','multi-stem-tree','evergreen-shrub'].includes(selected),'Foliage geometry is a local trial for twelve-face authored leaves');
const output=apply?'public/assets/scenery-kit-v1/lods':leafShape?
 `output/map-optimization/${selected==='evergreen-shrub'?'evergreen-shrub-indices':'myeongdong-foliage-lods'}`:'output/map-optimization/scenery-lod-candidates';
await fs.mkdir(output,{recursive:true});
const reportFile=process.argv.find(arg=>arg.startsWith('--report='))?.slice(9)??'reports/SCENERY_LOD_BUILD_2026_12_03.json';
const families={},accepted={};
for(const id of selected?[selected]:authored){
 const sourceUrl=`/assets/scenery-kit-v1/${id}.glb`,source=await readGlb('public'+sourceUrl),g=source.json;
 assert(!g.skins?.length&&!g.animations?.length);
 const family={sourceUrl,sha256:hash(source.bytes),levels:[],parts:[]};
 const indexBlocks=[],indexRanges=[];
 let indexBytes=0;
 for(const [level,ratio,limit]of [[1,.5,.001],[2,.2,.004]]){
  const generator=seedShape&&level===2?'3d-city three-ring dry seed LOD':leafShape||id==='evergreen-shrub'?'3d-city evergreen leaf geometry LOD':'3d-city locked-border geometry LOD';
  const json={asset:{version:'2.0',generator},scene:g.scene??0,scenes:structuredClone(g.scenes),nodes:structuredClone(g.nodes),meshes:[],accessors:[],bufferViews:[],buffers:[],extensionsUsed:['EXT_meshopt_compression'],extensionsRequired:['EXT_meshopt_compression']};
  const chunks=[];let length=0,fallback=0;const parts=[];
  const append=bytes=>{const pad=(-length)&3;chunks.push(Buffer.alloc(pad));length+=pad;const at=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return at;};
  const accessor=(values,type,index=false)=>{
   const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type],count=values.length/size,stride=size*4;
   const bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength),packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,index?'TRIANGLES':'ATTRIBUTES');
   const view={buffer:1,byteOffset:fallback,byteLength:bytes.length,...(!index?{byteStride:stride}:{}),target:index?34963:34962,extensions:{EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode:index?'TRIANGLES':'ATTRIBUTES'}}};fallback+=bytes.length;
   const a={bufferView:json.bufferViews.push(view)-1,componentType:index?5125:5126,count,type};
   if(type==='VEC3'&&!index){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<values.length;i++){const k=i%3;a.min[k]=Math.min(a.min[k],values[i]);a.max[k]=Math.max(a.max[k],values[i]);}}
   return json.accessors.push(a)-1;
  };
  for(const [mi,mesh]of g.meshes.entries()){
   const next={name:mesh.name,primitives:[]};json.meshes.push(next);
   for(const [pi,p]of mesh.primitives.entries()){
    assert((p.mode??4)===4&&!p.targets&&!p.extensions,'Only static triangle primitives supported');
    const attributes={};for(const [semantic,ai]of Object.entries(p.attributes)){
     const a=g.accessors[ai];assert.equal(a.componentType,5126,`${id}: attribute needs explicit normalization support`);
     attributes[semantic]=Float32Array.from(source.accessor(ai));
    }
    const indices=Uint32Array.from(source.accessor(p.indices)),positions=attributes.POSITION;
    const names=['NORMAL','TEXCOORD_0','COLOR_0'].filter(n=>attributes[n]),weights=names.flatMap(n=>Array(g.accessors[p.attributes[n]].type==='VEC4'?4:n==='TEXCOORD_0'?2:3).fill(n==='NORMAL'?.05:n==='TEXCOORD_0'?.01:.1));
    const stride=weights.length,appearance=new Float32Array(positions.length/3*stride);
    for(let v=0;v<positions.length/3;v++){let offset=0;for(const name of names){const width=attributes[name].length/(positions.length/3);for(let k=0;k<width;k++)appearance[v*stride+offset++]=attributes[name][v*width+k];}}
    const material=g.materials[p.material]?.name;
    let reduced,localError;
    if(seedShape&&level===2&&material==='Dry seed'){
     const seed=simplifyDrySeeds(positions,indices);
     reduced=seed.indices;localError=seed.localError;
    }else if((leafShape||id==='evergreen-shrub')&&material==='Leaf'){
     const leaf=simplifyEvergreenLeaves(positions,indices,attributes.COLOR_0,level===1?8:5);
     reduced=leaf.indices;localError=leaf.localError;
     if(leafShape){
      assert(reduced.every(index=>index<positions.length/3));
      const sourceIndices=new Uint8Array(reduced.buffer);
      const encoded=Buffer.from(MeshoptEncoder.encodeGltfBuffer(sourceIndices,reduced.length,4,'INDICES'));
      const decoded=new Uint8Array(sourceIndices.length);
      MeshoptDecoder.decodeGltfBuffer(decoded,reduced.length,4,encoded,'INDICES');
      assert.deepEqual(decoded,sourceIndices);
      indexBlocks.push(encoded);
      indexRanges.push({level,id:`/meshes/${mi}/primitives/${pi}`,offset:indexBytes,bytes:encoded.length,count:reduced.length,localError});
      indexBytes+=encoded.length;
     }
    }else if(leafShape){
     // Keep the branch structure, container, soil and flower geometry intact.
     reduced=indices;localError=0;
    }else{
     const [geometry,error]=stride?MeshoptSimplifier.simplifyWithAttributes(indices,positions,3,appearance,stride,weights,null,Math.max(3,Math.floor(indices.length*ratio/3)*3),limit,['LockBorder']):MeshoptSimplifier.simplify(indices,positions,3,Math.max(3,Math.floor(indices.length*ratio/3)*3),limit,['LockBorder']);
     reduced=geometry;localError=error*MeshoptSimplifier.getScale(positions,3);
    }
    const [remap,count]=MeshoptSimplifier.compactMesh(reduced),out={attributes:{},indices:accessor(reduced,'SCALAR',true)};
    for(const [semantic,values]of Object.entries(attributes)){
     const a=g.accessors[p.attributes[semantic]],width=values.length/(positions.length/3),compact=new Float32Array(count*width);
     for(let v=0;v<remap.length;v++)if(remap[v]!==0xffffffff)for(let k=0;k<width;k++)compact[remap[v]*width+k]=values[v*width+k];
     out.attributes[semantic]=accessor(compact,a.type);
    }
    next.primitives.push(out);
    parts.push({id:`/meshes/${mi}/primitives/${pi}`,sourceVertices:positions.length/3,sourceIndices:indices.length,indices:reduced.length,vertices:count,localError,material});
   }
  }
  json.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];
  const temp=`${output}/${id}-${level}.tmp.glb`;await writeGlb(temp,json,Buffer.concat(chunks));
  const result=await readGlb(temp),validation=await validator.validateBytes(new Uint8Array(result.bytes),{maxIssues:1000});
  assert.equal(validation.issues.numErrors,0,JSON.stringify(validation.issues.messages));assert.equal(validation.issues.numWarnings,0,JSON.stringify(validation.issues.messages));
  for(const mesh of result.json.meshes)for(const p of mesh.primitives){const values=result.accessor(p.indices);assert(values.every(i=>i<result.json.accessors[p.attributes.POSITION].count));}
  const sha256=hash(result.bytes),name=`${id}-lod${level}-${sha256.slice(0,12)}.glb`;
  const url=`/assets/scenery-kit-v1/lods/${name}`,location=`${output}/${name}`;
  await fs.rename(temp,location);
  family.levels.push({...(apply?{url}:{candidatePath:location}),sha256,bytes:result.bytes.length,parts});
  if(level===1)family.parts=parts.map(({id,sourceVertices,sourceIndices,material})=>({id,sourceVertices,sourceIndices,material}));
 }
 if(leafShape){
  assert.equal(indexRanges.length,2);
  const body=Buffer.concat(indexBlocks,indexBytes),sha256=hash(body);
  const file=`${output}/${id}-leaf-indices-${sha256.slice(0,12)}.bin`;
  await fs.writeFile(file,body);
  family.indexOnly={file,sha256,bytes:body.length,codec:'EXT_meshopt_compression',mode:'INDICES',byteStride:4,ranges:indexRanges};
 }
 family.eligible=family.levels.at(-1).parts.reduce((n,p)=>n+p.indices,0)<=family.parts.reduce((n,p)=>n+p.sourceIndices,0)*.7;
 families[id]=family;
 if(family.eligible)accepted[id]=family;
 else if(apply){const folder='output/map-optimization/rejected-lods';await fs.mkdir(folder,{recursive:true});for(const level of family.levels){const name=level.url.split('/').at(-1);await fs.rename('public'+level.url,`${folder}/${name}`);level.candidatePath=`${folder}/${name}`;delete level.url;}}
 console.log(JSON.stringify({id,sourceTriangles:family.parts.reduce((n,p)=>n+p.sourceIndices/3,0),levels:family.levels.map(l=>({bytes:l.bytes,triangles:l.parts.reduce((n,p)=>n+p.indices/3,0)}))}));
}
for(const family of Object.values(families))assert.equal(hash(await fs.readFile('public'+family.sourceUrl)),family.sha256,'Source changed while generating LODs');
if(apply){
 const manifest='src/life/sceneryLods.generated.json';
 const publishedFamilies=selected?{...JSON.parse(await fs.readFile(manifest,'utf8')).families,...accepted}:accepted;
 const temporary=`${manifest}.${process.pid}.tmp`;
 await fs.writeFile(temporary,JSON.stringify({version:1,families:publishedFamilies},null,2)+'\n');
 await fs.rename(temporary,manifest);
}
const scope=leafShape?'Compact leaf geometry and an index-only alternative with every authored leaf center and its root and tip kept. Non-leaf primitives retain their source geometry. Local trial before visual acceptance.':
 'Locked-border, appearance-aware compact geometry; original source GLBs unchanged. No runtime/visual acceptance implied.';
await fs.writeFile(reportFile,JSON.stringify({scope,families},null,2)+'\n');

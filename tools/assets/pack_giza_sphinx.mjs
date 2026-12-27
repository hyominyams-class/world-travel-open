import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync}from'node:child_process';
import {MeshoptEncoder,MeshoptDecoder}from'meshoptimizer';import validator from'gltf-validator';import{readGlb,writeGlb}from'../architecture/glb_geometry.mjs';
const root='public/assets/egypt',sources='assets-src/deployment/giza-sphinx-v1',khufuLods=false,gizaProps=false,retexture=false;
await fs.mkdir(root+'/landmarks/textures',{recursive:true});await fs.mkdir(sources,{recursive:true});await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const files=['v1','lod1','lod2'].map(level=>root+'/landmarks/sphinx-meshy-'+level+'.glb');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),report=[],imagesReport=[];
for(const file of files){
 const relative=path.relative(root,file),archive=path.join(sources,relative);const source=await readGlb(retexture?archive:file),g=structuredClone(source.json);if(!retexture&&g.images?.some(im=>im.uri)&&g.extensionsRequired?.includes('EXT_meshopt_compression')){console.log('Already packaged',file);continue;}
 await fs.mkdir(path.dirname(archive),{recursive:true});if(!g.extensionsRequired?.includes('EXT_meshopt_compression'))await fs.writeFile(archive,source.bytes);
 const geometryOnlyImages=new Set();
 if(khufuLods){for(const im of g.images??[])if(im.bufferView!==undefined)geometryOnlyImages.add(im.bufferView);delete g.images;delete g.textures;delete g.samplers;g.materials=[{name:'Khufu LOD geometry',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1}}];for(const m of g.meshes??[])for(const p of m.primitives)p.material=0;}
 const isTree=/date-palm|olive-tree/.test(file),isCamel=/camel-v1/.test(file),isPlace=!relative.startsWith('models/');const normalIndices=new Set((g.materials??[]).flatMap(m=>m.normalTexture?[m.normalTexture.index]:[]));const packedIndices=new Set((g.materials??[]).flatMap(m=>m.pbrMetallicRoughness?.metallicRoughnessTexture?[m.pbrMetallicRoughness.metallicRoughnessTexture.index]:[]));
 const textureImage=i=>g.textures[i].source??g.textures[i].extensions?.EXT_texture_webp?.source;const normalImages=new Set([...normalIndices].map(textureImage)),packedImages=new Set([...packedIndices].map(textureImage));const preserveImages=new Set([...normalImages,...packedImages]);
 const heroImages=new Set((g.materials??[]).filter(m=>m.name?.startsWith('EG Meshy Khufu')).flatMap(m=>[m.pbrMetallicRoughness?.baseColorTexture?.index,m.normalTexture?.index,m.pbrMetallicRoughness?.metallicRoughnessTexture?.index,m.occlusionTexture?.index].filter(i=>i!==undefined).map(textureImage)));
 let chunks=[],length=0;const append=bytes=>{const pad=(4-length%4)%4;chunks.push(Buffer.alloc(pad));length+=pad;const offset=length;chunks.push(Buffer.from(bytes));length+=bytes.length;return offset;};
 const removed=new Set([...geometryOnlyImages,...(g.images??[]).flatMap(im=>im.bufferView===undefined?[]:[im.bufferView])]);
 for(const[index,im]of(g.images??[]).entries()){
  if(im.bufferView===undefined)continue;const view=g.bufferViews[im.bufferView];assert.equal(view.buffer,0);const bytes=source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength),id=hash(bytes),lossless=preserveImages.has(index),normal=normalImages.has(index),packed=packedImages.has(index),size=normal?1024:packed?512:2048,name=`${id.slice(0,16)}-${size}-${lossless?'lossless':'q92'}.webp`,destination=`${root}/landmarks/textures/${name}`;
  const png=path.join(sources,'images',id+({ 'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp'}[im.mimeType]??'.bin'));await fs.mkdir(path.dirname(png),{recursive:true});await fs.writeFile(png,bytes);
  try{await fs.access(destination);}catch{
   execFileSync('python3',['-c','from PIL import Image; import sys,numpy as np; im=Image.open(sys.argv[1]); im.thumbnail((int(sys.argv[4]),int(sys.argv[4])),Image.Resampling.BILINEAR if sys.argv[5]=="true" else Image.Resampling.LANCZOS); a=np.asarray(im).astype(float)/127.5-1 if sys.argv[5]=="true" else None; im=Image.fromarray(np.clip((a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),.01)+1)*127.5,0,255).astype("uint8")) if a is not None else im; im.save(sys.argv[2],"WEBP",lossless=sys.argv[3]=="true",quality=92,method=6)',png,destination,String(lossless),String(size),String(normal)],{stdio:'pipe'});
  }
  const meta=JSON.parse(execFileSync('python3',['-c','from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps({"width":im.width,"height":im.height}))',destination],{encoding:'utf8'}));
  if(relative.startsWith('landmarks/')||relative.startsWith('props-v1/')){const textureDir=path.join(path.dirname(file),'textures');await fs.mkdir(textureDir,{recursive:true});if(destination!==path.join(textureDir,name))await fs.copyFile(destination,path.join(textureDir,name));im.uri='textures/'+name;}
  else im.uri=(relative.startsWith('models/')?'textures/':'models/textures/')+name;
  delete im.bufferView;delete im.mimeType;
  for(const texture of g.textures??[])if(texture.source===index){delete texture.source;texture.extensions={...texture.extensions,EXT_texture_webp:{source:index}};}
  imagesReport.push({file,image:index,uri:im.uri,sourcePng:png,sourceBytes:bytes.length,runtimeBytes:(await fs.stat(destination)).size,lossless,normal,packed,...meta});
 }
 const remap=new Map(),views=[];for(const[index,v]of g.bufferViews.entries())if(!removed.has(index)){
  remap.set(index,views.length);const original=source.json.bufferViews[index],compression=original.extensions?.EXT_meshopt_compression;let bytes;
  if(compression){bytes=new Uint8Array(compression.count*compression.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,compression.count,compression.byteStride,source.binary.subarray(compression.byteOffset??0,(compression.byteOffset??0)+compression.byteLength),compression.mode,compression.filter??'NONE');}
  else bytes=source.binary.subarray(original.byteOffset??0,(original.byteOffset??0)+original.byteLength);
  const next={...v,buffer:0,byteOffset:append(bytes),byteLength:bytes.length};delete next.extensions;views.push(next);
 }
 const reindex=value=>{if(!value||typeof value!=='object')return;for(const[key,item]of Object.entries(value)){if(key==='bufferView'&&typeof item==='number'){assert(remap.has(item));value[key]=remap.get(item);}else reindex(item);}};
 g.bufferViews=views;reindex(g);let binary=Buffer.concat(chunks);g.buffers=[{byteLength:binary.length}];
 for(const key of['extensionsRequired','extensionsUsed'])g[key]=[...new Set([...(g[key]??[]).filter(n=>n!=='EXT_meshopt_compression'&&(!khufuLods||n!=='EXT_texture_webp')),...(khufuLods?[]:['EXT_texture_webp'])])];
 // Compress complete accessor views, respecting Blender's multiple accessor views.
 chunks=[];length=0;let fallback=0;
 for(const[index,v]of g.bufferViews.entries()){
  const bytes=binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength),accessors=g.accessors.filter(a=>a.bufferView===index),first=accessors[0];
  if(first&&!accessors.some(a=>a.sparse||a.type!==first.type||a.componentType!==first.componentType)){
   const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[first.type],componentBytes={5121:1,5123:2,5125:4,5126:4}[first.componentType],stride=v.byteStride??components*componentBytes,mode=v.target===34963?'INDICES':'ATTRIBUTES';
   if(stride>0&&stride<=256&&bytes.length%stride===0&&(mode==='INDICES'?[2,4].includes(stride):stride%4===0)){
    const count=bytes.length/stride,packed=MeshoptEncoder.encodeGltfBuffer(bytes,count,stride,mode),decoded=new Uint8Array(bytes.length);MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,packed,mode);assert.deepEqual(Buffer.from(decoded),Buffer.from(bytes));
    if(packed.length<bytes.length){fallback=(fallback+3)&~3;v.buffer=1;v.byteOffset=fallback;fallback+=bytes.length;v.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:append(packed),byteLength:packed.length,byteStride:stride,count,mode}};continue;}
   }
  }v.buffer=0;v.byteOffset=append(bytes);
 }
 g.buffers=[{byteLength:length},{byteLength:fallback,extensions:{EXT_meshopt_compression:{fallback:true}}}];for(const key of['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_meshopt_compression'])];
 await writeGlb(file,g,Buffer.concat(chunks));const next=await readGlb(file);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(next.accessor(i),source.accessor(i));
 const validate=await validator.validateBytes(new Uint8Array(next.bytes),{uri:path.basename(file),maxIssues:500,externalResourceFunction:async uri=>new Uint8Array(await fs.readFile(path.resolve(path.dirname(file),uri)))});
 assert.equal(validate.issues.numErrors,0,JSON.stringify(validate.issues.messages));report.push({file,beforeBytes:source.bytes.length,afterBytes:next.bytes.length,accessorsExact:true,errors:validate.issues.numErrors,warnings:validate.issues.numWarnings,sha256:hash(next.bytes)});console.log(report.at(-1));
}
await fs.writeFile('reports/GIZA_SPHINX_PACKAGING.json',JSON.stringify({geometry:report,images:imagesReport},null,2)+'\n');

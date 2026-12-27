import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
const root='public/assets/world-polish-v1',source='assets-src/blender/world-polish-v1/raw';
await fs.mkdir(root+'/textures',{recursive:true});await fs.mkdir(source,{recursive:true});
for(const name of (await fs.readdir(root)).filter(n=>n.endsWith('.glb'))){
 const file=path.join(root,name);const glb=await readGlb(file),g=structuredClone(glb.json),removed=new Set();
 if(!(g.images??[]).some(i=>i.bufferView!==undefined))continue;
 await fs.copyFile(file,path.join(source,name));
 for(const image of g.images??[]){
  if(image.bufferView===undefined)continue;
  const index=image.bufferView,v=g.bufferViews[index],bytes=glb.binary.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength),hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
  const png=path.join(source,hash+'.png'),webp=path.join(root,'textures',hash+'.webp');await fs.writeFile(png,bytes);
  try{await fs.access(webp);}catch{execFileSync('python3',['-c','from PIL import Image;import sys;im=Image.open(sys.argv[1]);im.thumbnail((1024,1024),Image.Resampling.LANCZOS);im.save(sys.argv[2],"WEBP",quality=94,method=6)',png,webp]);}
  removed.add(index);delete image.bufferView;delete image.mimeType;image.uri='textures/'+hash+'.webp';
 }
 for(const texture of g.textures??[]){const index=texture.source;if(index===undefined)continue;texture.extensions={...texture.extensions,EXT_texture_webp:{source:index}};delete texture.source;}
 for(const key of ['extensionsUsed','extensionsRequired'])g[key]=[...new Set([...(g[key]??[]),'EXT_texture_webp'])];
 const map=new Map(),chunks=[];let length=0;
 g.bufferViews=g.bufferViews.flatMap((view,index)=>{
  if(removed.has(index))return [];
  const padding=(4-length%4)%4;if(padding){chunks.push(Buffer.alloc(padding));length+=padding;}
  const bytes=glb.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);map.set(index,map.size);const next={...view,byteOffset:length,buffer:0};chunks.push(bytes);length+=bytes.length;return[next];
 });
 const remap=value=>{if(!value||typeof value!=='object')return;for(const [key,item]of Object.entries(value)){if(key==='bufferView'){assert(map.has(item));value[key]=map.get(item);}else remap(item);}};remap(g);
 g.buffers=[{byteLength:length}];await writeGlb(file,g,Buffer.concat(chunks));
 const packed=await readGlb(file);for(let i=0;i<g.accessors.length;i++)assert.deepEqual(packed.accessor(i),glb.accessor(i));
 console.log(name,glb.bytes.length,'->',packed.bytes.length,'all accessors exact');
}

/** Optional connectivity-only LODs: original vertex/material buffers are shared. */
import fs from 'node:fs/promises';import {createHash} from 'node:crypto';
import {MeshoptSimplifier as S,MeshoptEncoder as E} from 'meshoptimizer';
import {readGlb} from '../architecture/glb_geometry.mjs';
await Promise.all([S.ready,E.ready]);
const hash=b=>createHash('sha256').update(b).digest('hex'),families={};
await fs.mkdir('public/assets/regional-clarity-v1',{recursive:true});
await fs.mkdir('output/mobile-clarity-v1',{recursive:true});
const normalized=(raw,a)=>Float32Array.from(raw,v=>!a.normalized?v:Math.max(a.componentType===5120||a.componentType===5122?-1:0,v/({5120:127,5121:255,5122:32767,5123:65535}[a.componentType])));
for(const [country,names,prefix]of [['rwanda',['kigali','musanze','kinigi'],'rw'],['russia',['tiksi_town','tiksi_station','tiksi_tundra'],'ru']])for(const name of names){
 const meta=JSON.parse(await fs.readFile(`public/assets/${country}/${name}.json`,'utf8'));
 const source=await readGlb('public'+meta.glb),g=source.json,chunks=[],ranges=[],parts=[],levels=[{parts:[]},{parts:[]}];let offset=0;
 for(const [mi,mesh]of g.meshes.entries())for(const [pi,p]of mesh.primitives.entries()){
  const mat=g.materials[p.material],id=`/meshes/${mi}/primitives/${pi}`;
  if(!/facade|roof|trim|stone|timber|wall|concrete|metal|station|building/i.test(mat?.name??'')||
   (mat?.alphaMode??'OPAQUE')!=='OPAQUE'||p.targets||p.indices===undefined||(p.mode??4)!==4||g.accessors[p.indices].count<300)continue;
  const indices=Uint32Array.from(source.accessor(p.indices)),pos=normalized(source.accessor(p.attributes.POSITION),g.accessors[p.attributes.POSITION]);
  const normal=p.attributes.NORMAL!==undefined?normalized(source.accessor(p.attributes.NORMAL),g.accessors[p.attributes.NORMAL]):null;
  const uv=p.attributes.TEXCOORD_0!==undefined?normalized(source.accessor(p.attributes.TEXCOORD_0),g.accessors[p.attributes.TEXCOORD_0]):null;
  const stride=(normal?3:0)+(uv?2:0),attributes=new Float32Array(pos.length/3*stride),weights=[...(normal?[.1,.1,.1]:[]),...(uv?[.05,.05]:[])];
  for(let i=0;i<pos.length/3;i++){let k=i*stride;if(normal)for(let j=0;j<3;j++)attributes[k++]=normal[i*3+j];if(uv)for(let j=0;j<2;j++)attributes[k++]=uv[i*2+j];}
  const reductions=[.5,.25].map((ratio,i)=>S.simplifyWithAttributes(indices,pos,3,attributes,stride,weights,null,Math.max(3,Math.floor(indices.length*ratio/3)*3),i?.002:.0005,['LockBorder']));
  if(reductions.some(([r])=>r.length>=indices.length)||reductions.every(([r])=>r.length>=indices.length*.95))continue;
  parts.push({id,sourceVertices:pos.length/3,sourceIndices:indices.length});
  for(const [level,[reduced,error]]of reductions.entries()){
   const bytes=E.encodeIndexSequence(reduced,reduced.length,4);chunks.push(Buffer.from(bytes));ranges.push({level:level+1,id,offset,bytes:bytes.length,count:reduced.length});offset+=bytes.length;
   levels[level].parts.push({id,indices:reduced.length,localError:error*S.getScale(pos,3)});
  }
 }
 if(!parts.length){console.log(name,'no useful eligible reductions');continue;}
 const bytes=Buffer.concat(chunks),sha256=hash(bytes),url=`/assets/regional-clarity-v1/${name}-${sha256.slice(0,12)}.bin`;
 await fs.writeFile('public'+url,bytes);
 families[`${prefix}_${name}`]={sourceUrl:meta.glb,sha256:hash(source.bytes),parts,indexBuffer:{url,sha256,bytes:bytes.length,ranges},levels};
 console.log(name,parts.length,parts.reduce((n,p)=>n+p.sourceIndices,0),levels.map(l=>l.parts.reduce((n,p)=>n+p.indices,0)),bytes.length);
}
await fs.writeFile('output/mobile-clarity-v1/regional-lod-candidates.json',JSON.stringify({version:1,families},null,2)+'\n');

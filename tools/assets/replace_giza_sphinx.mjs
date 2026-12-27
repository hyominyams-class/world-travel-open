/** Retire only the old sculptural components; every other accessor stays exact. */
import fs from 'node:fs/promises';import {MeshoptEncoder,MeshoptDecoder}from'meshoptimizer';
import {readGlb,writeGlb,connectedComponents}from'../architecture/glb_geometry.mjs';
const file='public/assets/egypt/giza.glb',metaFile='public/assets/egypt/giza.json',meta=JSON.parse(await fs.readFile(metaFile,'utf8'));
if(meta.sphinxMeshy){console.log('Sphinx already replaced');process.exit(0);}
const archive='assets-src/deployment/giza-sphinx-v1';await fs.mkdir(archive,{recursive:true});await fs.copyFile(file,archive+'/giza-before.glb');await fs.copyFile(metaFile,archive+'/giza-before.json');
await MeshoptEncoder.ready;await MeshoptDecoder.ready;const g=await readGlb(file),changed=new Map();let retired=0;
for(const m of g.json.meshes)for(const p of m.primitives){
 const pos=g.accessor(p.attributes.POSITION),index=g.accessor(p.indices),groups=connectedComponents(pos,index).filter(c=>c.min[0]>185&&c.max[0]<270&&c.min[2]>115&&c.max[2]<140&&c.max[1]<23);
 if(!groups.length)continue;const dead=new Set(groups.flatMap(c=>[...c.vertices])),a=g.json.accessors[p.indices],v=g.json.bufferViews[a.bufferView],e=v.extensions?.EXT_meshopt_compression;if(!e)throw Error('Expected compressed indices');
 const bytes=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,e.count,e.byteStride,g.binary.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode,e.filter??'NONE');const view=new DataView(bytes.buffer),size=a.componentType===5123?2:4,write=size===2?'setUint16':'setUint32';
 for(let i=0;i<index.length;i+=3)if(dead.has(index[i])&&dead.has(index[i+1])&&dead.has(index[i+2])){for(let j=0;j<3;j++)view[write]((a.byteOffset??0)+(i+j)*size,index[i],true);retired++;}
 changed.set(a.bufferView,MeshoptEncoder.encodeGltfBuffer(bytes,e.count,e.byteStride,e.mode));
}
if(retired<1000)throw Error('Old Sphinx not found');const chunks=[];let length=0;
for(const [i,v]of g.json.bufferViews.entries()){const source=v.extensions?.EXT_meshopt_compression??v;if(source.buffer!==0)throw Error('Unexpected buffer');const padding=(4-length%4)%4;chunks.push(Buffer.alloc(padding));length+=padding;const bytes=changed.get(i)??g.binary.subarray(source.byteOffset??0,(source.byteOffset??0)+source.byteLength);source.byteOffset=length;source.byteLength=bytes.length;chunks.push(Buffer.from(bytes));length+=bytes.length;}
g.json.buffers[0].byteLength=length;await writeGlb(file,g.json,Buffer.concat(chunks));
meta.sphinxMeshy={version:1,sourceLedger:'data/sources/giza-sphinx-meshy-v1.json',position:[229.1065,0,127.425],dimensionsM:[73,20,19],frontAxis:'+X',tactileModel:{position:[143,.86,76.2],scale:.0167},oldTrianglesRetired:retired};await fs.writeFile(metaFile,JSON.stringify(meta,null,2)+'\n');console.log(JSON.stringify({retired,bytes:length}));

/** Move only connected shelter geometry; preserve every other surface and texture. */
import fs from 'node:fs/promises';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';
import {readGlb,writeGlb,connectedComponents} from '../architecture/glb_geometry.mjs';
const file='public/assets/egypt/giza.glb',metaFile='public/assets/egypt/giza.json';
const meta=JSON.parse(await fs.readFile(metaFile,'utf8'));
if(meta.shelterRevision==='edge-v2'){console.log('Shelter already relocated');process.exit(0);}
await fs.mkdir('assets-src/giza-shelter-v2',{recursive:true});await fs.copyFile(file,'assets-src/giza-shelter-v2/giza-before.glb');await fs.copyFile(metaFile,'assets-src/giza-shelter-v2/giza-before.json');
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const g=await readGlb(file),changed=new Map();let moved=0;
for(const m of g.json.meshes)for(const p of m.primitives){
 const a=g.json.accessors[p.attributes.POSITION],v=g.json.bufferViews[a.bufferView],ext=v.extensions?.EXT_meshopt_compression;
 const pos=g.accessor(p.attributes.POSITION),groups=connectedComponents(pos,g.accessor(p.indices)).filter(c=>c.min[0]>-29&&c.max[0]<-11&&c.min[1]>=-.1&&c.max[1]<3.7&&c.min[2]>-69&&c.max[2]<-55);
 if(!groups.length)continue;if(!ext)throw Error('Expected compressed positions');
 const bytes=new Uint8Array(ext.count*ext.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,ext.count,ext.byteStride,g.binary.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode);
 const view=new DataView(bytes.buffer);const vertices=new Set(groups.flatMap(c=>[...c.vertices]));
 for(const i of vertices){const offset=(a.byteOffset??0)+i*ext.byteStride;view.setFloat32(offset,pos[i*3]+120,true);view.setFloat32(offset+8,pos[i*3+2]+168,true);moved++;}
 changed.set(a.bufferView,MeshoptEncoder.encodeGltfBuffer(bytes,ext.count,ext.byteStride,ext.mode));
}
if(moved<100)throw Error('Shelter not found');
// The deployed asset stores all data in compressed buffer 0 and uses buffer 1 as fallback.
const chunks=[];let length=0;for(const [i,v]of g.json.bufferViews.entries()){const e=v.extensions?.EXT_meshopt_compression;const source=e??v;if(source.buffer!==0)throw Error('Unexpected buffer');const pad=(4-length%4)%4;chunks.push(Buffer.alloc(pad));length+=pad;const bytes=changed.get(i)??g.binary.subarray(source.byteOffset??0,(source.byteOffset??0)+source.byteLength);source.byteOffset=length;source.byteLength=bytes.length;chunks.push(Buffer.from(bytes));length+=bytes.length;}
g.json.buffers[0].byteLength=length;await writeGlb(file,g.json,Buffer.concat(chunks));
let colliders=0;for(const c of meta.colliders)if(c.x>=-29&&c.x<=-11&&c.z>=-69&&c.z<=-55){c.x+=120;c.z+=168;colliders++;}
meta.shelterRevision='edge-v2';meta.provenance.shelter='Authored visitor shelter near the east edge, not a surveyed building or reconstruction of the Fayoum Road visitor centre.';
await fs.writeFile(metaFile,JSON.stringify(meta,null,2)+'\n');console.log(JSON.stringify({moved,colliders,center:[100,106],bytes:length}));

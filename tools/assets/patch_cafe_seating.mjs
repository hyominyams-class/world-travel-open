/** Edit deployed geometry only; preserve all textures, indices, UVs and original buffers. */
import fs from 'node:fs/promises';
import {MeshoptEncoder} from 'meshoptimizer';
await MeshoptEncoder.ready;
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
const source=await readGlb('public/assets/life/cafe-street-v4/cafe.glb'),g=structuredClone(source.json);
const parents=new Map();g.nodes.forEach((n,i)=>(n.children??[]).forEach(c=>parents.set(c,i)));
const worlds=new Map();function world(i){if(worlds.has(i))return worlds.get(i);const n=g.nodes[i],m=n.matrix?Matrix.FromArray(n.matrix):Matrix.Compose(Vector3.FromArray(n.scale??[1,1,1]),Quaternion.FromArray(n.rotation??[0,0,0,1]),Vector3.FromArray(n.translation??[0,0,0]));const w=parents.has(i)?m.multiply(world(parents.get(i))):m;worlds.set(i,w);return w;}
const chunks=[source.binary];let length=source.binary.length;const counts=[0,0,0,0];let moved=0;
function values(i){const a=g.accessors[i],v=source.accessor(i);return a.normalized?v.map(x=>Math.max(-1,x/({5120:127,5121:255,5122:32767,5123:65535}[a.componentType]))):v;}
function add(values){
 const f=new Float32Array(values),b=Buffer.from(f.buffer),packed=MeshoptEncoder.encodeGltfBuffer(b,values.length/3,12,'ATTRIBUTES'),pad=(4-length%4)%4;
 chunks.push(Buffer.alloc(pad),Buffer.from(packed));length+=pad;
 const fallback=(g.buffers[1].byteLength+3)&~3;g.buffers[1].byteLength=fallback+b.length;
 const view=g.bufferViews.push({buffer:1,byteOffset:fallback,byteLength:b.length,byteStride:12,target:34962,extensions:{EXT_meshopt_compression:{buffer:0,byteOffset:length,byteLength:packed.length,byteStride:12,count:values.length/3,mode:'ATTRIBUTES'}}})-1;
 length+=packed.length;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];values.forEach((v,i)=>{min[i%3]=Math.min(min[i%3],v);max[i%3]=Math.max(max[i%3],v);});
 return g.accessors.push({bufferView:view,componentType:5126,count:values.length/3,type:'VEC3',min,max})-1;
}
for(const [i,n] of g.nodes.entries()){
 if(!n.name?.startsWith('cafe_')||n.mesh===undefined)continue;
 const w=world(i),inv=w.clone().invert();
 for(const prim of g.meshes[n.mesh].primitives){
  const ps=values(prim.attributes.POSITION),ns=values(prim.attributes.NORMAL);let changed=false;
  for(let k=0;k<ps.length;k+=3){const p=Vector3.TransformCoordinates(Vector3.FromArray(ps,k),w);let turn=false;
   for(const [j,[x,z]] of [[-2.3,-2.65],[.25,-2.65],[-1.25,-.03],[-1.25,-1.37]].entries())if(Math.abs(p.x-x)<.32&&Math.abs(p.z-z)<.32&&p.y>.005&&p.y<.84){p.x=2*x-p.x;p.z=2*z-p.z;counts[j]++;turn=true;break;}
   const shift=p.x>-1.65&&p.x<-.85&&p.z> -1.75&&p.z<.35&&p.y>.005&&p.y<1.35;
   if(!turn&&!shift)continue;
   if(shift){p.x+=.5;moved++;}changed=true;Vector3.TransformCoordinates(p,inv).toArray(ps,k);
   if(turn){const normal=Vector3.TransformNormal(Vector3.FromArray(ns,k),w);normal.x*=-1;normal.z*=-1;Vector3.TransformNormal(normal,inv).normalize().toArray(ns,k);}
  }
  if(changed){prim.attributes.POSITION=add(ps);prim.attributes.NORMAL=add(ns);}
 }
}
if(counts.some(c=>c<100))throw Error(JSON.stringify(counts));g.buffers[0].byteLength=length;
await writeGlb('public/assets/life/cafe-seating-v5/cafe.glb',g,Buffer.concat(chunks));
await fs.copyFile('assets-src/blender/cafe-seating-v5/cafe.json','public/assets/life/cafe.json');
await fs.writeFile('reports/CAFE_SEATING_GEOMETRY.json',JSON.stringify({counts,moved,sourceBytes:source.bytes.length,outputBytes:(await fs.stat('public/assets/life/cafe-seating-v5/cafe.glb')).size,originalTexturesAndUvsPreserved:true},null,2));
console.log({counts,moved,bytes:length});

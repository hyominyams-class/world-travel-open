/** Repair the canopy's distant silhouette using its existing authored dimensions
 * and packaged materials. Run after build_giza_props.py/optimize_egypt.mjs.
 * Whole-object decimation destroyed the closed cloth and thin support poles.
 * This 180-triangle mesh keeps all four poles and both timber braces.
 */
import fs from 'node:fs/promises';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
const root='public/assets/egypt/props-v1';
const source=await readGlb(`${root}/canopy-v1.glb`);
const g=structuredClone(source.json);
const parts=[{positions:[],normals:[],uvs:[],indices:[]},{positions:[],normals:[],uvs:[],indices:[]}];
function vertex(part,p,n,uv){const i=part.positions.length/3;part.positions.push(...p);part.normals.push(...n);part.uvs.push(...uv);return i;}
function quad(part,ps,ns,uvs){const ids=ps.map((p,i)=>vertex(part,p,ns[i],uvs[i]));part.indices.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);}
const cloth=parts[0],nx=3,nz=3,halfX=5.5,halfZ=4.75;
const height=(x,z)=>3.1-.15*Math.cos(x/halfX*Math.PI/2)*Math.cos(z/halfZ*Math.PI/2);
function normal(x,z){const dx=.15*Math.PI/(2*halfX)*Math.sin(x/halfX*Math.PI/2)*Math.cos(z/halfZ*Math.PI/2),dz=.15*Math.PI/(2*halfZ)*Math.cos(x/halfX*Math.PI/2)*Math.sin(z/halfZ*Math.PI/2),length=Math.hypot(dx,1,dz);return[-dx/length,1/length,-dz/length];}
for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
 const x0=-halfX+i*2*halfX/nx,x1=-halfX+(i+1)*2*halfX/nx,z0=-halfZ+j*2*halfZ/nz,z1=-halfZ+(j+1)*2*halfZ/nz;
 const coords=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]];
 for(const side of [1,-1]){const q=side===1?coords:[...coords].reverse();quad(cloth,q.map(([x,z])=>[x,height(x,z)-(side===1?0:.015),z]),q.map(([x,z])=>normal(x,z).map(v=>v*side)),q.map(([x,z])=>[x,-z]));}
}
for(const [a,b]of [[[-halfX,-halfZ],[-halfX,halfZ]],[[-halfX,halfZ],[halfX,halfZ]],[[halfX,halfZ],[halfX,-halfZ]],[[halfX,-halfZ],[-halfX,-halfZ]]]){
 const steps=a[0]===b[0]?nz:nx;
 for(let i=0;i<steps;i++){const p=a.map((v,k)=>v+(b[k]-v)*i/steps),q=a.map((v,k)=>v+(b[k]-v)*(i+1)/steps),dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz),n=[-dz/length,0,dx/length];quad(cloth,[[p[0],height(...p),p[1]],[p[0],height(...p)-.015,p[1]],[q[0],height(...q)-.015,q[1]],[q[0],height(...q),q[1]]],[n,n,n,n],[[p[0],-p[1]],[p[0],-p[1]],[q[0],-q[1]],[q[0],-q[1]]]);}
}
function cylinder(at,radius,length,axis){
 const part=parts[1],segments=6,radial=axis===1?[0,2]:[1,2];
 const point=(angle,end)=>{const p=[...at];p[axis]+=end*length/2;p[radial[0]]+=radius*Math.cos(angle);p[radial[1]]+=radius*Math.sin(angle);return p;};
 const n=angle=>{const p=[0,0,0];p[radial[0]]=Math.cos(angle);p[radial[1]]=Math.sin(angle);return p;};
 for(let k=0;k<segments;k++){const a=k*Math.PI*2/segments,b=(k+1)*Math.PI*2/segments,coords=[point(a,-1),point(a,1),point(b,1),point(b,-1)];
  // The axial basis for an X beam has the opposite orientation to a Y pole.
  const order=axis===1?[0,1,2,3]:[3,2,1,0];quad(part,order.map(i=>coords[i]),order.map(i=>n(i<2?a:b)),order.map(i=>[coords[i][radial[0]],coords[i][axis]]));
 }
 for(const end of [-1,1]){const norm=[0,0,0];norm[axis]=end;const ids=Array.from({length:segments},(_,k)=>vertex(part,point(k*Math.PI*2/segments,end),norm,[Math.cos(k*Math.PI*2/segments)*radius,Math.sin(k*Math.PI*2/segments)*radius]));if((axis===1?end===1:end===-1))ids.reverse();for(let k=1;k<segments-1;k++)part.indices.push(ids[0],ids[k],ids[k+1]);}
}
for(const x of [-4.5,4.5])for(const z of [-4.5,4.5])cylinder([x,1.55,z],.085,3.1,1);
for(const z of [-4.5,4.5])cylinder([0,2.91,z],.055,9.2,0);
const chunks=[];let length=0;g.accessors=[];g.bufferViews=[];
function accessor(values,type,components,target){const pad=(4-length%4)%4;chunks.push(Buffer.alloc(pad));length+=pad;const floats=type===5126,bytes=Buffer.alloc(values.length*(floats?4:2));values.forEach((v,i)=>floats?bytes.writeFloatLE(v,i*4):bytes.writeUInt16LE(v,i*2));const view=g.bufferViews.length;g.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target});chunks.push(bytes);length+=bytes.length;const index=g.accessors.length,a={bufferView:view,componentType:type,count:values.length/components,type:components===1?'SCALAR':`VEC${components}`};if(target===34962&&components===3){a.min=Array.from({length:3},(_,k)=>Math.min(...values.filter((_,i)=>i%3===k)));a.max=Array.from({length:3},(_,k)=>Math.max(...values.filter((_,i)=>i%3===k)));}g.accessors.push(a);return index;}
g.meshes=[{name:'EG Prop canopy silhouette LOD2',primitives:parts.map((part,material)=>({attributes:{POSITION:accessor(part.positions,5126,3,34962),NORMAL:accessor(part.normals,5126,3,34962),TEXCOORD_0:accessor(part.uvs,5126,2,34962)},indices:accessor(part.indices,5123,1,34963),material}))}];
g.nodes=[{mesh:0,name:'EG Prop canopy'}];g.buffers=[{byteLength:length}];
for(const key of ['extensionsUsed','extensionsRequired'])g[key]=(g[key]??[]).filter(n=>n!=='EXT_meshopt_compression');
await writeGlb(`${root}/canopy-lod2.glb`,g,Buffer.concat(chunks));
console.log(JSON.stringify({file:`${root}/canopy-lod2.glb`,triangles:parts.map(p=>p.indices.length/3),materialsAndTexturesPreserved:true}));

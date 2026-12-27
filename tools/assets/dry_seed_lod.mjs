import assert from 'node:assert/strict';
import {connectedComponents} from '../architecture/glb_geometry.mjs';

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalized=a=>{const length=Math.hypot(...a);return a.map(v=>v/length);};

/** Replace each proven five-ring seed shell with a three-ring, twelve-face shape. */
export function simplifyDrySeeds(positions,indices){
 const parts=connectedComponents(Array.from(positions),Array.from(indices));
 const position=index=>Array.from(positions.subarray(index*3,index*3+3));
 const next=[];
 let seedCount=0,maxVertexError=0;
 for(const part of parts){
  if(part.triangles.length!==48){
   for(const offset of part.triangles)next.push(...indices.subarray(offset,offset+3));
   continue;
  }
  const distinct=new Map();
  for(const index of part.vertices){const point=position(index);distinct.set(point.join(','),{index,point});}
  assert.equal(distinct.size,30);
  const points=[...distinct.values()];
  const mean=[0,1,2].map(axis=>points.reduce((sum,p)=>sum+p.point[axis]/30,0));
  const local=points.map(({point})=>subtract(point,mean));
  const span=part.max.map((max,i)=>max-part.min[i]);
  let axial=[0,1,2].map(i=>i===span.indexOf(Math.max(...span))?1:0);
  for(let i=0;i<9;i++)axial=normalized([0,1,2].map(axis=>local.reduce((sum,p)=>sum+p[axis]*dot(p,axial),0)));
  for(const p of points)p.p=dot(subtract(p.point,mean),axial);
  points.sort((a,b)=>a.p-b.p);
  const rings=Array.from({length:5},(_,i)=>points.slice(i*6,i*6+6));
  assert(rings.every((ring,i)=>ring.at(-1).p-ring[0].p<.00015&&(!i||ring[0].p-rings[i-1].at(-1).p>.001)));
  const center=ring=>[0,1,2].map(axis=>ring.reduce((sum,p)=>sum+p.point[axis]/6,0));
  const mid=center(rings[2]);
  const u=normalized(subtract(rings[2][0].point,mid)),v=normalized(cross(axial,u));
  const angle=p=>{const radial=subtract(p.point,mid);return Math.atan2(dot(radial,v),dot(radial,u));};
  const middle=rings[2].sort((a,b)=>angle(a)-angle(b));
  const ends=[rings[0][0],rings[4][0]];
  for(const [i,point] of middle.entries()){
   const nextPoint=middle[(i+1)%middle.length];
   next.push(ends[0].index,nextPoint.index,point.index,ends[1].index,point.index,nextPoint.index);
  }
  for(const [r,ring]of rings.entries()){
   const end=ends[r<2?0:1];
   for(const p of ring){
    const error=Math.min(...middle.map(c=>{
     const direction=subtract(c.point,end.point),shift=subtract(p.point,end.point);
     const t=Math.max(0,Math.min(1,dot(shift,direction)/dot(direction,direction)));
     return Math.hypot(...shift.map((value,i)=>value-t*direction[i]));
    }));
    maxVertexError=Math.max(maxVertexError,error);
   }
  }
  seedCount++;
 }
 assert.equal(seedCount,900);
 assert(next.length<indices.length);
 return {indices:Uint32Array.from(next),localError:maxVertexError,seedCount};
}

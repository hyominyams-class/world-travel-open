import assert from 'node:assert/strict';
import {connectedComponents} from '../architecture/glb_geometry.mjs';

function segmentDistanceSquared(point,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],x=point[0]-a[0],y=point[1]-a[1],z=point[2]-a[2];
 const length=dx*dx+dy*dy+dz*dz;
 const t=length?Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)/length)):0;
 return (x-dx*t)**2+(y-dy*t)**2+(z-dz*t)**2;
}

/** Keep each authored leaf, its centre and its two tinted endpoints. */
export function simplifyEvergreenLeaves(positions,indices,colors,perimeterCount,maxLocalError=Infinity){
 assert(perimeterCount>=3&&perimeterCount<12);
 assert.equal(positions.length,colors.length);
 assert(maxLocalError>=0);
 const maxAllowedSquared=maxLocalError**2;
 const point=index=>positions.subarray(index*3,index*3+3);
 const key=index=>point(index).join(',');
 const output=[];
 let maxErrorSquared=0;
 for(const leaf of connectedComponents(positions,indices)){
  assert.equal(leaf.triangles.length,12);
  const frequency=new Map(),faces=leaf.triangles.map(offset=>Array.from(indices.subarray(offset,offset+3)));
  for(const face of faces)for(const index of face){const id=key(index);frequency.set(id,(frequency.get(id)??0)+1);}
  assert.equal(frequency.size,13);
  const centers=[...frequency].filter(([,count])=>count===12);
  assert.equal(centers.length,1);
  const [centerId]=centers[0],edges=new Map();let center;
  for(const face of faces){
   const shared=face.findIndex(index=>key(index)===centerId);
   assert(shared>=0);
   center=face[shared];
   const a=face[(shared+1)%3],b=face[(shared+2)%3];
   assert(!edges.has(key(a)));edges.set(key(a),{index:a,next:key(b)});
  }
  const first=edges.keys().next().value,ring=[];
  let cursor=first;
  for(let i=0;i<12;i++){const edge=edges.get(cursor);assert(edge);ring.push(edge.index);cursor=edge.next;}
  assert.equal(cursor,first);
  const tint=i=>colors[ring[i]*3];
  const saved=ring.map((_,index)=>index);
  const root=saved.reduce((a,b)=>tint(a)<tint(b)?a:b),tip=saved.reduce((a,b)=>tint(a)>tint(b)?a:b);
  assert.notEqual(root,tip);

  const distance=(from,to)=>{
   let error=0;
   for(let i=(from+1)%12;i!==to;i=(i+1)%12){
    error=Math.max(error,segmentDistanceSquared(point(ring[i]),point(ring[from]),point(ring[to])));
   }
   return error;
  };
  while(saved.length>perimeterCount){
   let best=-1,bestError=Infinity;
   for(const [i,index] of saved.entries()){
    if(index===root||index===tip)continue;
    const before=saved[(i+saved.length-1)%saved.length],after=saved[(i+1)%saved.length];
    const error=distance(before,after);
    if(error<bestError){best=i;bestError=error;}
   }
   assert(best>=0);
   if(bestError>maxAllowedSquared)break;
   saved.splice(best,1);
  }
  for(const [i,index] of saved.entries()){
   const next=saved[(i+1)%saved.length];
   output.push(center,ring[index],ring[next]);
   maxErrorSquared=Math.max(maxErrorSquared,distance(index,next));
  }
 }
 return {indices:Uint32Array.from(output),localError:Math.sqrt(maxErrorSquared)};
}

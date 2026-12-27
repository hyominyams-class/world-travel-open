import {validWalkPoint,type Rectangle} from '../world/cityhallGeometry';
import type {NavWorld} from './navigation';

const CELL=20,RADIUS=.38;
type Solids={rects:Rectangle[];rings:number[][][]};
/** Broad phase for one synchronous resident update. The exact collision test is
 * unchanged. Compare all authored coordinates once per update, so in-place map
 * edits rebuild the index without relying on callers to invalidate a cache. */
export class ResidentWalkQuery {
 private snapshot:number[]=[];
 private checked=false;
 private buckets=new Map<string,Solids>();
 private all:Solids={rects:[],rings:[]};
 private overflow:Solids={rects:[],rings:[]};
 constructor(private world:NavWorld){}
 beginUpdate(){this.checked=false;}
 private coordinates(visit:(value:number)=>void){
  const w=this.world;
  visit(w.colliders.length);
  for(const r of w.colliders){visit(r.x);visit(r.z);visit(r.width);visit(r.depth);}
  visit(w.collisionPolygons.length);
  for(const {ring}of w.collisionPolygons){visit(ring.length);for(const p of ring){visit(p[0]);visit(p[1]);}}
  visit(w.navObstacles?.length??0);
  for(const obstacle of w.navObstacles??[]){
   if('ring'in obstacle){visit(1);visit(obstacle.ring.length);for(const p of obstacle.ring){visit(p[0]);visit(p[1]);}}
   else{visit(0);visit(obstacle.x);visit(obstacle.z);visit(obstacle.width);visit(obstacle.depth);}
  }
 }
 private prepare(){
  if(this.checked)return;this.checked=true;
  let index=0,changed=false;
  this.coordinates(value=>{if(!Object.is(this.snapshot[index++],value))changed=true;});
  if(!changed&&index===this.snapshot.length)return;
  this.snapshot=[];this.coordinates(value=>this.snapshot.push(value));
  // Own the indexed coordinates: replacing an object with equal coordinates
  // must not leave an old object able to mutate the current world's index.
  const copyRing=(ring:number[][])=>ring.map(p=>[p[0],p[1]]);
  this.buckets.clear();this.all={rects:this.world.colliders.map(r=>({...r})),rings:this.world.collisionPolygons.map(p=>copyRing(p.ring))};this.overflow={rects:[],rings:[]};
  for(const obstacle of this.world.navObstacles??[])if('ring'in obstacle)this.all.rings.push(copyRing(obstacle.ring));else this.all.rects.push({...obstacle});
  let references=0;
  const add=(kind:keyof Solids,solid:Rectangle|number[][],minX:number,maxX:number,minZ:number,maxZ:number)=>{
   const x0=Math.floor((minX-RADIUS)/CELL),x1=Math.floor((maxX+RADIUS)/CELL),z0=Math.floor((minZ-RADIUS)/CELL),z1=Math.floor((maxZ+RADIUS)/CELL);
   // Malformed/huge solids retain the exact full test without unbounded buckets.
   const cells=(x1-x0+1)*(z1-z0+1);
   if(![x0,x1,z0,z1].every(Number.isSafeInteger)||x1<x0||z1<z0||cells>4096||references+cells>65536){
    if(kind==='rects')this.overflow.rects.push(solid as Rectangle);else this.overflow.rings.push(solid as number[][]);return;
   }
   references+=cells;
   for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
    const key=`${x},${z}`;let bucket=this.buckets.get(key);if(!bucket){bucket={rects:[],rings:[]};this.buckets.set(key,bucket);}
    if(kind==='rects')bucket.rects.push(solid as Rectangle);else bucket.rings.push(solid as number[][]);
   }
  };
  for(const r of this.all.rects)add('rects',r,r.x-r.width/2,r.x+r.width/2,r.z-r.depth/2,r.z+r.depth/2);
  for(const ring of this.all.rings){
   let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
   for(const p of ring){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[1]);maxZ=Math.max(maxZ,p[1]);}
   add('rings',ring,minX,maxX,minZ,maxZ);
  }
 }
 valid(x:number,z:number){
  this.prepare();const point={x,z},bounds=this.world.walkBounds;
  if(!Number.isFinite(x)||!Number.isFinite(z))return validWalkPoint(point,bounds,this.all.rects,this.all.rings);
  const bucket=this.buckets.get(`${Math.floor(x/CELL)},${Math.floor(z/CELL)}`);
  return validWalkPoint(point,bounds,bucket?.rects??[],bucket?.rings??[])&&validWalkPoint(point,bounds,this.overflow.rects,this.overflow.rings);
 }
}

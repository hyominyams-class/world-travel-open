import {moveWithSliding} from '../world/cityhallGeometry';
import type {NavWorld} from './navigation';
import {perfFlag} from './perfFlags';

type Rect={x:number;z:number;width:number;depth:number};
/** 3-13 (`walkLean`): the candidate lists are reused (sliding does not keep them) and each
 * collision ring's bounds are measured once; rings are authored data, never edited in place. */
const rectList:Rect[]=[],ringList:number[][][]=[];
const ringBounds=new WeakMap<number[][],Float64Array>();
function ringBox(ring:number[][]):Float64Array{
 let box=ringBounds.get(ring);
 if(!box){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<ring.length;i++){const p=ring[i];x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[1]);z1=Math.max(z1,p[1]);}
  box=Float64Array.of(x0,x1,z0,z1);ringBounds.set(ring,box);
 }
 return box;
}
/** Same lists, in the same order, as the spread-and-filter form below. */
function nearbyShapes(world:NavWorld,minX:number,maxX:number,minZ:number,maxZ:number):void{
 rectList.length=0;ringList.length=0;
 const near=(r:Rect)=>r.x+r.width/2>=minX&&r.x-r.width/2<=maxX&&r.z+r.depth/2>=minZ&&r.z-r.depth/2<=maxZ;
 const touches=(ring:number[][])=>{const b=ringBox(ring);return b[1]>=minX&&b[0]<=maxX&&b[3]>=minZ&&b[2]<=maxZ;};
 const colliders=world.colliders,polygons=world.collisionPolygons,obstacles=world.navObstacles;
 for(let i=0;i<colliders.length;i++)if(near(colliders[i]))rectList.push(colliders[i]);
 if(obstacles)for(let i=0;i<obstacles.length;i++){const v=obstacles[i];if('width'in v&&near(v))rectList.push(v);}
 for(let i=0;i<polygons.length;i++)if(touches(polygons[i].ring))ringList.push(polygons[i].ring);
 if(obstacles)for(let i=0;i<obstacles.length;i++){const v=obstacles[i];if('ring'in v&&touches(v.ring))ringList.push(v.ring);}
}
export function stepPlayer(world:NavWorld,from:{x:number;z:number},delta:{x:number;z:number},dt:number){
 // Sliding can only visit points inside this swept rectangle. A conservative
 // one-metre margin exceeds the collision radius and retains dynamic obstacles.
 const minX=Math.min(from.x,from.x+delta.x)-1,maxX=Math.max(from.x,from.x+delta.x)+1;
 const minZ=Math.min(from.z,from.z+delta.z)-1,maxZ=Math.max(from.z,from.z+delta.z)+1;
 let rects:Rect[],rings:number[][][];
 if(perfFlag('walkLean')){nearbyShapes(world,minX,maxX,minZ,maxZ);rects=rectList;rings=ringList;}
 else{
 rects=[...world.colliders,...(world.navObstacles??[]).filter(v=>'width'in v)].filter(r=>r.x+r.width/2>=minX&&r.x-r.width/2<=maxX&&r.z+r.depth/2>=minZ&&r.z-r.depth/2<=maxZ);
 rings=[...world.collisionPolygons.map(p=>p.ring),...(world.navObstacles??[]).flatMap(v=>'ring'in v?[v.ring]:[])].filter(r=>{
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const p of r){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[1]);z1=Math.max(z1,p[1]);}
  return x1>=minX&&x0<=maxX&&z1>=minZ&&z0<=maxZ;
 });
 }
 let p={x:from.x,z:from.z};const n=Math.max(1,Math.ceil(dt/(1/60)));
 for(let i=0;i<n;i++)p=moveWithSliding(p,{x:delta.x/n,z:delta.z/n},world.walkBounds,rects,rings);
 return p;
}
export {playerSpeed} from './playerSpeed';
/** Keep a planted foot during a sharp change of direction instead of strafing the avatar. */
export function turnMovementFactor(angleRadians:number):number {
 return Math.max(.12,1-.88*Math.min(1,Math.abs(angleRadians)/(Math.PI*.75)));
}
export function approachSpeed(current:number,target:number,dt:number){const maxChange=(target>current?target/.15:3.4/.12)*dt;return current+Math.max(-maxChange,Math.min(maxChange,target-current));}

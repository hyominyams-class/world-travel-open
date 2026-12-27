import {moveWithSliding,type Bounds,type Point2,type Rectangle} from '../../src/world/cityhallGeometry';
import type {NavWorld} from '../../src/life/navigation';

type Ring=number[][];
const CELL=12,MAX_BUCKETS=65536,MAX_QUERY_CELLS=64;

function sweptBounds(from:Point2,delta:Point2):Bounds{
 // Axis splitting keeps the tested points within this swept box. The one
 // metre margin is larger than the existing collision radius.
 return {minX:Math.min(from.x,from.x+delta.x)-1,maxX:Math.max(from.x,from.x+delta.x)+1,
  minZ:Math.min(from.z,from.z+delta.z)-1,maxZ:Math.max(from.z,from.z+delta.z)+1};
}
function overlaps(a:Bounds,b:Bounds):boolean{
 return a.maxX>=b.minX&&a.minX<=b.maxX&&a.maxZ>=b.minZ&&a.minZ<=b.maxZ;
}
function rectangleBounds(r:Rectangle):Bounds{
 return {minX:r.x-r.width/2,maxX:r.x+r.width/2,minZ:r.z-r.depth/2,maxZ:r.z+r.depth/2};
}
function rectangleOverlaps(r:Rectangle,sweep:Bounds):boolean{
 return r.x+r.width/2>=sweep.minX&&r.x-r.width/2<=sweep.maxX&&r.z+r.depth/2>=sweep.minZ&&r.z-r.depth/2<=sweep.maxZ;
}
function ringBounds(ring:Ring):Bounds{
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(const p of ring){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[1]);maxZ=Math.max(maxZ,p[1]);}
 return {minX,maxX,minZ,maxZ};
}
function addLiveObstacles(world:NavWorld,sweep:Bounds,rects:Rectangle[],rings:Ring[]){
 for(const obstacle of world.navObstacles??[]){
  if('width' in obstacle&&rectangleOverlaps(obstacle,sweep))rects.push(obstacle);
  if('ring' in obstacle&&overlaps(ringBounds(obstacle.ring),sweep))rings.push(obstacle.ring);
 }
}
function slide(world:NavWorld,from:Point2,delta:Point2,dt:number,rects:Rectangle[],rings:Ring[]){
 let p={x:from.x,z:from.z};const n=Math.max(1,Math.ceil(dt/(1/60)));
 for(let i=0;i<n;i++)p=moveWithSliding(p,{x:delta.x/n,z:delta.z/n},world.walkBounds,rects,rings);
 return p;
}
export function stepPlayer(world:NavWorld,from:Point2,delta:Point2,dt:number){
 const sweep=sweptBounds(from,delta);
 const rects=world.colliders.filter(r=>rectangleOverlaps(r,sweep));
 const rings=world.collisionPolygons.map(p=>p.ring).filter(r=>overlaps(ringBounds(r),sweep));
 addLiveObstacles(world,sweep,rects,rings);
 return slide(world,from,delta,dt,rects,rings);
}

type Entry<T>={shape:T;bounds:Bounds;order:number};
type Grid<T>={cells:Map<string,Entry<T>[]>;overflow:Entry<T>[]};
function cellsFor(bounds:Bounds){
 const minX=Math.floor(bounds.minX/CELL),maxX=Math.floor(bounds.maxX/CELL);
 const minZ=Math.floor(bounds.minZ/CELL),maxZ=Math.floor(bounds.maxZ/CELL);
 if(![minX,maxX,minZ,maxZ].every(Number.isSafeInteger)||minX>maxX||minZ>maxZ)return;
 return {minX,maxX,minZ,maxZ,count:(maxX-minX+1)*(maxZ-minZ+1)};
}
function buildGrid<T>(shapes:T[],boundsFor:(shape:T)=>Bounds):Grid<T>{
 const cells=new Map<string,Entry<T>[]>(),overflow:Entry<T>[]=[];
 let references=0;
 for(const [order,shape] of shapes.entries()){
  const bounds=boundsFor(shape),cover=cellsFor(bounds),entry={shape,bounds,order};
  if(!cover||cover.count>MAX_QUERY_CELLS||references+cover.count>MAX_BUCKETS){overflow.push(entry);continue;}
  references+=cover.count;
  for(let x=cover.minX;x<=cover.maxX;x++)for(let z=cover.minZ;z<=cover.maxZ;z++){
   const key=`${x},${z}`,bucket=cells.get(key);
   if(bucket)bucket.push(entry);else cells.set(key,[entry]);
  }
 }
 return {cells,overflow};
}
function select<T>(grid:Grid<T>,cover:NonNullable<ReturnType<typeof cellsFor>>,sweep:Bounds):T[]{
 const selected=new Set<Entry<T>>();
 for(let x=cover.minX;x<=cover.maxX;x++)for(let z=cover.minZ;z<=cover.maxZ;z++){
  for(const entry of grid.cells.get(`${x},${z}`)??[])if(overlaps(entry.bounds,sweep))selected.add(entry);
 }
 for(const entry of grid.overflow)if(overlaps(entry.bounds,sweep))selected.add(entry);
 return [...selected].sort((a,b)=>a.order-b.order).map(entry=>entry.shape);
}

/** Create after the scene has assembled its fixed geometry. Stage obstacles
 * and walk bounds are always live. Other callers can use the unindexed path
 * for editing individual static shapes in place. */
export function preparePlayerMovement(world:NavWorld){
 const rectangles=world.colliders,polygons=world.collisionPolygons;
 const rectangleCount=rectangles.length,polygonCount=polygons.length;
 if(rectangleCount+polygonCount<64)return (from:Point2,delta:Point2,dt:number)=>stepPlayer(world,from,delta,dt);
 const rectangleGrid=buildGrid(rectangles,rectangleBounds),ringGrid=buildGrid(polygons.map(p=>p.ring),ringBounds);
 return (from:Point2,delta:Point2,dt:number)=>{
  const sweep=sweptBounds(from,delta),cover=cellsFor(sweep);
  if(!cover||cover.count>MAX_QUERY_CELLS||rectangles!==world.colliders||polygons!==world.collisionPolygons||
   rectangleCount!==rectangles.length||polygonCount!==polygons.length)return stepPlayer(world,from,delta,dt);
  const rects=select(rectangleGrid,cover,sweep),rings=select(ringGrid,cover,sweep);
  addLiveObstacles(world,sweep,rects,rings);
  return slide(world,from,delta,dt,rects,rings);
 };
}


import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {InstancedMesh} from '@babylonjs/core/Meshes/instancedMesh';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';

/** Ground-plane box; with regions only triangles reaching into one of them are indexed, and
 * `covers` tells the caller whether a segment can be answered from the grid alone. */
export type SightRegion={minX:number;maxX:number;minZ:number;maxZ:number};
type BuildOptions={exclude?(mesh:AbstractMesh):boolean;sliceMs?:number;maxTriangles?:number;isDead?():boolean;regions?:readonly SightRegion[]};
type Owner={mesh:AbstractMesh;world:Matrix;inverse:Matrix;flag:number;special:boolean;moved:boolean};
const MAX_CELLS=2_000_000,MAX_REFERENCES=16_000_000;

/** Static world triangles in CSR cells. Geometry/material configuration is fixed at build;
 * visibility and world transforms remain live. No Babylon point cache is built for static owners. */
export class SightGrid {
 private vertices=new Float32Array(0);
 private triangleOwners=new Uint32Array(0);
 private triangleSubmeshes=new Uint32Array(0);
 private submeshes:SubMesh[]=[];
 private subStamps=new Uint32Array(0);private subHits=new Uint8Array(0);
 private offsets=new Uint32Array(0);
 private indices=new Uint32Array(0);
 private mailbox=new Uint32Array(0);
 private owners:Owner[]=[];
 private ownerStamps=new Uint32Array(0);
 private ownerVisible=new Uint8Array(0);
 private fallback=new Uint32Array(0);
 private stamp=0;
 private cellSize=1;private nx=0;private ny=0;private nz=0;
 private minX=Infinity;private minY=Infinity;private minZ=Infinity;
 private maxX=-Infinity;private maxY=-Infinity;private maxZ=-Infinity;
 private x0=0;private y0=0;private z0=0;private x1=0;private y1=0;private z1=0;
 private ray=new Ray(new Vector3(),new Vector3());
 private localRay=new Ray(new Vector3(),new Vector3());
 private inverse=Matrix.Identity();private thin=Matrix.Identity();private combined=Matrix.Identity();
 private regions?:readonly SightRegion[];
 // The current query's segment as plain numbers, read by every triangle test.
 private qox=0;private qoy=0;private qoz=0;private qdx=0;private qdy=0;private qdz=0;private qlength=0;private qepsilon=0;

 static async build(meshes:readonly AbstractMesh[],options:BuildOptions={}):Promise<SightGrid|undefined>{
  const grid=new SightGrid(),limit=options.maxTriangles??1_500_000,slice=Math.max(.1,options.sliceMs??6);
  let deadline=performance.now()+slice,work=0,count=0;
  const dead=()=>options.isDead?.()??false;
  const checkpoint=()=>{
   if(performance.now()<deadline)return;
   return new Promise<void>(resolve=>setTimeout(()=>{deadline=performance.now()+slice;resolve();},0));
  };
  if(dead())return undefined;
  const sources:{owner:number;positions:ArrayLike<number>;indices:ArrayLike<number>;ranges:{start:number;end:number;sub:number}[];indexed:boolean}[]=[];
  const seen=new Set<AbstractMesh>();
  for(const mesh of meshes){
   if(!seen.has(mesh)&&!mesh.isDisposed()&&!options.exclude?.(mesh)){
    seen.add(mesh);
    const source=mesh instanceof InstancedMesh?mesh.sourceMesh:mesh instanceof Mesh?mesh:undefined;
    const positions=source?.getVerticesData(VertexBuffer.PositionKind);
    if(source&&positions?.length&&mesh.subMeshes?.length){
     const world=mesh.computeWorldMatrix(true),indices=source.getIndices()??[],indexed=indices.length>0;
     const special=!!(mesh.skeleton||source.morphTargetManager||mesh.morphTargetManager||
      (mesh instanceof Mesh&&mesh.hasThinInstances&&mesh.thinInstanceEnablePicking)||world.determinant()===0||
      /LinesMesh|GreasedLine/.test(mesh.getClassName())||
      mesh.subMeshes.some(sub=>!sub.getMaterial()||sub.getMaterial()!.fillMode!==0));
     const owner=grid.owners.length;
     grid.owners.push({mesh,world:world.clone(),inverse:world.clone().invert(),flag:world.updateFlag,special,moved:false});
     if(!special&&(indexed||source.isUnIndexed)){
      const ranges:{start:number;end:number;sub:number}[]=[];
      for(const sub of mesh.subMeshes){
       const start=indexed?sub.indexStart:sub.verticesStart,end=start+(indexed?sub.indexCount:sub.verticesCount);
       const subIndex=mesh.subMeshes.length>1?grid.submeshes.push(sub):0;
       ranges.push({start,end,sub:subIndex});count+=Math.ceil((end-start)/3);
       if(!options.regions&&count>limit)return undefined;
       if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
      }
      sources.push({owner,positions,indices,ranges,indexed});
     }
    }
   }
   if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
  }
  if(!grid.owners.length||dead())return undefined;
  // With regions most triangles of a large shell are dropped, so the arrays grow as triangles are kept.
  const regions=options.regions;grid.regions=regions;
  let capacity=regions?Math.min(count,65_536):count;
  grid.vertices=new Float32Array(capacity*9);grid.triangleOwners=new Uint32Array(capacity);grid.triangleSubmeshes=new Uint32Array(capacity);
  const point=new Vector3();let triangle=0;
  for(const source of sources)for(const range of source.ranges)for(let i=range.start;i<range.end;i+=3){
   const a=source.indexed?source.indices[i]:i,b=source.indexed?source.indices[i+1]:i+1,c=source.indexed?source.indices[i+2]:i+2;
   if(a>=0&&b>=0&&c>=0&&a*3+2<source.positions.length&&b*3+2<source.positions.length&&c*3+2<source.positions.length){
    if(triangle>=capacity){
     if(triangle>=limit)return undefined;
     capacity=Math.min(count,limit,capacity*2);
     const vertices=new Float32Array(capacity*9);vertices.set(grid.vertices);grid.vertices=vertices;
     const owners=new Uint32Array(capacity);owners.set(grid.triangleOwners);grid.triangleOwners=owners;
     const subs=new Uint32Array(capacity);subs.set(grid.triangleSubmeshes);grid.triangleSubmeshes=subs;
    }
    const world=grid.owners[source.owner].world;
    for(let j=0;j<3;j++){
     const vertex=(j===0?a:j===1?b:c)*3;
     Vector3.TransformCoordinatesFromFloatsToRef(source.positions[vertex],source.positions[vertex+1],source.positions[vertex+2],world,point);
     const at=triangle*9+j*3;grid.vertices[at]=point.x;grid.vertices[at+1]=point.y;grid.vertices[at+2]=point.z;
    }
    grid.triangleBounds(triangle);
    if(grid.inRegions()){
     grid.triangleOwners[triangle]=source.owner;grid.triangleSubmeshes[triangle]=range.sub;triangle++;
     grid.minX=Math.min(grid.minX,grid.x0);grid.minY=Math.min(grid.minY,grid.y0);grid.minZ=Math.min(grid.minZ,grid.z0);
     grid.maxX=Math.max(grid.maxX,grid.x1);grid.maxY=Math.max(grid.maxY,grid.y1);grid.maxZ=Math.max(grid.maxZ,grid.z1);
    }
   }
   if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
  }
  if(!triangle&&!grid.owners.some(owner=>owner.special))return undefined;
  // Copies, so the larger build buffers are freed.
  grid.vertices=grid.vertices.slice(0,triangle*9);grid.triangleOwners=grid.triangleOwners.slice(0,triangle);grid.triangleSubmeshes=grid.triangleSubmeshes.slice(0,triangle);
  grid.mailbox=new Uint32Array(triangle);
  grid.ownerStamps=new Uint32Array(grid.owners.length);grid.ownerVisible=new Uint8Array(grid.owners.length);grid.fallback=new Uint32Array(grid.owners.length);
  grid.subStamps=new Uint32Array(grid.submeshes.length+1);grid.subHits=new Uint8Array(grid.submeshes.length+1);
  if(triangle){
   // Prefer metre cells; grow only for very large scenes or pathological AABB duplication.
   let counts:Uint32Array,total=0;
   for(;;){
    grid.nx=Math.max(1,Math.ceil((grid.maxX-grid.minX)/grid.cellSize));
    grid.ny=Math.max(1,Math.ceil((grid.maxY-grid.minY)/grid.cellSize));
    grid.nz=Math.max(1,Math.ceil((grid.maxZ-grid.minZ)/grid.cellSize));
    const cells=grid.nx*grid.ny*grid.nz;
    if(cells>MAX_CELLS){grid.cellSize*=Math.max(1.25,Math.cbrt(cells/MAX_CELLS));continue;}
    counts=new Uint32Array(cells);total=0;
    for(let t=0;t<triangle;t++){
     grid.triangleCells(t);total+=(grid.x1-grid.x0+1)*(grid.y1-grid.y0+1)*(grid.z1-grid.z0+1);
     if(total>MAX_REFERENCES)break;
     for(let z=grid.z0;z<=grid.z1;z++)for(let y=grid.y0;y<=grid.y1;y++)for(let x=grid.x0;x<=grid.x1;x++){
      counts[x+grid.nx*(y+grid.ny*z)]++;
      if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
     }
     if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
    }
    if(total<=MAX_REFERENCES)break;
    grid.cellSize*=2;
    const pause=checkpoint();if(pause)await pause;if(dead())return undefined;
   }
   grid.offsets=new Uint32Array(counts.length+1);
   for(let i=0;i<counts.length;i++){
    grid.offsets[i+1]=grid.offsets[i]+counts[i];counts[i]=grid.offsets[i];
    if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
   }
   grid.indices=new Uint32Array(total);
   for(let t=0;t<triangle;t++){
    grid.triangleCells(t);
    for(let z=grid.z0;z<=grid.z1;z++)for(let y=grid.y0;y<=grid.y1;y++)for(let x=grid.x0;x<=grid.x1;x++){
     const cell=x+grid.nx*(y+grid.ny*z);grid.indices[counts[cell]++]=t;
     if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
    }
    if((++work&255)===0){const pause=checkpoint();if(pause)await pause;if(dead())return undefined;}
   }
  }
  return dead()?undefined:grid;
 }

 // Babylon accepts barycentrics just beyond triangle edges. Include that fringe in cells.
 private triangleBounds(t:number):void{
  const v=this.vertices,i=t*9,e=this.ray.epsilon;
  const px=2*e*(Math.abs(v[i+3]-v[i])+Math.abs(v[i+6]-v[i]))+1e-5;
  const py=2*e*(Math.abs(v[i+4]-v[i+1])+Math.abs(v[i+7]-v[i+1]))+1e-5;
  const pz=2*e*(Math.abs(v[i+5]-v[i+2])+Math.abs(v[i+8]-v[i+2]))+1e-5;
  this.x0=Math.min(v[i],v[i+3],v[i+6])-px;this.x1=Math.max(v[i],v[i+3],v[i+6])+px;
  this.y0=Math.min(v[i+1],v[i+4],v[i+7])-py;this.y1=Math.max(v[i+1],v[i+4],v[i+7])+py;
  this.z0=Math.min(v[i+2],v[i+5],v[i+8])-pz;this.z1=Math.max(v[i+2],v[i+5],v[i+8])+pz;
 }
 /** The last triangleBounds() box reaches into a region on the ground plane. */
 private inRegions():boolean{
  for(const r of this.regions??[])if(this.x1>=r.minX&&this.x0<=r.maxX&&this.z1>=r.minZ&&this.z0<=r.maxZ)return true;
  return !this.regions;
 }
 /** The segment from `origin` to `end` lies inside one region, so every triangle it can touch is indexed. */
 covers(origin:Vector3,end:Vector3):boolean{
  if(!this.regions)return true;
  const minX=Math.min(origin.x,end.x),maxX=Math.max(origin.x,end.x),minZ=Math.min(origin.z,end.z),maxZ=Math.max(origin.z,end.z);
  for(const r of this.regions)if(minX>=r.minX&&maxX<=r.maxX&&minZ>=r.minZ&&maxZ<=r.maxZ)return true;
  return false;
 }
 private triangleCells(t:number):void{
  this.triangleBounds(t);
  this.x0=Math.max(0,Math.floor((this.x0-this.minX)/this.cellSize));this.x1=Math.min(this.nx-1,Math.floor((this.x1-this.minX)/this.cellSize));
  this.y0=Math.max(0,Math.floor((this.y0-this.minY)/this.cellSize));this.y1=Math.min(this.ny-1,Math.floor((this.y1-this.minY)/this.cellSize));
  this.z0=Math.max(0,Math.floor((this.z0-this.minZ)/this.cellSize));this.z1=Math.min(this.nz-1,Math.floor((this.z1-this.minZ)/this.cellSize));
 }
 private visible(index:number):boolean{
  if(this.ownerStamps[index]!==this.stamp){
   const owner=this.owners[index],mesh=owner.mesh;this.ownerStamps[index]=this.stamp;
   let hit=!mesh.isDisposed()&&mesh.isEnabled()&&mesh.isVisible;
   // Babylon's local mesh bounds can reject hits in the barycentric fringe (notably planes).
   if(hit&&!owner.special&&!owner.moved){
    Ray.TransformToRef(this.ray,owner.inverse,this.localRay);const bounds=mesh.getBoundingInfo();
    hit=this.localRay.intersectsSphere(bounds.boundingSphere)&&this.localRay.intersectsBox(bounds.boundingBox);
   }
   this.ownerVisible[index]=hit?1:0;
  }
  return this.ownerVisible[index]===1;
 }
 private subHit(sub:number,owner:number):boolean{
  if(!sub)return true;
  if(this.subStamps[sub]!==this.stamp){
   this.subStamps[sub]=this.stamp;Ray.TransformToRef(this.ray,this.owners[owner].inverse,this.localRay);
   this.subHits[sub]=this.submeshes[sub-1].canIntersects(this.localRay)?1:0;
  }
  return this.subHits[sub]===1;
 }

 blocked(origin:Vector3,direction:Vector3,maxDistance:number):boolean{
  if(maxDistance<0||!this.owners.length)return false;
  this.stamp=(this.stamp+1)>>>0;
  if(!this.stamp){this.mailbox.fill(0);this.ownerStamps.fill(0);this.subStamps.fill(0);this.stamp=1;}
  this.ray.origin.copyFrom(origin);this.ray.direction.copyFrom(direction);this.ray.length=maxDistance;
  this.qox=origin.x;this.qoy=origin.y;this.qoz=origin.z;this.qdx=direction.x;this.qdy=direction.y;this.qdz=direction.z;this.qlength=maxDistance;this.qepsilon=this.ray.epsilon;
  let fallbackCount=0;
  // Scan transforms even for owners outside the visited cells: a moved wall can enter the ray.
  // The fallback list is reused and remains empty for an ordinary static scene.
  for(let i=0;i<this.owners.length;i++){
   const owner=this.owners[i];
   if(owner.mesh.isDisposed())continue;
   if(!owner.special){
    const world=owner.mesh.computeWorldMatrix();
    if(world.updateFlag!==owner.flag){
     owner.flag=world.updateFlag;owner.moved=false;
     for(let j=0;j<16;j++)if(world.m[j]!==owner.world.m[j]){owner.moved=true;break;}
    }
   }
   if(owner.special||owner.moved)this.fallback[fallbackCount++]=i;
  }
  for(let i=0;i<fallbackCount;i++)if(this.visible(this.fallback[i])&&this.nativeBlocked(this.owners[this.fallback[i]].mesh))return true;
  if(!this.nx)return false;
  const ox=origin.x,oy=origin.y,oz=origin.z,dx=direction.x,dy=direction.y,dz=direction.z;
  let enter=0,exit=maxDistance;
  // Slab clipping, including rays starting inside the grid and axis-parallel rays.
  for(let axis=0;axis<3;axis++){
   const o=axis===0?ox:axis===1?oy:oz,d=axis===0?dx:axis===1?dy:dz;
   const lo=axis===0?this.minX:axis===1?this.minY:this.minZ,hi=axis===0?this.maxX:axis===1?this.maxY:this.maxZ;
   if(d===0){if(o<lo||o>hi)return false;}
   else{let a=(lo-o)/d,b=(hi-o)/d;if(a>b){const swap=a;a=b;b=swap;}enter=Math.max(enter,a);exit=Math.min(exit,b);if(enter>exit)return false;}
  }
  const size=this.cellSize,sx=dx>0?1:dx<0?-1:0,sy=dy>0?1:dy<0?-1:0,sz=dz>0?1:dz<0?-1:0;
  let x=Math.max(0,Math.min(this.nx-1,Math.floor((ox+dx*enter-this.minX)/size)));
  let y=Math.max(0,Math.min(this.ny-1,Math.floor((oy+dy*enter-this.minY)/size)));
  let z=Math.max(0,Math.min(this.nz-1,Math.floor((oz+dz*enter-this.minZ)/size)));
  const tx=sx?size/Math.abs(dx):Infinity,ty=sy?size/Math.abs(dy):Infinity,tz=sz?size/Math.abs(dz):Infinity;
  let nextX=sx?(this.minX+(x+(sx>0?1:0))*size-ox)/dx:Infinity;
  let nextY=sy?(this.minY+(y+(sy>0?1:0))*size-oy)/dy:Infinity;
  let nextZ=sz?(this.minZ+(z+(sz>0?1:0))*size-oz)/dz:Infinity;
  for(;;){
   const cell=x+this.nx*(y+this.ny*z);
   for(let i=this.offsets[cell];i<this.offsets[cell+1];i++){
    const t=this.indices[i];if(this.mailbox[t]===this.stamp)continue;this.mailbox[t]=this.stamp;
    const owner=this.triangleOwners[t];
    if(!this.owners[owner].moved&&this.visible(owner)&&this.subHit(this.triangleSubmeshes[t],owner)&&this.intersectsTriangle(t))return true;
   }
   const next=Math.min(nextX,nextY,nextZ);if(next>exit||next===Infinity)return false;
   if(nextX===next){x+=sx;nextX+=tx;}if(nextY===next){y+=sy;nextY+=ty;}if(nextZ===next){z+=sz;nextZ+=tz;}
   if(x<0||x>=this.nx||y<0||y>=this.ny||z<0||z>=this.nz)return false;
  }
 }

 // Scalar copy of Ray.intersectsTriangle: two-sided, exact-zero determinant, inclusive length.
 private intersectsTriangle(t:number):boolean{
  const v=this.vertices,i=t*9,e=this.qepsilon,dx=this.qdx,dy=this.qdy,dz=this.qdz;
  const ax=v[i+3]-v[i],ay=v[i+4]-v[i+1],az=v[i+5]-v[i+2];
  const bx=v[i+6]-v[i],by=v[i+7]-v[i+1],bz=v[i+8]-v[i+2];
  const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx,det=ax*px+ay*py+az*pz;
  if(det===0)return false;
  const inv=1/det,tx=this.qox-v[i],ty=this.qoy-v[i+1],tz=this.qoz-v[i+2],bv=(tx*px+ty*py+tz*pz)*inv;
  if(bv<-e||bv>1+e)return false;
  const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax,bw=(dx*qx+dy*qy+dz*qz)*inv;
  if(bw<-e||bv+bw>1+e)return false;
  const distance=(bx*qx+by*qy+bz*qz)*inv;
  return distance>=0&&distance<=this.qlength;
 }
 private nativeBlocked(mesh:AbstractMesh):boolean{
  const world=mesh.computeWorldMatrix();world.invertToRef(this.inverse);Ray.TransformToRef(this.ray,this.inverse,this.localRay);
  const name=mesh.getClassName(),threshold=name==='LinesMesh'||name==='InstancedLinesMesh'||name==='GreasedLineMesh'?(mesh as Mesh&{intersectionThreshold:number}).intersectionThreshold:0;
  const bounds=mesh.getBoundingInfo();
  if(!this.localRay.intersectsSphere(bounds.boundingSphere,threshold)||!this.localRay.intersectsBox(bounds.boundingBox,threshold))return false;
  if(mesh instanceof Mesh&&mesh.hasThinInstances&&mesh.thinInstanceEnablePicking){
   const data=mesh._thinInstanceDataStorage.matrixData;if(!data)return false;
   const count=Math.min(mesh.thinInstanceCount,data.length>>4);
   for(let i=0;i<count;i++){
    Matrix.FromArrayToRef(data,i*16,this.thin);this.thin.multiplyToRef(world,this.combined);this.combined.invertToRef(this.inverse);
    Ray.TransformToRef(this.ray,this.inverse,this.localRay);
    const raw=mesh.rawBoundingInfo;
    if(name!=='GreasedLineMesh'&&raw&&(!this.localRay.intersectsSphere(raw.boundingSphere,threshold)||!this.localRay.intersectsBox(raw.boundingBox,threshold)))continue;
    if(mesh.intersects(this.localRay,true,undefined,false,this.combined,true).hit)return true;
   }
   return false;
  }
  return mesh.intersects(this.localRay,true).hit;
 }
 dispose():void{
  this.vertices=new Float32Array(0);this.triangleOwners=new Uint32Array(0);this.offsets=new Uint32Array(0);this.indices=new Uint32Array(0);
  this.triangleSubmeshes=new Uint32Array(0);this.submeshes.length=0;this.subStamps=new Uint32Array(0);this.subHits=new Uint8Array(0);
  this.mailbox=new Uint32Array(0);this.ownerStamps=new Uint32Array(0);this.ownerVisible=new Uint8Array(0);this.fallback=new Uint32Array(0);this.owners.length=0;
 }
}

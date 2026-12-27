import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import type {Scene} from '@babylonjs/core/scene';
import type {Material} from '@babylonjs/core/Materials/material';
import {Vector3} from '@babylonjs/core/Maths/math.vector';

export const surface={
 wood:0,boards:1,rust:2,greenRoof:3,reflection:4,shop:5,lit:6,night:7,
 basalt:8,brick:9,blue:10,ochre:11,green:12,red:13,steel:14,snow:15
} as const;
export type Point=[number,number,number];
type Buffers={positions:number[];indices:number[];uvs:number[];colors:number[]};

/** Batch nearby props by area. The atlas and vertex tint are shared by every surface. */
export class DetailGeometry {
 private cells=new Map<string,Buffers>();
 private cell!:Buffers;
 private ox=0;private oy=0;private oz=0;private cos=1;private sin=0;
 at(x:number,y:number,z:number,angle=0){
  this.ox=x;this.oy=y;this.oz=z;this.cos=Math.cos(angle);this.sin=Math.sin(angle);
  const key=Math.floor((x+32)/64)+','+Math.floor((z+32)/64);
  if(!this.cells.has(key))this.cells.set(key,{positions:[],indices:[],uvs:[],colors:[]});
  this.cell=this.cells.get(key)!;
 }
 quad(a:Point,b:Point,c:Point,d:Point,tile:number,tint=0xffffff,light=1){
  const {positions,indices,uvs,colors}=this.cell;
  const start=positions.length/3;
  for(const [x,y,z] of [a,b,c,d]){
   positions.push(this.ox+x*this.cos-z*this.sin,this.oy+y,this.oz+x*this.sin+z*this.cos);
   colors.push((tint>>16)*light/255,((tint>>8)&255)*light/255,(tint&255)*light/255,1);
  }
  // Six texels of inset keep neighbouring swatches out of the seam.
  const l=(tile%4)*.25+.006,r=l+.238,top=1-Math.floor(tile/4)*.25-.006,bottom=top-.238;
  uvs.push(l,bottom,r,bottom,r,top,l,top);
  indices.push(start,start+1,start+2,start,start+2,start+3);
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,tile:number,tint=0xffffff){
  const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
  this.quad([l,b,f],[r,b,f],[r,t,f],[l,t,f],tile,tint,.94);
  this.quad([r,b,k],[l,b,k],[l,t,k],[r,t,k],tile,tint,.86);
  this.quad([r,b,f],[r,b,k],[r,t,k],[r,t,f],tile,tint,.74);
  this.quad([l,b,k],[l,b,f],[l,t,f],[l,t,k],tile,tint,.81);
  this.quad([l,t,f],[r,t,f],[r,t,k],[l,t,k],tile,tint);
  this.quad([l,b,k],[r,b,k],[r,b,f],[l,b,f],tile,tint,.56);
 }
 // Tapered spars and pipes, with a local basis that also works for vertical rods.
 rod(a:Point,b:Point,r:number,tile:number,tint=0xffffff,end=r,n=6){
  const axis=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
  const u=Vector3.Cross(axis,Math.abs(axis.y)>.95?Vector3.Right():Vector3.Up()).normalize();
  const v=Vector3.Cross(axis,u);
  const point=(p:Point,radius:number,j:number):Point=>{
   const theta=j*2*Math.PI/n,s=Math.sin(theta)*radius,c=Math.cos(theta)*radius;
   return [p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s];
  };
  for(let j=0;j<n;j++)this.quad(point(a,r,j),point(a,r,j+1),point(b,end,j+1),point(b,end,j),tile,tint,.85+.14*Math.cos(j*2*Math.PI/n));
 }
 finish(scene:Scene,material:Material){
  return [...this.cells].map(([key,data])=>{
   const mesh=new Mesh('Regional detail '+key,scene);
   const vd=Object.assign(new VertexData(),data);
   const normals:number[]=[];
   VertexData.ComputeNormals(data.positions,data.indices,normals,{useRightHandedSystem:scene.useRightHandedSystem});
   vd.normals=normals;vd.applyToMesh(mesh);
   mesh.material=material;mesh.isPickable=false;mesh.receiveShadows=true;mesh.freezeWorldMatrix();
   return mesh;
  });
 }
}

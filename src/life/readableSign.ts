import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import {Material} from '@babylonjs/core/Materials/material';

/** Each side gets its own viewer-right axis. No mirrored back UV or negative scale. */
export function readableSignGeometry(normal:Vector3,width:number,height:number){
 const n=normal.normalizeToNew(),up=Vector3.Up();
 const positions:number[]=[],normals:number[]=[],uvs:number[]=[],indices:number[]=[];
 for(const facing of [n,n.scale(-1)]){
  const right=Vector3.Cross(up,facing).normalize(),base=positions.length/3;
  for(const [x,y,u,v]of [[-.5,-.5,0,0],[.5,-.5,1,0],[.5,.5,1,1],[-.5,.5,0,1]]){
   positions.push(...right.scale(x*width).add(up.scale(y*height)).add(facing.scale(.004)).asArray());
   normals.push(...facing.asArray());uvs.push(u,v);
  }
  indices.push(base,base+1,base+2,base,base+2,base+3);
 }
 return {positions,normals,uvs,indices};
}
export function createReadableSign(scene:Scene,position:Vector3,normal:Vector3,width:number,height:number){
 const mesh=new Mesh('Readable world sign',scene),data=new VertexData();
 Object.assign(data,readableSignGeometry(normal,width,height));data.applyToMesh(mesh);
 // Geometry above is counter-clockwise on both outward faces. A right-handed
 // scene defaults new Mesh objects to clockwise, exposing the mirrored back.
 mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
 mesh.position.copyFrom(position);mesh.isPickable=false;return mesh;
}

import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import {Vector3,type Matrix} from '@babylonjs/core/Maths/math.vector';

export type MergedNormalSource={normals:ReturnType<Mesh['getVerticesData']>;world:Matrix;vertices:number};
/** Capture in MergeMeshes input order before it can dispose sources. Babylon copies the
 * local arrays during merging, so only the world matrix needs a copy here. */
export function captureMergedNormalSources(meshes:readonly Mesh[]):MergedNormalSource[]{
 return meshes.map(mesh=>({normals:mesh.getVerticesData('normal'),world:mesh.computeWorldMatrix(true).clone(),vertices:mesh.getTotalVertices()}));
}
/** Equal-length orthogonal columns include uniform reflections, whose merged normals
 * already point in the shader's direction. Check the world matrix to include parent shear. */
function uniformNormalScale(world:Matrix):boolean{
 const m=world.m,a=m[0]*m[0]+m[1]*m[1]+m[2]*m[2],b=m[4]*m[4]+m[5]*m[5]+m[6]*m[6],c=m[8]*m[8]+m[9]*m[9]+m[10]*m[10],tolerance=Math.max(a,b,c)*1e-5;
 return Math.abs(a-b)<=tolerance&&Math.abs(a-c)<=tolerance&&Math.abs(b-c)<=tolerance&&Math.abs(m[0]*m[4]+m[1]*m[5]+m[2]*m[6])<=tolerance&&Math.abs(m[0]*m[8]+m[1]*m[9]+m[2]*m[10])<=tolerance&&Math.abs(m[4]*m[8]+m[5]*m[9]+m[6]*m[10])<=tolerance;
}
/** MergeMeshes concatenates vertices in source order and bakes W*n without normalization.
 * Match NONUNIFORMSCALING's normalize(W^-T*n), leaving uniform ranges bit-identical.
 * Reuse the merged CPU array and replace its static buffer; retain no source records. */
export function correctMergedNormals(merged:Mesh,sources:readonly MergedNormalSource[]):void{
 const normals=merged.getVerticesData('normal');if(!normals)return;let offset=0,changed=false;
 for(const source of sources){
  if(source.normals&&!uniformNormalScale(source.world)){
   const transform=source.world.clone().invert().transpose(),normal=new Vector3();
   for(let i=0;i<source.vertices*3;i+=3){Vector3.TransformNormalFromFloatsToRef(source.normals[i],source.normals[i+1],source.normals[i+2],transform,normal).normalize();normals[offset+i]=normal.x;normals[offset+i+1]=normal.y;normals[offset+i+2]=normal.z;}
   changed=true;
  }
  offset+=source.vertices*3;
 }
 if(changed)merged.setVerticesData('normal',normals,false);
}

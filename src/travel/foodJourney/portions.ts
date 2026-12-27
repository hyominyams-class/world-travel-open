import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {Material} from '@babylonjs/core/Materials/material';

/** A torn wedge or a single date, independent of the large static food mesh.
 * The middle of the wedge cups the beans. The outside retains the baked crust. */
export function makePortion(parent:TransformNode,material:Material,date:boolean){
 const mesh=new Mesh(date?'Single date':'Baladi wedge',parent.getScene());
 const positions:number[]=[],indices:number[]=[],colors:number[]=[],normals:number[]=[];
 const data=new VertexData(),n=24,rows=16;
 const light=Color3.FromHexString(date?'#bd5e29':'#ffe1a5');
 const dark=Color3.FromHexString(date?'#652511':'#9c5426');
 for(let j=0;j<=rows;j++){
  const u=j/rows,arc=Math.PI*(u-.5);
  for(let i=0;i<n;i++){
   const a=2*Math.PI*i/n,c=Math.cos(a),s=Math.sin(a);
   const wrinkle=Math.sin(8*a+Math.sin(8*u))*.62+Math.sin(15*a+9*u)*.38;
   const toast=Math.sin(53*u+3*c)*Math.sin(c*12+9*u);
   if(date){
    const r=.013*Math.cos(arc)*(.98+.08*wrinkle);
    positions.push(.023*Math.sin(arc),r*s,.87*r*c);
   }else{
    const width=.034-.017*u+.0015*wrinkle;
    const thickness=.005*Math.min(1,j,rows-j);
    positions.push((u-.5)*.072+.0025*wrinkle,thickness*s+.009*c*c+.002*toast,width*c);
   }
   const color=Color3.Lerp(light,dark,date ? .48+.38*wrinkle : Math.max(0,toast*.85+.12));
   colors.push(color.r,color.g,color.b,1);
   if(j===rows)continue;
   const k=j*n+i,b=j*n+(i+1)%n;
   indices.push(k,k+n,b,b,k+n,b+n);
  }
 }
 VertexData.ComputeNormals(positions,indices,normals,{useRightHandedSystem:true});
 data.positions=positions;data.indices=indices;data.normals=normals;data.colors=colors;
 data.applyToMesh(mesh);
 mesh.parent=parent;
 mesh.material=material;mesh.renderingGroupId=3;mesh.isPickable=false;
 return mesh;
}

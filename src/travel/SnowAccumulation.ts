import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

/** Thin geometry on ledges, and ploughed edge banks. Never covers crossing paint. */
export class SnowAccumulation {
 readonly mesh:Mesh;
 constructor(scene:Scene,surfaces:readonly AbstractMesh[]){
  const positions:number[]=[],indices:number[]=[];
  const strip=(x:number,y:number,z:number,width:number,depth:number,thickness:number,seed:number)=>{
   const base=positions.length/3;
   for(let row=0;row<3;row++)for(let col=0;col<=12;col++){
    const t=col/12,edge=row===1?1:.10,noise=.78+.16*Math.sin(col*2.39+seed)+.06*Math.sin(col*5.13);
    positions.push(x+(t-.5)*width,y+thickness*edge*Math.sin(Math.PI*(.025+t*.95))*noise,z+(row-1)*depth*.5*(.86+.12*Math.sin(col+seed)));
   }
   for(let row=0;row<2;row++)for(let col=0;col<12;col++){const i=base+row*13+col;indices.push(i,i+13,i+1,i+1,i+13,i+14);}
  };
  let n=0;
  for(const m of surfaces){
   if(!/roof|bench.*(?:seat|top)|shelter seat/i.test(m.name)||/glass|lamp|signal/i.test(m.name)||!m.isEnabled())continue;
   m.computeWorldMatrix(true);const b=m.getBoundingInfo().boundingBox,w=b.maximumWorld.x-b.minimumWorld.x,d=b.maximumWorld.z-b.minimumWorld.z;
   if(w<.3||d<.15||w>35||d>25||b.maximumWorld.y<.35)continue;
   strip(b.centerWorld.x,b.maximumWorld.y+.003,b.centerWorld.z,w*.96,d*.92,.035,n++);
  }
  // Edge banks flank the open rest area; its middle and the crossing remain clear.
  for(const z of [-26,-24,-16,-14])strip(-48,.15,z,3.2,.30,.10,n++);
  const data=new VertexData();data.positions=positions;data.indices=indices;data.normals=[];VertexData.ComputeNormals(positions,indices,data.normals);
  this.mesh=new Mesh('Travel snow ledges and ploughed banks',scene);data.applyToMesh(this.mesh);this.mesh.isPickable=false;
  const material=new PBRMaterial('Travel dimensional snow',scene);material.albedoColor=new Color3(.83,.89,.95);material.roughness=.98;material.emissiveColor.set(.06,.08,.11);material.backFaceCulling=false;material.maxSimultaneousLights=4;
  this.mesh.material=material;this.mesh.freezeWorldMatrix();scene.onDisposeObservable.addOnce(()=>material.dispose());
 }
 update(winter:boolean){if(this.mesh.isEnabled()!==winter)this.mesh.setEnabled(winter);}
}

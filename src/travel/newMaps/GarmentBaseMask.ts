import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
/** A jacket replaces covered knit faces; it does not fight the original sweater at every fold.
 * Only instance indices change. Source GLB, vertices, skin weights, face, hair, hands and legs stay intact.
 */
export class GarmentBaseMask {
 private enabled=false;
 private items:{mesh:Mesh;original:number[];covered:number[];vertices:number}[]=[];
 constructor(meshes:readonly AbstractMesh[]){this.addMeshes(meshes);}
 /** Include derived first-person arms in the same reversible garment coverage. */
 addMeshes(meshes:readonly AbstractMesh[]){
  for(const mesh of meshes){
   if(!(mesh instanceof Mesh)||!mesh.skeleton||this.items.some(item=>item.mesh===mesh))continue;
   const positions=mesh.getVerticesData(VertexBuffer.PositionKind),joints=mesh.getVerticesData(VertexBuffer.MatricesIndicesKind),weights=mesh.getVerticesData(VertexBuffer.MatricesWeightsKind),indices=mesh.getIndices();
   if(!positions||!joints||!weights||!indices)continue;
   const names=new Map<number,string>();mesh.skeleton.bones.forEach((bone,i)=>names.set(bone.getIndex()>=0?bone.getIndex():i,bone.name));
   const hidden=(index:number)=>{
    const y=positions[index*3+1];if(y<.81||y>1.405)return false;
    let torso=0,hand=0,head=0;
    for(let k=0;k<4;k++){const name=names.get(joints[index*4+k])??'',weight=weights[index*4+k];if(/Spine|Shoulder|Arm|Hips/.test(name))torso+=weight;if(/Hand/.test(name))hand+=weight;if(/Head|Neck|headfront/.test(name))head+=weight;}
    return torso>.30&&hand<.30&&head<.20;
   };
   const covered:number[]=[];
   for(let i=0;i<indices.length;i+=3)if(![indices[i],indices[i+1],indices[i+2]].every(hidden))covered.push(indices[i],indices[i+1],indices[i+2]);
   if((mesh.geometry?.meshes.length??0)>1)mesh.makeGeometryUnique();this.items.push({mesh,original:Array.from(indices),covered,vertices:positions.length/3});
   if(this.enabled)mesh.setIndices(covered,positions.length/3);
  }
 }
 set(enabled:boolean){if(enabled===this.enabled)return;this.enabled=enabled;for(const item of this.items)if(!item.mesh.isDisposed())item.mesh.setIndices(enabled?item.covered:item.original,item.vertices);}
 get removedTriangles(){return this.items.reduce((n,item)=>n+(item.original.length-item.covered.length)/3,0);}
 dispose(){this.items=[];}
}

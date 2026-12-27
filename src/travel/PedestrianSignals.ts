import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import {crossingStart,crossingEnd} from './crossing';
import {captureMergedNormalSources,correctMergedNormals} from '../life/mergedNormals';

/** Two curbside pedestrian signals, with separate red-standing and green-walking lenses. */
export class PedestrianSignals {
 private roots:TransformNode[]=[];private materials:StandardMaterial[]=[];
 private red:StandardMaterial;private green:StandardMaterial;private state?:boolean;private merged:Mesh[]=[];
 /** `merge` (3-9 `signalMerge`): the fixed parts draw as one mesh per material; the lamps
  * still switch through their two materials. */
 constructor(scene:Scene,ground:(z:number,x:number)=>number,merge=false){
  const mat=(name:string,color:string)=>{const m=new StandardMaterial('Travel signal '+name,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor.set(.12,.12,.12);this.materials.push(m);return m;};
  const metal=mat('housing','#20262a'),lens=mat('unlit lens','#080d10');
  this.red=mat('standing red','#ff4035');this.green=mat('walking green','#35f080');
  const dx=crossingEnd.x-crossingStart.x,dz=crossingEnd.z-crossingStart.z,length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
  for(const [index,at] of [crossingStart,crossingEnd].entries()){
   const root=new TransformNode('Travel pedestrian signal '+index,scene);root.position.set(at.x+nx*2.65,ground(at.z,at.x),at.z+nz*2.65);this.roots.push(root);
   const pole=MeshBuilder.CreateCylinder('Travel signal pole',{height:2.9,diameter:.09,tessellation:12},scene);pole.position.y=1.45;pole.material=metal;pole.parent=root;
   for(const facing of [0,Math.PI]){
    const head=new TransformNode('Travel signal head',scene);head.parent=root;head.rotation.y=Math.atan2(-dx,-dz)+facing;head.position.y=2.48;
    const box=(name:string,w:number,h:number,d:number,x:number,y:number,z:number,material:StandardMaterial)=>{const m=MeshBuilder.CreateBox('Travel signal '+name,{width:w,height:h,depth:d},scene);m.parent=head;m.position.set(x,y,z);m.material=material;m.isPickable=false;return m;};
    if(facing===0)box('case',.43,.91,.14,0,0,0,metal);
    for(const [walking,y,material] of [[false,.215,this.red],[true,-.215,this.green]] as const){
     const disc=MeshBuilder.CreateDisc('Travel signal lens',{radius:.168,tessellation:32},scene);disc.parent=head;disc.position.set(0,y,-.078);disc.material=lens;lens.backFaceCulling=false;disc.isPickable=false;
     box('hood',.41,.035,.23,0,y+.19,-.065,metal);
     const dot=MeshBuilder.CreateSphere('Travel signal person head',{diameter:.065,segments:8},scene);dot.scaling.z=.3;dot.position.set(0,y+.105,-.09);dot.parent=head;dot.material=material;dot.isPickable=false;
     const line=(ax:number,ay:number,bx:number,by:number)=>{const sx=bx-ax,sy=by-ay;const m=box('person stroke',.029,Math.hypot(sx,sy),.014,(ax+bx)/2,y+(ay+by)/2,-.094,material);m.rotation.z=-Math.atan2(sx,sy);};
     if(walking){line(0,.065,-.025,-.025);line(-.008,.045,-.09,-.015);line(-.008,.045,.065,.005);line(-.025,-.02,-.085,-.115);line(-.025,-.02,.07,-.09);}
     else{line(0,.065,0,-.025);line(-.027,.045,-.047,-.055);line(.027,.045,.047,-.055);line(-.018,-.018,-.026,-.12);line(.018,-.018,.026,-.12);}
    }
   }
   for(const mesh of root.getChildMeshes())mesh.isPickable=false;
  }
  if(merge)for(const material of this.materials){
   const parts=this.roots.flatMap(root=>root.getChildMeshes(false)).filter((mesh):mesh is Mesh=>mesh instanceof Mesh&&mesh.material===material);
   const normals=captureMergedNormalSources(parts),mesh=parts.length>1?Mesh.MergeMeshes(parts,true,false,undefined,false,false):undefined;if(!mesh)continue;correctMergedNormals(mesh,normals);
   mesh.name=material.name+' parts';mesh.isPickable=false;mesh.freezeWorldMatrix();this.merged.push(mesh);
  }
  this.update(false);
 }
 update(green:boolean){if(green===this.state)return;this.state=green;for(const [m,on,color] of [[this.red,!green,'#ff4035'],[this.green,green,'#35f080']] as const){m.diffuseColor=Color3.FromHexString(on?color:'#17221e');m.emissiveColor=on?Color3.FromHexString(color).scale(1.3):Color3.Black();}}
 dispose(){for(const mesh of this.merged)mesh.dispose();for(const root of this.roots)root.dispose();for(const material of this.materials)material.dispose();}
}

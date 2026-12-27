import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import displays from './potteryDisplays.generated.json';

/** Original jars start at .10m and .72m. Support those surfaces without moving
 * the authored pottery or adding a new interaction. All supports share one mesh. */
export function cairoPotterySupports(scene:Scene,base:readonly AbstractMesh[]):Mesh[]{
 let material=base.find(m=>/wood|timber/i.test(m.material?.name??''))?.material;
 if(!material){const m=new PBRMaterial('EG pottery shelf wood',scene);m.albedoColor=Color3.FromHexString('#87654a').toLinearSpace();m.roughness=.88;m.maxSimultaneousLights=4;material=m;scene.onDisposeObservable.addOnce(()=>m.dispose());}
 const parts:Mesh[]=[];
 const box=(name:string,x:number,y:number,z:number,width:number,height:number,depth:number)=>{const m=MeshBuilder.CreateBox(name,{width,height,depth},scene);m.position.set(x,y,z);m.material=material;parts.push(m);};
 for(const {x,z}of displays){
  box('EG pottery display plinth',x,.05,z,.65,.10,1.85);
  box('EG pottery upper shelf',x,.695,z,.65,.05,1.85);
  for(const dx of [-.29,.29])for(const dz of [-.90,.90])box('EG pottery shelf upright',x+dx,.41,z+dz,.05,.62,.05);
 }
 const mesh=Mesh.MergeMeshes(parts,true,true)!;mesh.name='EG grounded pottery display supports';mesh.isPickable=false;mesh.receiveShadows=true;mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();mesh.doNotSyncBoundingInfo=true;return [mesh];
}

import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {Scene} from '@babylonjs/core/scene';
import type {ThirdPersonPlayer} from '../../life/ThirdPersonPlayer';
import {playerAvatars} from '../../life/playerAvatar';
import {EgyptOutfitCoverage} from './EgyptOutfitCoverage';

export class EgyptEquipment{
 readonly meshes:AbstractMesh[]=[];readonly firstPersonHidden=new Set<AbstractMesh>();readonly ready:Promise<void>;private container?:AssetContainer;private shirt?:TransformNode;private glasses?:TransformNode;private coverage:EgyptOutfitCoverage[]=[];private dead=false;
 constructor(private scene:Scene,private player:ThirdPersonPlayer,private onMeshes:(meshes:AbstractMesh[])=>void){this.ready=this.load();}
 private async load(){
  const id='woman';
  const skeleton=this.player.meshes.find(mesh=>mesh.skeleton)?.skeleton;
  const sleeveJoints=['LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand'].map(name=>skeleton?.bones.find(bone=>bone.name.replace(/^mixamorig:/,'')===name)?.getAbsoluteInverseBindMatrix().clone().invert().getTranslation()??Vector3.Zero());
  if(id==='woman')for(const material of new Set(this.player.meshes.map(mesh=>mesh.material)))if(material instanceof PBRMaterial)this.coverage.push(new EgyptOutfitCoverage(material,sleeveJoints,this.player));
  const outfitUrl='/assets/egypt/clothing/woman-outfit-v2.glb';
  const c=await LoadAssetContainerAsync(outfitUrl,this.scene);if(this.dead){c.dispose();return;}this.container=c;c.addAllToScene();
  this.shirt=new TransformNode('EG player travel shirt',this.scene);this.shirt.parent=this.player.root;this.shirt.rotation.y=playerAvatars[id].forwardYaw;
  for(const node of c.rootNodes)node.parent=this.shirt;
  for(const skeleton of c.skeletons)for(const bone of skeleton.bones){const node=this.player.rigNodes.get(bone.name.replace(/^mixamorig:/,''));if(node)bone.linkTransformNode(node);}
  for(const mesh of c.meshes)if(mesh.getTotalVertices()>0){mesh.isPickable=false;mesh.receiveShadows=false;mesh.alwaysSelectAsActiveMesh=true;this.meshes.push(mesh);this.firstPersonHidden.add(mesh);}
  for(const m of c.materials)if(m instanceof PBRMaterial){m.metallic=0;m.roughness=.95;m.backFaceCulling=false;m.maxSimultaneousLights=4;}
  const head=this.player.rigNodes.get('Head');if(!head)throw Error('Egypt head attachment unavailable');head.computeWorldMatrix(true);
  const parentScale=Vector3.One();head.getWorldMatrix().decompose(parentScale);
  const material=(name:string,color:string,roughness:number)=>{const m=new PBRMaterial(name,this.scene);m.albedoColor=Color3.FromHexString(color);m.roughness=roughness;m.metallic=0;return m;};
  const frame=material('EG sunglasses frame','#252923',.5),lens=material('EG sunglasses lenses','#4a5552',.22);lens.alpha=.38;lens.backFaceCulling=false;
  const headRotation=Quaternion.Identity();head.getWorldMatrix().decompose(undefined,headRotation);
  const nodeAt=(name:string,point:Vector3)=>{const n=new TransformNode(name,this.scene);n.parent=head;n.scaling.set(1/Math.abs(parentScale.x),1/Math.abs(parentScale.y),1/Math.abs(parentScale.z));n.position.copyFrom(Vector3.TransformCoordinates(point,head.getWorldMatrix().clone().invert()));n.rotationQuaternion=headRotation.conjugate().multiply(Quaternion.RotationAxis(Vector3.Up(),this.player.root.rotation.y));return n;};
  const add=(mesh:AbstractMesh,parent:TransformNode,m:PBRMaterial)=>{mesh.parent=parent;mesh.material=m;mesh.isPickable=false;mesh.receiveShadows=true;this.meshes.push(mesh);return mesh;};
  // The actor faces -Z. Head-bone +Y is tilted toward the face in this rig,
  // so use the actor's axes for the initial eye-height/face clearance fit.
  const faceOffset=Vector3.TransformNormal(new Vector3(0,.035,-.025),this.player.root.computeWorldMatrix(true));
  this.glasses=nodeAt('EG player sunglasses',this.player.mouthPosition().add(faceOffset));
  for(const side of [-1,1]){
   const edge=add(MeshBuilder.CreateTorus('EG glasses rim '+side,{diameter:.054,thickness:.004,tessellation:28},this.scene),this.glasses,frame);edge.rotation.x=Math.PI/2;edge.scaling.x=1.14;edge.scaling.z=.76;edge.position.x=side*.037;
   const glass=add(MeshBuilder.CreateSphere('EG glasses lens '+side,{diameter:1,segments:16},this.scene),this.glasses,lens);glass.scaling.set(.059,.040,.003);glass.position.set(side*.037,0,0);
   // Temples run back from the lenses toward the ears (+Z), never forward.
   const temple=add(MeshBuilder.CreateBox('EG glasses temple '+side,{width:.004,height:.004,depth:.11},this.scene),this.glasses,frame);temple.position.set(side*.068,.006,.052);
  }
  const bridge=add(MeshBuilder.CreateBox('EG glasses bridge',{width:.018,height:.004,depth:.006},this.scene),this.glasses,frame);bridge.position.y=.008;
  this.player.meshes.push(...this.meshes);this.onMeshes(this.meshes);this.set(false,false);
 }
 set(outfit:boolean,glasses:boolean){this.shirt?.setEnabled(outfit);for(const mask of this.coverage)mask.worn=outfit;this.glasses?.setEnabled(glasses);}
 setFirstPersonHands(visible:boolean){for(const mask of this.coverage)mask.firstPersonHands=this.player.firstPerson&&visible;}
 dispose(){this.dead=true;for(const mask of this.coverage){mask.worn=false;mask.dispose();}this.container?.dispose();this.glasses?.dispose();this.shirt?.dispose();}
}

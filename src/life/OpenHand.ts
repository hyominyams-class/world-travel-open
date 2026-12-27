import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene} from '@babylonjs/core/scene';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {Observer} from '@babylonjs/core/Misc/observable';

/** Palm centre of the open-hand asset in its own metres: fingers +Y, palm faces -Z, thumb -X. */
export const OPEN_HAND_PALM=new Vector3(.008,.065,-.022);
export const OPEN_HAND_URL='/assets/travel/hands/open-hand-r-v1.glb';
/** Avatar wrists are lighter than the MakeHuman source skin; tint toward the avatar arm. */
const SKIN_TINT=Color3.FromHexString('#fce6dc');

/** World rotation for a flat palm: fingers along `forward`, palm facing down onto the surface. */
export function palmDownRotation(forward:Vector3):Quaternion {
 const f=new Vector3(forward.x,forward.y,forward.z);if(f.lengthSquared()<1e-8)f.set(0,0,-1);f.normalize();
 const down=new Vector3(0,-1,0),normal=down.subtract(f.scale(Vector3.Dot(down,f)));
 if(normal.lengthSquared()<1e-8)normal.set(0,0,1);normal.normalize();
 const z=normal.scale(-1),x=Vector3.Cross(f,z).normalize(),m=Matrix.Identity();
 Matrix.FromXYZAxesToRef(x,f,z,m);return Quaternion.FromRotationMatrix(m);
}

interface Rig {hand:()=>TransformNode|undefined;fore:()=>TransformNode|undefined;palm?:Vector3}

/**
 * The avatar's hands are closed fists without finger joints. While a touch is in progress the
 * selected fist is folded away and this open CC0 hand rests its palm on the touched surface.
 */
export class OpenHand {
 readonly ready:Promise<void>;
 private container?:AssetContainer;private root?:TransformNode;private meshes:AbstractMesh[]=[];
 private amount=0;private visible=false;private target=Vector3.Zero();private hidden?:TransformNode;private attachToRig=false;
 private after?:Observer<Scene>;private before?:Observer<Scene>;private dead=false;
 constructor(private scene:Scene,private rig:Rig,onMeshes:(meshes:AbstractMesh[])=>void,private scale=.9,private side:'Right'|'Left'='Right'){
  this.ready=this.load(onMeshes).catch(()=>{/* The fist remains the fallback if the hand cannot load. */});
 }
 private async load(onMeshes:(meshes:AbstractMesh[])=>void){
  const c=await LoadAssetContainerAsync(OPEN_HAND_URL,this.scene);if(this.dead){c.dispose();return;}
  for(const group of c.animationGroups)group.stop();c.addAllToScene();this.container=c;
  this.root=c.transformNodes.find(n=>n.name==='HandRig_R')??c.rootNodes[0] as TransformNode;
  this.root.parent=null;this.root.rotationQuaternion=Quaternion.Identity();
  for(const mesh of c.meshes)if(mesh.getTotalVertices()>0){
   mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=true;mesh.isVisible=false;this.meshes.push(mesh);
   if(mesh.material instanceof PBRMaterial){mesh.material.albedoColor=SKIN_TINT;mesh.material.maxSimultaneousLights=4;}
  }
  onMeshes(this.meshes);
  // Restore the avatar hand before the next pose solve reads its palm.
  this.before=this.scene.onBeforeAnimationsObservable.add(()=>{if(this.hidden){this.hidden.scaling.setAll(1);this.hidden=undefined;}});
  this.after=this.scene.onAfterAnimationsObservable.add(()=>this.place());
 }
 /** amount 0..1 of an open touch at a palm target; visible when the actor or its first-person arm is drawn. */
 set(amount:number,target:Vector3|undefined,visible:boolean,attachToRig=false){
  this.amount=target?Math.max(0,Math.min(1,amount)):0;this.visible=visible;this.attachToRig=attachToRig;if(target)this.target.copyFrom(target);
 }
 get active(){return this.amount>.02&&!!this.root;}
 private place(){
  const show=this.active&&this.visible,hand=this.rig.hand(),fore=this.rig.fore();
  for(const mesh of this.meshes)mesh.isVisible=show;
  if(!show||!hand||!fore||!this.root)return;
  hand.computeWorldMatrix(true);
  const wrist=hand.getAbsolutePosition().clone(),elbow=fore.getAbsolutePosition().clone();
  // Mostly level fingers along the reach, tipped slightly with the forearm so the wrist meets the sleeve.
  const reach=this.target.subtract(elbow);reach.y*=.35;
  // The open asset's palm normal differs from the closed-fist rig. Keep the rig's
  // finger direction and palm centre, using the same down-facing touch alignment.
  const rotation=palmDownRotation(this.attachToRig?Vector3.TransformNormal(new Vector3(0,1,0),hand.getWorldMatrix()):reach),palm=OPEN_HAND_PALM.scale(this.scale);
  if(this.side==='Left')palm.x*=-1;
  const offset=Vector3.Zero();palm.rotateByQuaternionToRef(rotation,offset);
  const resting=this.target.subtract(offset),position=this.attachToRig
   ?Vector3.TransformCoordinates(this.rig.palm??Vector3.Zero(),hand.getWorldMatrix()).subtract(offset)
   :Vector3.Lerp(wrist,resting,Math.min(1,this.amount*1.4));
  this.root.position.copyFrom(position);this.root.rotationQuaternion=rotation;this.root.scaling.set(this.side==='Left'?-this.scale:this.scale,this.scale,this.scale);
  // Fold the closed fist into the wrist for this frame only.
  if(this.amount>.15){hand.scaling.setAll(.001);this.hidden=hand;}
 }
 dispose(){
  this.dead=true;if(this.hidden)this.hidden.scaling.setAll(1);
  if(this.after)this.scene.onAfterAnimationsObservable.remove(this.after);if(this.before)this.scene.onBeforeAnimationsObservable.remove(this.before);
  this.container?.dispose();
 }
}

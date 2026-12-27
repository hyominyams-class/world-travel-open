import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {AnimationGroup} from '@babylonjs/core/Animations/animationGroup';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {NavWorld} from '../../life/navigation';
import {groundHeight} from '../../life/navigation';
import {validPlayerPoint} from '../../life/thirdPersonWorld';
import type {RidingTargets} from '../../life/ridingPose';
import type {CamelPose,MountMode} from './types';
import {camelDrive,camelRouteWorld,CAMEL_GAIT_SPEED,CAMEL_WALK_SPEED} from './camelNavigation';

export {CAMEL_WALK_SPEED} from './camelNavigation';
const smooth=(v:number)=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
const CAMEL_NOSE_DOWN=-1;
/** Forward pitch (radians, + = nose down) while a camel rises or kneels. u is 0..1 through the clip. */
export function camelLurch(kind:'rise'|'kneel',u:number):number{
 u=Math.max(0,Math.min(1,u));
 if(kind==='rise')return u<.42?.26*smooth(u/.42):u<.52?.26:u<.88?.26+(-.04-.26)*smooth((u-.52)/.36):-.04*(1-smooth((u-.88)/.12));
 return u<.45?.22*smooth(u/.45):u<.55?.22:.22*(1-smooth((u-.55)/.45));
}

export class CamelController{
 readonly root:TransformNode;readonly meshes:AbstractMesh[]=[];readonly ready:Promise<void>;
 readonly routeWorld:NavWorld;
 mode:MountMode='onFoot';yaw=0;speed=0;private container?:AssetContainer;private dead=false;
 private anchors=new Map<string,TransformNode>();private gait:TransformNode;private swayAmount=0;private motions=new Map<string,AnimationGroup>();private current?:string;private animationSeconds=0;private lastFootPhase=-1;
 constructor(private scene:Scene,private world:NavWorld,private onMeshes:(meshes:AbstractMesh[])=>void,private onFoot?:(side:'left'|'right')=>void){
  this.routeWorld=camelRouteWorld(world);
  this.root=new TransformNode('EG Camel actor',scene);this.root.position.set(38,groundHeight(world,44,38),44);
  // Procedural gait sway sits between the saved pose and the model, so the saddle and rider follow it.
  this.gait=new TransformNode('EG Camel gait sway',scene);this.gait.parent=this.root;this.ready=this.load();
 }
 private async load(){
  const c=await LoadAssetContainerAsync('/assets/egypt/models/camel-v1.glb',this.scene);if(this.dead){c.dispose();return;}this.container=c;c.addAllToScene();
  for(const node of c.rootNodes)node.parent=this.gait;
  for(const node of c.transformNodes)this.anchors.set(node.name,node);
  for(const group of c.animationGroups){group.stop();for(const name of ['Idle','Walk','KneelDown','StandUp'])if(group.name===name||group.name.endsWith('|'+name))this.motions.set(name,group);}
  for(const name of ['Idle','Walk','KneelDown','StandUp'])if(!this.motions.has(name))throw Error('Camel motion missing: '+name);
  for(const name of ['SaddleSeat','ReinGripLeft','ReinGripRight','FootrestLeft','FootrestRight'])if(!this.anchors.has(name))throw Error('Camel anchor missing: '+name);
  for(const mesh of c.meshes)if(mesh.getTotalVertices()>0){mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=true;this.meshes.push(mesh);}
  for(const m of c.materials)if(m instanceof PBRMaterial){m.metallic=0;m.roughness=.86;m.maxSimultaneousLights=4;if(m.name==='Material_0')m.albedoColor=Color3.FromHexString('#d3b38b');}
  this.onMeshes(this.meshes);this.sample('Idle',0);
 }
 get position(){return this.root.position;}
 snapshot():CamelPose{return {position:this.position.asArray()as [number,number,number],yaw:this.yaw};}
 /** Returns true when a saved pose outside the current walk area had to be moved back inside. */
 restore(pose:CamelPose,mode:MountMode):boolean{
  this.position.copyFromFloats(...pose.position);this.yaw=pose.yaw;this.root.rotation.y=this.yaw;this.mode=mode;
  let moved=false;
  if(!this.valid(this.position.x,this.position.z,this.yaw)){
   const b=this.world.walkBounds,x=Math.max(b.minX+2,Math.min(b.maxX-2,this.position.x)),z=Math.max(b.minZ+2,Math.min(b.maxZ-2,this.position.z));
   search:for(let r=0;r<=12;r+=.5)for(let n=0;n<(r?24:1);n++){const xx=x+Math.cos(n*Math.PI/12)*r,zz=z+Math.sin(n*Math.PI/12)*r;if(this.valid(xx,zz,this.yaw)){this.position.x=xx;this.position.z=zz;moved=true;break search;}}
  }
  this.position.y=groundHeight(this.world,this.position.z,this.position.x);return moved;
 }
 private valid(x:number,z:number,yaw:number){
  for(const offset of [-1.18,0,1.18])for(let i=0;i<8;i++){
   const xx=x-Math.sin(yaw)*offset+Math.cos(i*Math.PI/4)*.48,zz=z-Math.cos(yaw)*offset+Math.sin(i*Math.PI/4)*.48;
   if(!validPlayerPoint(this.world,xx,zz)||xx>=92&&xx<=108&&zz>=100&&zz<=112)return false;
  }return true;
 }
 move(direction:{x:number;z:number},dt:number,brisk=false,guided=false){
  if(this.mode!=='riding'||dt<=0)return;
  const {error,targetSpeed}=camelDrive(direction,this.yaw,brisk,guided),turn=Math.max(-2.1*dt,Math.min(2.1*dt,error));
  if(this.valid(this.position.x,this.position.z,this.yaw+turn))this.yaw+=turn;
  this.root.rotation.y=this.yaw;
  this.speed+=(targetSpeed-this.speed)*(1-Math.exp(-dt*10));
  const x=this.position.x-Math.sin(this.yaw)*this.speed*dt,z=this.position.z-Math.cos(this.yaw)*this.speed*dt;
  if(this.valid(x,z,this.yaw)){this.position.x=x;this.position.z=z;}
  else {let moved=false;if(this.valid(x,this.position.z,this.yaw)){this.position.x=x;moved=true;}if(this.valid(this.position.x,z,this.yaw)){this.position.z=z;moved=true;}if(!moved)this.speed=0;}
  this.position.y=groundHeight(this.world,this.position.z,this.position.x);
  this.animationSeconds+=dt*Math.max(Math.abs(this.speed)/CAMEL_GAIT_SPEED,Math.abs(turn)>.004?.25:0);
  this.swayAmount+=(Math.min(1,Math.abs(this.speed)/CAMEL_WALK_SPEED)-this.swayAmount)*(1-Math.exp(-dt*3.5));this.applySway();
  if(Math.abs(this.speed)>.04||Math.abs(turn)>.004){this.sample('Walk',this.speed<0?1-this.animationSeconds%1:this.animationSeconds%1);const phase=Math.floor((this.animationSeconds%1)*2);if(phase!==this.lastFootPhase){this.lastFootPhase=phase;this.onFoot?.(phase===0?'left':'right');}}
  else {this.lastFootPhase=-1;this.sample('Idle',this.animationSeconds%1);}
 }
 /** Camels pace: both legs on one side swing together, so the rider rocks side to side once per
  * stride and rises twice. The clip alone moved the saddle only a few centimetres. */
 private applySway(){
  const a=this.swayAmount,phase=(this.animationSeconds%1)*Math.PI*2;
  if(a<.001){this.gait.position.setAll(0);this.gait.rotation.setAll(0);return;}
  this.gait.rotation.set(Math.sin(phase*2+.9)*.026*a,0,Math.sin(phase)*.06*a);
  this.gait.position.set(0,-Math.cos(phase*2)*.045*a,0);
 }
 get sway(){return {roll:this.gait.rotation.z,pitch:this.gait.rotation.x,lift:this.gait.position.y};}
 sample(name:string,phase:number){
  const clip=this.motions.get(name);if(!clip)return;
  if(this.current!==name){for(const group of this.motions.values())group.stop();clip.start(false);clip.pause();this.current=name;}
  clip.goToFrame(clip.from+(clip.to-clip.from)*Math.max(0,Math.min(1,phase)));this.root.computeWorldMatrix(true);
 }
 /** Plays KneelDown/StandUp with the two-stage lurch on the gait node. */
 pose(clip:'KneelDown'|'StandUp',u:number){
  this.sample(clip,u);this.swayAmount=0;this.gait.rotation.set(CAMEL_NOSE_DOWN*camelLurch(clip==='StandUp'?'rise':'kneel',u),0,0);this.gait.position.set(0,0,0);
 }
 /** Resting on its knees, ready for a rider. */
 kneel(){this.pose('KneelDown',1);}
 contact(name:string):Vector3{
  const node=this.anchors.get(name);if(!node)throw Error('Camel contact not ready');node.computeWorldMatrix(true);return node.getAbsolutePosition().clone();
 }
 ridingTargets():RidingTargets|undefined{
  if(this.mode==='onFoot'||!this.anchors.has('SaddleSeat'))return;
  return {roll:this.gait.rotation.z,pitch:this.gait.rotation.x,seat:this.contact('SaddleSeat').add(new Vector3(0,.12,0)),leftHand:this.contact('ReinGripLeft'),rightHand:this.contact('ReinGripRight'),leftFoot:this.contact('FootrestLeft').add(new Vector3(0,.065,0)),rightFoot:this.contact('FootrestRight').add(new Vector3(0,.065,0)),yaw:this.yaw,blend:1};
 }
 dispose(){this.dead=true;this.container?.dispose();this.root.dispose();}
}

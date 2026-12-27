import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import type {Scene} from '@babylonjs/core/scene';
import type {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {NavWorld} from '../../life/navigation';
import {groundHeight} from '../../life/navigation';
import {stepPlayer} from '../../life/playerMovement';
import palms from '../../life/animations/contactRig.generated.json';
import {foodMotion} from './foodMotion';
import {validPlayerPoint} from '../../life/thirdPersonWorld';
import type {ThirdPersonPlayer} from '../../life/ThirdPersonPlayer';
import type {ContactTargets} from '../../life/contactIK';
import type {RidingTargets} from '../../life/ridingPose';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import type {Locale} from '../../i18n';
import type {Place} from '../../life/state';
import type {TravelSceneBridge,TravelRequest} from '../sceneContract';
import {dressingView} from '../dressingView';
import {currentStep,atStep} from '../state';
import {egyptCanAct,egyptSheltered} from './progress';
import {egyptFurniture,gizaRestSeat,gizaTouch} from './story';
import {siwaWeaveSeat} from './gizaLayout';
import {CamelController} from './CamelController';
import {EgyptEquipment} from './EgyptEquipment';
import {EgyptIrrigation} from './EgyptIrrigation';
import {camelFindRoute,shelterDirection} from './camelNavigation';
import {findRoute} from '../../life/navigation';
import {canFinishView,ScenicCamera,scenicActionShot} from '../scenicCamera';
import {OpenHand} from '../../life/OpenHand';

const smooth=(v:number)=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
const shownFoodPhase=(t:number,pick:number,show:number,holdEnd:number)=>t<pick?.18*t/pick:t<show?.18+.16*(t-pick)/(show-pick):t<holdEnd?.34:t<.70?.34+.20*(t-holdEnd)/(.70-holdEnd):t<.80?.54+.10*(t-.70)/.10:t<.94?.64+.16*(t-.80)/.14:.94+.06*(t-.94)/.06;
/** Cairo breakfast table: the served ful and bread rest on the diner's runner (top 0.82 m). The room pack
 * (tools/blender/build_interior_pass.py) keeps that side of the table clear for them. */
const CAIRO_FUL=[-7.66,.82,-6] as const,CAIRO_BREAD=[-7.62,.82,-6.26] as const;
export class EgyptWorld{
 readonly ready:Promise<void>;readonly trafficStop=false;private dead=false;private restored=false;
 private camel?:CamelController;private equipment:EgyptEquipment;private bridge?:TravelSceneBridge;
 private irrigation?:EgyptIrrigation;
 private wheel?:AbstractMesh;private wheelRest?:Quaternion;private wheelGrip?:Vector3;private wheelRestOpened?:boolean;private approach:number[][]=[];private approachStalled=0;private heldFood?:{node:TransformNode;grip:Vector3;fingerOffset?:boolean};
 private request?:TravelRequest;private actionSeconds=0;private completedNonce=-1;private actionFrom=Vector3.Zero();private alignHip=Vector3.Zero();private oldFeet={left:Vector3.Zero(),right:Vector3.Zero()};private oldHands={left:Vector3.Zero(),right:Vector3.Zero()};private dismountFoot=Vector3.Zero();private mountFoot=Vector3.Zero();private rideBlend=0;
 private contacts?:ContactTargets;private props=new Map<string,TransformNode>();private containers:AssetContainer[]=[];private roots:TransformNode[]=[];private pulseSeconds=0;private motion={x:0,z:0};private cameraFrom?:Vector3;private targetFrom?:Vector3;private baseFov=.78;private cueIndex=-1;private foodHomes=new Map<string,Vector3>();
 private scenicCamera:ScenicCamera;
 private restBlend=0;
 private foodView?:{eye:Vector3;forward:Vector3};private mealViewReturn?:{seconds:number;forward:Vector3;date?:boolean};
 private weaveView?:{eye:Vector3;forward:Vector3;returnSeconds:number};
 private openHand?:OpenHand;private leftOpenHand?:OpenHand;
 constructor(private scene:Scene,private player:ThirdPersonPlayer,private world:NavWorld,private place:Place,private camera:UniversalCamera,worldMeshes:AbstractMesh[],private onMeshes:(meshes:AbstractMesh[])=>void,_quality:GraphicsQuality){
  this.scenicCamera=new ScenicCamera(camera);
  this.equipment=new EgyptEquipment(scene,player,onMeshes);
  if(place==='eg_siwa'){
   this.irrigation=new EgyptIrrigation(scene,worldMeshes);this.wheel=worldMeshes.find(m=>m.name.startsWith('EG Irrigation wheel'));
   if(this.wheel){
    this.wheel.unfreezeWorldMatrix();this.wheelRest=this.wheel.rotationQuaternion?.clone()??Quaternion.FromEulerVector(this.wheel.rotation);
    this.wheelGrip=Vector3.TransformCoordinates(new Vector3(-14.78,1,23.055),this.wheel.computeWorldMatrix(true).clone().invert());
    const handle=MeshBuilder.CreateCylinder('EG Irrigation wheel grip',{height:.11,diameter:.045,tessellation:12},scene);
    handle.parent=this.wheel;handle.position.copyFrom(this.wheelGrip);handle.material=this.wheel.material;handle.isPickable=false;
    const spokes=[MeshBuilder.CreateBox('EG Irrigation wheel horizontal spoke',{width:.42,height:.025,depth:.025},scene),MeshBuilder.CreateBox('EG Irrigation wheel vertical spoke',{width:.025,height:.025,depth:.42},scene)];
    for(const spoke of spokes){spoke.parent=this.wheel;spoke.material=this.wheel.material;spoke.isPickable=false;}
    const support=MeshBuilder.CreateTube('EG Irrigation valve linkage',{path:[new Vector3(-15,.88,22),new Vector3(-15,1,22),new Vector3(-15,1,23)],radius:.026,tessellation:8},scene);
    support.material=this.wheel.material;support.isPickable=false;support.receiveShadows=true;this.onMeshes([handle,support,...spokes]);
   }
  }
  if(place==='eg_giza'||place==='eg_siwa')this.openHand=new OpenHand(scene,{hand:()=>player.rigNodes.get('RightHand'),fore:()=>player.rigNodes.get('RightForeArm'),palm:Vector3.FromArray(palms.Right)},onMeshes,player.root.metadata?.avatar==='man'?.98:.9);
  if(place==='eg_siwa')this.leftOpenHand=new OpenHand(scene,{hand:()=>player.rigNodes.get('LeftHand'),fore:()=>player.rigNodes.get('LeftForeArm'),palm:Vector3.FromArray(palms.Left)},onMeshes,player.root.metadata?.avatar==='man'?.98:.9,'Left');
  if(place==='eg_giza')this.camel=new CamelController(scene,world,onMeshes,side=>{this.bridge?.onEffect?.(-1,`foot:eg_giza:camel:${side}:${Math.round(performance.now())}:earth`);});
  this.player.setRidingProvider(()=>this.ridingTargets());this.player.setContactProvider(()=>this.contacts);
  const afterPose=scene.onAfterAnimationsObservable.add(()=>{
   if(!this.heldFood||this.dead)return;
   const hand=this.player.rigNodes.get('RightHand');if(!hand)return;
   const palm=Vector3.TransformCoordinates(this.player.root.metadata?.avatar==='woman'?Vector3.FromArray(palms.Right):new Vector3(0,7,0),hand.computeWorldMatrix(true));
   this.heldFood.node.position.copyFrom(palm.subtract(this.heldFood.grip));
   if(this.heldFood.fingerOffset)this.heldFood.node.position.addInPlace(Vector3.TransformNormal(new Vector3(0,1,0),hand.getWorldMatrix()).normalize().scale(.03)).addInPlaceFromFloats(0,.015,0);
  });
  scene.onDisposeObservable.addOnce(()=>scene.onAfterAnimationsObservable.remove(afterPose));
  this.ready=Promise.all([this.equipment.ready,this.camel?.ready,this.loadProps()]).then(()=>{});
 }
 get busy(){return !!this.request||this.restBlend>.001&&!this.bridge?.state.eg.seated;}
 get cameraLocked(){return !!this.request&&this.request.seconds>0||(this.player.firstPerson?this.scenicCamera.active:this.restBlend>.001);}
 get navigationPosition(){return this.camel&&this.camel.mode!=='onFoot'?this.camel.position:this.player.position;}
 get routeWorld(){return this.camel?.mode==='riding'?this.camel.routeWorld:this.world;}
 findRoute(destination:number[]){const from=this.navigationPosition.asArray();return this.riding?camelFindRoute(this.routeWorld,from,destination):findRoute(this.world,from,destination);}
 get actorVelocity(){return this.motion;}
 get riding(){return !!this.camel&&this.camel.mode==='riding';}
 get metrics(){return {mode:this.camel?.mode??'onFoot',camel:this.camel?.snapshot(),contactErrors:this.player.ridingContactErrors};}
 get mountedState(){return this.camel?{pose:this.camel.snapshot(),mode:this.camel.mode}:undefined;}
 setBaseFov(fov:number){this.baseFov=fov;}
 private guideStall=0;
 private approachYaw?:number;
 private freeLook=false;
 move(direction:{x:number;z:number},dt:number,brisk=false,route?:number[][]):boolean{
  if(!this.riding)return false;
  const camel=this.camel!,dest=this.bridge?.destination;
  const guide=route&&dest?.id==='eg_dust_approach'?shelterDirection(route,camel.position.asArray(),direction,dest.position):undefined;
  if(route&&!guide)this.bridge?.stopRide?.();
  const {x,z}=camel.position;
  // Steer the view into the final approach, without locking the rider's free look.
  if(!guide){this.approachYaw=undefined;this.freeLook=false;}
  if(this.approachYaw!==undefined&&Math.abs(this.player.yaw-this.approachYaw)>.001)this.freeLook=true;
  if(guide&&dest&&!this.freeLook&&Math.hypot(x-dest.position[0],z-dest.position[2])<12){
   const goal=Math.atan2(100-x,z-107),delta=goal-this.player.yaw;
   this.player.yaw+=Math.max(-dt*1.6,Math.min(dt*1.6,Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*1.4))));
   this.approachYaw=this.player.yaw;
  }
  camel.move(guide??direction,dt,brisk||!!guide,!!guide);
  this.guideStall=guide&&Math.hypot(camel.position.x-x,camel.position.z-z)<dt*.05?this.guideStall+dt:0;
  if(this.guideStall>2.5)this.bridge?.stopRide?.();
  this.player.refreshRidingPose();
  return true;
 }
 private ridingTargets():RidingTargets|undefined{
  const r=this.camel?.ridingTargets();if(!r)return;
  if(this.camel?.mode==='riding')return r;
  if(this.rideBlend<=.001)return;
  // The model's nose-down X rotation is negative; the camera's nose-down pitch is positive.
  const t=smooth(this.rideBlend);return {...r,pitch:-(r.pitch??0),seat:Vector3.Lerp(this.alignHip,r.seat,t),leftHand:Vector3.Lerp(this.oldHands.left,r.leftHand,t),rightHand:Vector3.Lerp(this.oldHands.right,r.rightHand,t),leftFoot:Vector3.Lerp(this.oldFeet.left,r.leftFoot,smooth(Math.min(1,t*1.4))),rightFoot:Vector3.Lerp(this.oldFeet.right,r.rightFoot,smooth(t)),blend:t};
 }
 private safeDismountPoint():Vector3{
  if(!this.camel)return this.player.position.clone();
  const transform=Matrix.RotationY(this.camel.yaw);
  for(const local of [new Vector3(-1.05,0,.3),new Vector3(1.05,0,.3),new Vector3(0,0,1.8)]){const p=this.camel.position.add(Vector3.TransformNormal(local,transform));p.y=groundHeight(this.world,p.z,p.x);if(validPlayerPoint(this.world,p.x,p.z)&&!egyptSheltered(p.asArray()))return p;}
  return Vector3.FromArray(this.bridge?.state.eg.egypt?.mount.safeFoot??this.player.position.asArray());
 }
 private async loadProps(){
  if(this.place==='eg_siwa'){await this.loadProp('dates','dates-v1.glb',Vector3.FromArray([...egyptFurniture.dates]));await this.loadProp('dateBite','dates-v1.glb',Vector3.FromArray([...egyptFurniture.dates]).add(new Vector3(0,.015,0)));this.props.get('dateBite')!.scaling.setAll(.40);this.props.get('dateBite')!.setEnabled(false);}
  if(this.place==='eg_cairo'){
   await this.loadProp('ful','ful-v1.glb',Vector3.FromArray(CAIRO_FUL));
   const breadHome=Vector3.FromArray(CAIRO_BREAD);
   await this.loadProp('baladi','baladi-v1.glb',breadHome);
   await this.loadProp('breadBite','baladi-v1.glb',breadHome);this.props.get('breadBite')!.scaling.setAll(.35);this.props.get('breadBite')!.setEnabled(false);
   const empty=new TransformNode('EG cleared breakfast bowl',this.scene);this.roots.push(empty);const ceramic=new PBRMaterial('EG empty ceramic',this.scene);ceramic.albedoColor=Color3.FromHexString('#c8bea6');ceramic.roughness=.58;
   const bowl=MeshBuilder.CreateLathe('EG empty ful bowl',{shape:[new Vector3(0,0,0),new Vector3(.052,0,0),new Vector3(.060,.005,0),new Vector3(.105,.060,0),new Vector3(.116,.075,0),new Vector3(.116,.083,0),new Vector3(.108,.084,0),new Vector3(.099,.070,0),new Vector3(.055,.022,0),new Vector3(0,.019,0)],tessellation:32},this.scene);bowl.parent=empty;bowl.material=ceramic;bowl.isPickable=false;empty.position.copyFrom(Vector3.FromArray(CAIRO_FUL));this.props.set('emptyBowl',empty);empty.setEnabled(false);
  }
  const water=new TransformNode('EG drinking water',this.scene);this.roots.push(water);const glass=new PBRMaterial('EG drinking water glass',this.scene);glass.albedoColor=Color3.FromHexString('#d4e3e2');glass.alpha=.35;glass.roughness=.15;glass.metallic=0;
  const bottle=MeshBuilder.CreateCylinder('EG water bottle',{height:.23,diameter:.074,tessellation:20},this.scene);bottle.parent=water;bottle.position.y=.115;bottle.material=glass;bottle.isPickable=false;
  const lid=MeshBuilder.CreateCylinder('EG water bottle lid',{height:.025,diameter:.062,tessellation:20},this.scene);lid.parent=water;lid.position.y=.235;const metal=new PBRMaterial('EG water lid',this.scene);metal.albedoColor=Color3.FromHexString('#887a60');metal.metallic=.45;metal.roughness=.45;lid.material=metal;lid.isPickable=false;
  water.position.set(97,.88,106);water.setEnabled(this.place==='eg_giza');this.props.set('water',water);
 }
 private async loadProp(id:string,file:string,position:Vector3){
  const c=await LoadAssetContainerAsync('/assets/egypt/models/'+file,this.scene);if(this.dead){c.dispose();return;}c.addAllToScene();this.containers.push(c);
  const root=new TransformNode('EG food '+id,this.scene);for(const node of c.rootNodes)node.parent=root;root.position.copyFrom(position);this.props.set(id,root);this.foodHomes.set(id,position.clone());this.roots.push(root);
  const meshes=c.meshes.filter(m=>m.getTotalVertices()>0);for(const m of meshes){m.isPickable=false;m.receiveShadows=true;this.onMeshes([m]);}
 }
 update(bridge:TravelSceneBridge,dt:number,paused:boolean,_locale:Locale){
  if(this.dead)return;this.bridge=bridge;this.motion={x:0,z:0};const r=bridge.state.eg.egypt!;if(!r)return;
  if(!this.restored){this.restored=true;if(this.camel){const moved=this.camel.restore(r.mount.pose,r.mount.mode);this.rideBlend=r.mount.mode==='riding'?1:0;this.player.refreshRidingPose(true);if(moved&&r.mount.mode==='riding')bridge.onCamelPose?.(this.camel.snapshot(),'riding');}if(this.place==='eg_giza'&&bridge.state.eg.seated)this.restBlend=1;}
  if(this.camel&&this.camel.mode==='onFoot'&&!bridge.state.eg.completed.includes('eg_mount')&&this.request?.kind!=='mount'&&bridge.request?.kind!=='mount')this.camel.kneel();
  this.equipment.set(r.equipment.outfit,r.equipment.sunglasses);
  const incoming=bridge.request;if(incoming&&incoming.nonce!==this.request?.nonce&&incoming.nonce!==this.completedNonce){
   if(incoming.seconds>0)this.mealViewReturn=undefined;
   this.request=incoming;this.actionSeconds=0;this.cueIndex=-1;this.actionFrom=this.player.position.clone();this.cameraFrom=this.camera.position.clone();this.targetFrom=this.camera.getTarget().clone();
   if(incoming.observation==='eg_palm_weave')this.weaveView={eye:this.camera.position.clone(),forward:this.camera.getForwardRay().direction.clone(),returnSeconds:0};
   else if(incoming.seconds>0)this.weaveView=undefined;
   if(incoming.kind==='mount'&&this.camel){
    this.mountFoot=this.safeDismountPoint();const matrix=Matrix.RotationY(this.camel.yaw);
    this.alignHip=this.mountFoot.add(new Vector3(0,.95,0));
    for(const side of ['left','right']as const){const sign=side==='left'?-1:1;this.oldFeet[side]=this.mountFoot.add(Vector3.TransformNormal(new Vector3(sign*.10,.075,0),matrix));this.oldHands[side]=this.mountFoot.add(Vector3.TransformNormal(new Vector3(sign*.24,.94,-.08),matrix));}
    this.camel.mode='mounting';this.rideBlend=0;bridge.onCamelPose?.(this.camel.snapshot(),'mounting',this.actionFrom.asArray());
   }
   if(incoming.kind==='dismount'&&this.camel){
    this.dismountFoot=this.safeDismountPoint();const matrix=Matrix.RotationY(this.camel.yaw);
    this.alignHip=this.dismountFoot.add(new Vector3(0,.95,0));
    for(const side of ['left','right']as const){const sign=side==='left'?-1:1;this.oldFeet[side]=this.dismountFoot.add(Vector3.TransformNormal(new Vector3(sign*.10,.075,0),matrix));this.oldHands[side]=this.dismountFoot.add(Vector3.TransformNormal(new Vector3(sign*.24,.94,-.08),matrix));}
    this.camel.mode='dismounting';this.rideBlend=1;bridge.onCamelPose?.(this.camel.snapshot(),this.camel.mode,this.actionFrom.asArray());
   }
   const standing=incoming.id==='eg_dates'&&incoming.kind==='eat'?[egyptFurniture.dates[0]-.18,egyptFurniture.dates[2]+(this.player.root.metadata?.avatar==='man'?.40:.36)]:incoming.kind==='irrigate'?[-15,23.62]:undefined;
   this.approach=[];this.approachStalled=0;
   if(standing){
    const destination=[standing[0],groundHeight(this.world,standing[1],standing[0]),standing[1]];
    const route=findRoute(this.world,this.player.position.asArray(),destination);
    const distance=route.reduce((n,p,i)=>n+(i?Math.hypot(p[0]-route[i-1][0],p[2]-route[i-1][2]):0),0);
    if(!validPlayerPoint(this.world,standing[0],standing[1])||distance>2.3||route.length<2){this.completedNonce=incoming.nonce;this.request=undefined;bridge.onFailure?.();}
    else this.approach=route.slice(1);
   }
   if(incoming.seconds<=0&&!paused)this.finish();
  }
  if(!incoming&&this.request&&this.completedNonce!==this.request.nonce){
   const cancelled=this.request;this.request=undefined;this.contacts=undefined;this.heldFood=undefined;this.approach=[];if(cancelled.id==='eg_dates'||cancelled.kind==='irrigate'||cancelled.observation==='eg_palm_weave')this.player.position.copyFrom(this.actionFrom);if(cancelled.observation==='eg_palm_weave')this.restBlend=0;this.player.setTravelPose(undefined,false);
   if(this.camel&&cancelled.kind==='mount'){this.camel.mode='onFoot';this.rideBlend=0;this.camel.kneel();this.player.position.copyFrom(this.actionFrom);bridge.onCamelPose?.(this.camel.snapshot(),'onFoot',this.actionFrom.asArray());}
   if(this.camel&&cancelled.kind==='dismount'){this.camel.mode='riding';this.rideBlend=1;this.camel.pose('StandUp',1);this.camel.sample('Idle',0);this.player.refreshRidingPose();bridge.onCamelPose?.(this.camel.snapshot(),'riding');}
   for(const id of ['ful','baladi']){const home=this.foodHomes.get(id);if(home)this.props.get(id)?.position.copyFrom(home);}
   this.props.get('dateBite')?.setEnabled(false);this.props.get('breadBite')?.setEnabled(false);this.props.get('water')?.position.set(97,.88,106);bridge.onActionPresentationChange?.(null);this.cameraFrom=undefined;this.targetFrom=undefined;
  }
  if(this.request&&!paused){
   if(this.approach.length){
    const target=this.approach[0],dx=target[0]-this.player.position.x,dz=target[2]-this.player.position.z,d=Math.hypot(dx,dz),amount=Math.min(d,dt*1.1);
    const before=this.player.position.clone();if(d>.001){this.player.facePoint(Vector3.FromArray(target));const next=stepPlayer(this.world,this.player.position,{x:dx/d*amount,z:dz/d*amount},dt);this.player.position.set(next.x,groundHeight(this.world,next.z,next.x),next.z);}
    if(d<.025||Math.hypot(this.player.position.x-target[0],this.player.position.z-target[2])<.025)this.approach.shift();
    this.approachStalled=Vector3.Distance(before,this.player.position)<.001?this.approachStalled+dt:0;
    if(this.approachStalled>.5){this.completedNonce=this.request.nonce;this.request=undefined;this.approach=[];bridge.onFailure?.();}
   }else{this.actionSeconds+=Math.max(0,dt);this.animateAction();if(this.actionSeconds>=this.request.seconds||incoming?.finishView&&(canFinishView(this.request)||currentStep(bridge.state).presentationPolicy==='actionThenGuide'))this.finish();}
  }
  if(!bridge.request&&this.request&&this.completedNonce===this.request.nonce)this.request=undefined;
  if((this.place==='eg_giza'||this.place==='eg_cairo')&&!this.request){
   const resting=bridge.state.mode==='country'&&bridge.state.eg.seated||this.place==='eg_cairo'&&incoming?.kind==='eat'&&incoming.nonce===this.completedNonce,wasSeated=this.restBlend>.001;
   if(resting)this.restBlend=1;else if(!paused)this.restBlend=Math.max(0,this.restBlend-dt/.7);
   const seat=this.restSeat;
   if(this.restBlend>.001){this.player.position.set(seat.position[0],groundHeight(this.world,seat.position[2],seat.position[0]),seat.position[2]);this.applyRestPose();if(resting&&!this.player.firstPerson&&!bridge.photo)this.restCamera();}
   else if(wasSeated)this.player.setTravelPose(undefined,false);
  }
  if(!bridge.photo&&!this.request){this.camera.fov=this.baseFov;bridge.onActionPresentationChange?.(null);}
  const viewProgress=this.actionSeconds/Math.max(.1,this.request?.seconds??1);
  const panorama=scenicActionShot(this.place,this.request,this.actionFrom.asArray(),this.request?.observation==='eg_shade'&&viewProgress<.13?viewProgress:this.scenicCamera.progress(viewProgress,bridge.sensory),this.world.walkBounds);
  if(this.player.firstPerson&&!bridge.photo){
   const action=this.approach.length?undefined:this.request;
   const facing=-this.player.root.rotation.y;
   const seatedMeal=this.place==='eg_cairo'&&action?.kind==='eat',foodDistance=seatedMeal?.45:.7;
   const foodTarget=this.player.position.add(new Vector3(Math.sin(facing)*foodDistance,seatedMeal?.80:.96,-Math.cos(facing)*foodDistance));
   const wheelTarget=this.wheel?.getBoundingInfo().boundingBox.centerWorld.clone();
   if(wheelTarget){const away=wheelTarget.subtract(this.player.position);away.y=0;away.normalize().scaleInPlace(.6);wheelTarget.addInPlace(away);wheelTarget.y-=.05;}
   // Touch views hold on the object; following the moving hand made the view dip and bounce.
   const mountTarget=action?.kind==='mount'&&this.camel?this.actionSeconds<.8?this.camel.contact('SaddleSeat'):this.actionSeconds<2.2?this.camel.contact('SaddleSeat').add(new Vector3(-Math.sin(this.camel.yaw)*6,0,-Math.cos(this.camel.yaw)*6)):undefined:undefined;
   if(mountTarget&&this.actionSeconds>=.8)mountTarget.y=2.6;
   const yaw=this.player.yaw,pitch=this.player.pitch,forward=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)),eye=this.player.eyePosition();
   // Without a reaching hand the pick is read from the plate itself, so the view starts on the dates.
   const datePick=this.player.firstPersonHandsShown?new Vector3(egyptFurniture.dates[0],1.23,egyptFurniture.dates[2]-.35):new Vector3(egyptFurniture.dates[0],egyptFurniture.dates[1]+.04,egyptFurniture.dates[2]-.04),vendor=new Vector3(29.5,1.30,-47.55);
   const dateTarget=viewProgress<.30?datePick:viewProgress<.48?Vector3.Lerp(datePick,vendor,smooth((viewProgress-.30)/.18)):viewProgress<.85?vendor:eye.add(Vector3.Lerp(vendor.subtract(eye).normalize(),forward,smooth((viewProgress-.85)/.15)));
   const weaveEye=eye.add(new Vector3(0,(siwaWeaveSeat.height+.81-1.60)*this.restBlend,0)),weaveLook=new Vector3(25.70,.70,-37.15);
   const weaveTarget=viewProgress<.10?eye.add(Vector3.Lerp(forward,new Vector3(25.70,.80,-36.95).subtract(eye).normalize(),smooth(viewProgress/.10))):viewProgress<.86?weaveLook:weaveEye.add(Vector3.Lerp(weaveLook.subtract(weaveEye).normalize(),forward,smooth((viewProgress-.86)/.14)));
   let target=action?.kind==='mount'?mountTarget:
    action?.kind==='irrigate'?wheelTarget:
    action?.observation==='eg_sphinx'?Vector3.FromArray([...gizaTouch.sphinx.look]):
    action?.observation==='eg_stone'?Vector3.FromArray([...gizaTouch.stone.look]):
    action?.observation==='eg_palm_weave'?weaveTarget:
    seatedMeal?new Vector3(-7.9,.74+.30*(1-smooth(viewProgress/.14)),-6):
    action?.id==='eg_dates'?dateTarget:
    action?.kind==='eat'||action?.travelAction==='egyptWater'?foodTarget:
    action?.kind==='clothe'?(this.player.firstPersonHandsShown?this.player.position.add(new Vector3(Math.sin(facing)*.55,1.29,-Math.cos(facing)*.55)):undefined):
    action?.observation==='eg_shade'?new Vector3(-90,70,-308):this.contacts?.right;
   if(!action&&this.mealViewReturn){const returning=this.mealViewReturn;if(!paused)returning.seconds+=dt;const yaw=this.player.yaw,pitch=this.player.pitch,forward=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));target=this.player.eyePosition().add(new Vector3(0,(this.restSeat.height+.81-1.60)*this.restBlend,0)).add(Vector3.Lerp(returning.forward,forward,smooth(returning.seconds/.5)));if(returning.seconds>=.9)this.mealViewReturn=undefined;}
   // Without hands in view, the head movement is what shows the clothes and sunglasses going on.
   this.player.setViewGesture(action?.kind==='clothe'&&!this.player.firstPersonHandsShown?dressingView('outfit',this.actionSeconds/Math.max(.001,action.seconds)):undefined);
   this.player.frameFirstPerson(this.baseFov,panorama?undefined:target,undefined,paused?0:bridge.sensory==='off'?1:dt);
   if((action?.id==='eg_dates'||action?.observation==='eg_palm_weave'||this.mealViewReturn?.date)&&this.foodView){
    const previous=this.foodView.forward,next=this.camera.getForwardRay().direction,angle=Math.acos(Math.max(-1,Math.min(1,Vector3.Dot(previous,next)))),limit=(Math.PI/120-1e-6)*Math.min(1,paused?0:dt*60);
    if(angle>limit){const rotation=Quaternion.Identity();Quaternion.FromUnitVectorsToRef(previous,next,rotation);const capped=Vector3.Zero();previous.rotateByQuaternionToRef(Quaternion.Slerp(Quaternion.Identity(),rotation,limit/angle),capped);this.camera.setTarget(this.camera.position.add(capped));}
   }
   this.foodView={eye:this.camera.position.clone(),forward:this.camera.getForwardRay().direction.clone()};
  }
  if(bridge.photo||this.request?.observation==='eg_stone'||this.request?.observation==='eg_palm_weave')this.scenicCamera.clear();
  const scenicOwnsCamera=!bridge.photo&&this.scenicCamera.update(panorama,dt,paused,bridge.sensory,this.baseFov);
  if(this.weaveView&&!bridge.photo){
   const previous=this.weaveView,next=this.camera.getForwardRay().direction,delta=this.camera.position.subtract(previous.eye),distance=delta.length(),moveLimit=.2-1e-6;
   if(distance>moveLimit)this.camera.position.copyFrom(previous.eye.add(delta.scale(moveLimit/distance)));
   const angle=Math.acos(Math.max(-1,Math.min(1,Vector3.Dot(previous.forward,next)))),limit=Math.PI/120-1e-6;
   if(angle>limit){const rotation=Quaternion.Identity();Quaternion.FromUnitVectorsToRef(previous.forward,next,rotation);const capped=Vector3.Zero();previous.forward.rotateByQuaternionToRef(Quaternion.Slerp(Quaternion.Identity(),rotation,limit/angle),capped);this.camera.setTarget(this.camera.position.add(capped));}
   else this.camera.setTarget(this.camera.position.add(next));
   this.camera.fov=this.baseFov;previous.eye.copyFrom(this.camera.position);previous.forward.copyFrom(this.camera.getForwardRay().direction);
   if(this.player.firstPerson)this.foodView={eye:previous.eye.clone(),forward:previous.forward.clone()};
   if(this.request?.observation!=='eg_palm_weave'){
    if(!paused)previous.returnSeconds+=dt;
    if(previous.returnSeconds>=1&&distance<=.2&&angle<=limit)this.weaveView=undefined;
   }
  }
  this.player.setActorPresentation(!bridge.photo&&!scenicOwnsCamera);
  const showHands=!bridge.photo&&!scenicOwnsCamera&&(!this.player.firstPerson||this.player.firstPersonHandsShown);
  const leftHand=showHands&&(this.player.riding||!!this.contacts?.left),rightHand=showHands&&(this.player.riding||!!this.contacts?.right);
  this.equipment.setFirstPersonHands(leftHand||rightHand);
  this.player.setFirstPersonHands(leftHand,rightHand,this.equipment.firstPersonHidden);
  const weave=this.request?.observation==='eg_palm_weave';
  this.openHand?.set(this.contacts?.openHand??0,this.contacts?.right,this.player.firstPerson?showHands:!bridge.photo&&!scenicOwnsCamera,weave);
  this.leftOpenHand?.set(this.contacts?.openHand??0,this.contacts?.left,this.player.firstPerson?showHands:!bridge.photo&&!scenicOwnsCamera,weave);
  if(scenicOwnsCamera)this.player.restoreCameraOcclusion();
  if(this.camel&&this.camel.mode==='riding'&&!this.request){this.player.refreshRidingPose();this.pulseSeconds+=dt;if(this.pulseSeconds>=.2){this.pulseSeconds=0;bridge.onCamelPose?.(this.camel.snapshot(),'riding');}}
  const step=currentStep(bridge.state),near=step.place===this.place&&atStep(step,this.navigationPosition.asArray());bridge.onTarget?.(!paused&&near&&egyptCanAct(bridge.state)?step.id:null);
  if(this.place==='eg_siwa'){
   this.irrigation?.update(paused?0:dt,r.irrigation.opened,r.irrigation.seconds);
   if(this.request?.kind==='irrigate')this.wheelRestOpened=undefined;
   else if(this.wheel&&this.wheelRest&&this.wheelRestOpened!==r.irrigation.opened){
    this.wheelRestOpened=r.irrigation.opened;
    this.wheel.rotationQuaternion=this.wheelRest.multiply(Quaternion.RotationAxis(Vector3.Up(),r.irrigation.opened?Math.PI*.6:0));
   }
  }
  if(this.props.has('dates'))this.props.get('dates')!.scaling.setAll(r.food.datesEaten?.86:1);
  if(this.place==='eg_cairo'){for(const key of ['ful','baladi'])this.props.get(key)?.setEnabled((r.food.ordered||this.request?.id==='eg_meal_order')&&(key!=='ful'||!r.food.mealEaten));this.props.get('emptyBowl')?.setEnabled(r.food.mealEaten);if(this.request?.kind!=='eat')this.props.get('baladi')?.scaling.setAll(r.food.mealEaten?.48:1);}
 }
 private get restSeat(){return this.request?.observation==='eg_palm_weave'?siwaWeaveSeat:this.place==='eg_cairo'?{position:[-7,0,-6],look:[-8,0,-6],height:.49}:gizaRestSeat;}
 private applyRestPose(){
  this.player.facePoint(Vector3.FromArray([...this.restSeat.look]));
  this.player.setTravelPose(undefined,this.restBlend>.001,1,this.restBlend,this.restSeat.height);
 }
 private restCamera(){
  const p=this.player.position;
  if(this.place==='eg_giza'){this.camera.position.set(p.x,p.y+1.25,p.z-8);this.camera.setTarget(new Vector3(-90,70,-308));this.camera.fov=this.baseFov;return;}
  this.camera.position.set(p.x+2.9,p.y+1.6,p.z+(this.place==='eg_cairo'?3.4:-3.4));
  this.camera.setTarget(p.add(new Vector3(0,1.0,0)));this.camera.fov=this.baseFov*.9;
 }
 private animateAction(){
  const action=this.request;if(!action||!this.bridge)return;const duration=Math.max(.001,action.seconds),t=Math.min(1,this.actionSeconds/duration),phase=smooth(t);this.bridge.onProgress?.(t);this.bridge.onActionPresentationChange?.({id:action.id,kind:action.kind});
  if(action.kind==='sit'&&action.observation==='eg_shade'){
   const seat=new Vector3(gizaRestSeat.position[0],groundHeight(this.world,gizaRestSeat.position[2],gizaRestSeat.position[0]),gizaRestSeat.position[2]);
   this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,seat,smooth(Math.min(1,this.actionSeconds/.8))));
   this.restBlend=smooth((this.actionSeconds-.8)/.7);this.applyRestPose();
  }else if(action.kind==='mount'&&this.camel){
   const T=this.actionSeconds;
   if(T<.8){this.camel.kneel();this.rideBlend=0;this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,this.mountFoot,smooth(T/.8)));this.player.facePoint(this.camel.contact('SaddleSeat'));}
   else if(T<2.2){this.camel.kneel();this.rideBlend=smooth((T-.8)/1.4);}
   else if(T<2.6){this.player.yaw=-this.camel.yaw;this.player.pitch=0;this.rideBlend=1;this.camel.pose('KneelDown',1);}
   else if(T<5){this.rideBlend=1;const u=(T-2.6)/2.4;this.camel.pose('StandUp',u);for(const [index,threshold,side]of [[0,.42,'right'],[1,.88,'left']]as const)if(u>=threshold&&this.cueIndex<index){this.cueIndex=index;this.bridge.onEffect?.(-1,`foot:eg_giza:camel:${side}:${Math.round(performance.now())}:earth`);}}
   else {this.camel.pose('StandUp',1);this.camel.sample('Idle',0);}
   this.player.refreshRidingPose();
  }else if(action.kind==='dismount'&&this.camel){
   // Hooves as the camel folds (front, then hind), then the rider's feet on the sand when they step off at 78%.
   const kneel=smooth(Math.min(1,t/.38));for(const [index,ready,event] of [[0,kneel>=.45,'camel:left'],[1,kneel>=.9,'camel:right'],[2,t>=.78,'dismount']] as const)if(ready&&this.cueIndex<index){this.cueIndex=index;this.bridge.onEffect?.(index<2?-1:action.nonce,index<2?`foot:eg_giza:${event}:${Math.round(performance.now())}:earth`:event);}
   if(t<.38){this.rideBlend=1;this.camel.pose('KneelDown',kneel);}
   else if(t<.78){this.camel.pose('KneelDown',1);this.rideBlend=1-smooth((t-.38)/.4);}
   else {this.rideBlend=0;this.player.position.copyFrom(this.dismountFoot);this.camel.pose('StandUp',smooth((t-.78)/.22));}
   this.player.refreshRidingPose();
  }else if(action.kind==='clothe'){
   this.equipment.set(t>.18,t>.76);const head=this.player.rigNodes.get('Head');head?.computeWorldMatrix(true);const target=t<.45?this.player.position.add(new Vector3(.16,1.15,-.15)):head?.getAbsolutePosition().add(new Vector3(.10,.13,-.10));this.contacts=target?{right:target}:undefined;this.player.setTravelPose(undefined,false);
  }else if(action.kind==='irrigate'){
   this.player.facePoint(new Vector3(-15,this.player.position.y,22));this.player.setTravelPose(undefined,false);
   const reach=smooth(t/.18)*(1-smooth((t-.86)/.14)),turn=smooth((t-.18)/.68);
   if(this.wheel&&this.wheelRest)this.wheel.rotationQuaternion=this.wheelRest.multiply(Quaternion.RotationAxis(Vector3.Up(),turn*Math.PI*.6));
   const grip=this.wheel&&this.wheelGrip?Vector3.TransformCoordinates(this.wheelGrip,this.wheel.computeWorldMatrix(true)):new Vector3(-14.78,1,23.055);
   const rest=Vector3.TransformCoordinates(new Vector3(.20,1.04,-.20),this.player.root.computeWorldMatrix(true));
   this.contacts={right:Vector3.Lerp(rest,grip,reach),lean:.20*reach};
   if(t>=.22&&this.cueIndex<0){this.cueIndex=0;this.bridge.onEffect?.(action.nonce,'irrigate');}
  }else if(action.kind==='eat'){
   const seated=this.place==='eg_cairo',water=action.travelAction==='egyptWater';
   const key=water?'water':this.place==='eg_siwa'?'dateBite':'breadBite',item=this.props.get(key);
   if(seated){this.player.facePoint(new Vector3(-8,this.player.position.y,-6));this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,new Vector3(-7,groundHeight(this.world,-6,-7),-6),smooth(t/.10)));}
   else if(!water)this.player.facePoint(new Vector3(egyptFurniture.dates[0],this.player.position.y,egyptFurniture.dates[2]));
   this.player.setTravelPose(undefined,seated,1,seated?smooth(t/.14):0,.49);
   const matrix=Matrix.RotationY(this.player.root.rotation.y),carry=this.player.position.add(Vector3.TransformNormal(new Vector3(.23,seated?.78:1.10,-.25),matrix));
   const foodPhase=seated?t<.60?Math.max(0,(t-.20)/.36):Math.min(1,(t-.60)/.36):t;
   const showing=this.player.firstPerson&&!water&&(seated||action.id==='eg_dates'),motionPhase=showing?shownFoodPhase(foodPhase,seated?.18:.30,seated?.34:.48,seated?.34+.4/(duration*.36):.54):foodPhase;
   // LifeScene frames the walking view before this update; retain the last rendered action view.
   const shown=this.foodView??{eye:this.camera.position,forward:this.camera.getForwardRay().direction},shownCarry=showing?shown.eye.add(shown.forward.scale(.36)).add(Vector3.TransformNormal(new Vector3(.06,-.08,0),matrix)):carry;
   const gripLocal=key==='water'?new Vector3(.032,.11,0):new Vector3(0,key==='dateBite'?.010:.025,0);
   const grip=Vector3.TransformNormal(gripLocal,matrix),mouth=this.player.mouthPosition();
   const mouthOffset=key==='water'?new Vector3(0,.245,0):new Vector3(0,.01,-.025);
   const source=seated?Vector3.FromArray(CAIRO_FUL).add(new Vector3(0,.045,0)):this.foodHomes.get(key)??new Vector3(97,.88,106);
   const bite=foodMotion(motionPhase,source,shownCarry,mouth.subtract(Vector3.TransformNormal(mouthOffset,matrix)),key==='dateBite'||key==='breadBite');
   const restPalm=(seated&&foodPhase<.18?this.foodHomes.get('baladi')!:carry).add(grip),target=Vector3.Lerp(restPalm,bite.point.add(grip),bite.reach);
   if(item){item.position.copyFrom(bite.point);item.rotation.set(0,this.player.root.rotation.y,0);}
   this.heldFood=item&&(bite.held||seated&&foodPhase<.18)?{node:item,grip,fingerOffset:showing}:undefined;
   if(this.place==='eg_siwa')this.props.get('dateBite')?.setEnabled(bite.visible);
   if(seated){
    const tearing=t<.20||t>=.56&&t<.60,tear=smooth(t<.20?(t-.14)/.06:(t-.56)/.04),home=this.foodHomes.get('baladi')!;
    if(tearing){const point=Vector3.Lerp(carry,home,tear);this.contacts=t<.14?undefined:{right:point.add(grip)};this.heldFood=undefined;if(item)item.position.copyFrom(home);}
    this.props.get('breadBite')?.setEnabled(t>=.20&&t<.56&&bite.visible||t>=.60&&t<.96&&bite.visible);
    this.props.get('baladi')?.scaling.setAll(t<.20?1-.18*tear:t<.56?.82:t<.60?.82-.18*tear:.64);
   }
   if(!seated||t>=.20&&t<.56||t>=.60)this.contacts={right:target,lean:bite.lean};
   const cycle=seated&&t>=.60?1:0;if(motionPhase>=.54&&motionPhase<.64&&cycle!==this.cueIndex){this.cueIndex=cycle;this.bridge.onEffect?.(action.nonce,(water?'drink':'eat')+':'+cycle);}
  }else if(action.travelAction==='egyptWater'){
   const seated=this.place==='eg_cairo';const key='water',item=this.props.get(key);
   if(seated){this.player.facePoint(new Vector3(-8,this.player.position.y,-6));this.props.get('breadBite')?.setEnabled(false);}
   if(this.place==='eg_siwa')this.props.get('dateBite')?.setEnabled(true);
   if(seated)this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,new Vector3(-7,groundHeight(this.world,-6,-7),-6),smooth(Math.min(1,t*6))));
   const seatBlend=seated?smooth(Math.max(0,Math.min(1,(t-.10)/.14)))*(1-smooth(Math.max(0,(t-.9)/.1))):0;
   this.player.setTravelPose(undefined,seated,1,seatBlend,.46);
   const matrix=Matrix.RotationY(this.player.root.rotation.y),mouth=this.player.mouthPosition(),carry=this.player.position.add(Vector3.TransformNormal(new Vector3(.23,seated?.74:1.1,-.25),matrix));const lift=Math.sin(Math.PI*Math.min(1,(t%(.5))/.5));
   let target=Vector3.Lerp(carry,mouth.subtract(Vector3.TransformNormal(new Vector3(.02,.09,.05),matrix)),Math.max(0,lift));
   const home=this.foodHomes.get(key);if(home&&t<.2)target=Vector3.Lerp(home,carry,smooth(t/.2));
   if(item){item.position.copyFrom(target);item.rotation.y=this.player.root.rotation.y;}
   this.contacts={right:target};
   // One sip per lift, when the bottle is at the lips (lift peaks at 25% and 75%).
   const cycle=Math.floor(t*2);if(cycle!==this.cueIndex&&lift>.97){this.cueIndex=cycle;this.bridge.onEffect?.(action.nonce,(key==='water'?'drink':'eat')+':'+cycle);}
  }else if(action.observation==='eg_sphinx'){
   // Step up, rest an open palm on the lion's back for a slow stroke, then look out at the monument.
   this.player.setTravelPose(undefined,false);
   const {stand,touch,model}=gizaTouch.sphinx,step=smooth(Math.min(1,this.actionSeconds/1.1));
   const at=new Vector3(stand[0],groundHeight(this.world,stand[1],stand[0]),stand[1]);this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,at,step));this.player.facePoint(Vector3.FromArray([...model]));
   const reach=smooth(Math.max(0,Math.min(1,(this.actionSeconds-.5)/1.0)))*(1-smooth(Math.max(0,(this.actionSeconds-3.4)/.7)));
   const stroke=Math.sin(Math.max(0,this.actionSeconds-1.5)*1.6)*.07;
   this.contacts={right:Vector3.Lerp(this.player.position.add(new Vector3(.18,.95,-.12)),new Vector3(touch[0]+stroke,touch[1],touch[2]),reach),openHand:reach,lean:.12*reach};
  }else if(action.observation==='eg_palm_weave'){
   const front=new Vector3(25.70,groundHeight(this.world,-36.02,25.70),-36.02),seat=new Vector3(siwaWeaveSeat.position[0],groundHeight(this.world,siwaWeaveSeat.position[2],siwaWeaveSeat.position[0]),siwaWeaveSeat.position[2]);
   this.restBlend=smooth((t-.10)/.12)*(1-smooth((t-.86)/.14));
   this.player.position.copyFrom(t<.10?Vector3.Lerp(this.actionFrom,front,smooth(t/.10)):t<.22?Vector3.Lerp(front,seat,smooth((t-.10)/.12)):t<.86?seat:Vector3.Lerp(seat,front,smooth((t-.86)/.14)));
   this.applyRestPose();
   const reach=smooth((t-.22)/.08)*(1-smooth((t-.80)/.06));
   this.contacts=reach>0?{right:Vector3.Lerp(this.player.position.add(new Vector3(.2,siwaWeaveSeat.height+.15,-.23)),new Vector3(25.74+Math.sin((t-.30)*Math.PI*6)*.10,.885,-36.84),reach),left:Vector3.Lerp(this.player.position.add(new Vector3(-.2,siwaWeaveSeat.height+.15,-.23)),new Vector3(25.52,.885,-36.72),reach),openHand:reach,lean:.08*reach}:undefined;
  }else if(action.observation==='eg_stone'){
   this.player.setTravelPose(undefined,false);
   const sample=gizaTouch.stone;
   const approach=new Vector3(sample.stand[0],0,sample.stand[1]);approach.y=groundHeight(this.world,approach.z,approach.x);this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,approach,smooth(Math.min(1,t*4))));this.player.facePoint(Vector3.FromArray([...sample.stone]));
   const reach=smooth(Math.min(1,t*4))*(1-smooth(Math.max(0,(t-.8)/.2)));
   // The palm runs slowly across the eroded ridges instead of tapping one spot.
   const along=Math.sin(Math.max(0,t-.22)*Math.PI*2.2)*.12;
   this.contacts={right:Vector3.Lerp(this.player.position.add(new Vector3(.2,1,-.1)),new Vector3(sample.touch[0]+along,sample.touch[1],sample.touch[2]),reach),openHand:reach,lean:.12*reach};
  }else if(action.kind==='inspect'&&action.seconds>0){
   const step=currentStep(this.bridge.state);if(!scenicActionShot(this.place,action,this.actionFrom.asArray(),t))this.player.facePoint(new Vector3(step.at[0]-.6,this.player.position.y,step.at[1]-1.8));
   if(action.id==='eg_meal_order'){this.player.position.copyFrom(Vector3.Lerp(this.actionFrom,new Vector3(-9.3,0,12),smooth(Math.min(1,t*5))));this.player.facePoint(new Vector3(-10.8,0,12));this.contacts={right:new Vector3(-9.6,1.0,12)};const food=this.props.get('ful');if(food){food.setEnabled(t>.6);food.position.set(-10.3,1.0,12);}this.props.get('baladi')?.setEnabled(t>.85);}
  }
  if(!this.player.firstPerson&&this.cameraFrom&&this.targetFrom&&this.cameraLocked&&!this.bridge.photo&&!scenicActionShot(this.place,action,this.actionFrom.asArray(),t)){
   const explorationEye=this.camera.position.clone(),explorationForward=this.camera.getForwardRay().direction.clone();
   const actor=this.player.position,resting=action.kind==='sit'&&action.observation==='eg_shade',body=action.observation==='eg_sphinx'?Vector3.FromArray([...gizaTouch.sphinx.look]):action.observation==='eg_palm_weave'?new Vector3(25.8,1,-37):action.observation==='eg_stone'?Vector3.FromArray([...gizaTouch.stone.look]):resting?actor.add(new Vector3(0,1.0,0)):this.player.eyePosition(),shot=action.observation==='eg_sphinx'?Vector3.FromArray([...gizaTouch.sphinx.look]).add(new Vector3(1.8,1.0,1.8)):action.observation==='eg_palm_weave'?new Vector3(27.6,2.1,-34.8):action.observation==='eg_stone'?Vector3.FromArray([...gizaTouch.stone.look]).add(new Vector3(1.8,.95,1.8)):actor.add(new Vector3(this.place==='eg_cairo'&&action.kind==='eat'?1.9:2.9,1.6,resting||this.place==='eg_cairo'&&action.kind==='eat'?-2.6:3.4));this.camera.position.copyFrom(Vector3.Lerp(this.cameraFrom,shot,smooth(Math.min(1,resting?this.actionSeconds/1.2:t*3))));this.camera.setTarget(Vector3.Lerp(this.targetFrom,body,smooth(Math.min(1,resting?this.actionSeconds/1.2:t*3))));this.camera.fov=this.baseFov*.9;
   if(action.observation==='eg_palm_weave'){
    const forward=this.camera.getForwardRay().direction.clone(),back=smooth((t-.86)/.14);
    this.camera.position.copyFrom(Vector3.Lerp(this.camera.position,explorationEye,back));this.camera.setTarget(this.camera.position.add(Vector3.Lerp(forward,explorationForward,back)));this.camera.fov=this.baseFov;
   }
  }
 }
 private finish(){
  const action=this.request,bridge=this.bridge;if(!action||!bridge||this.completedNonce===action.nonce)return;
  if(action.kind==='mount'&&this.camel){this.camel.mode='riding';this.rideBlend=1;this.camel.sample('Idle',0);this.player.refreshRidingPose(true);bridge.onCamelPose?.(this.camel.snapshot(),'riding',this.actionFrom.asArray());}
  if(action.kind==='dismount'&&this.camel){this.camel.mode='onFoot';this.rideBlend=0;this.camel.sample('Idle',0);this.player.position.copyFrom(this.dismountFoot);this.player.setTravelPose(undefined,false);bridge.onCamelPose?.(this.camel.snapshot(),'onFoot',this.dismountFoot.asArray());}
  if(action.id==='eg_dates'&&this.player.firstPerson)this.mealViewReturn={seconds:0,forward:(this.foodView?.forward??this.camera.getForwardRay().direction).clone(),date:true};
  if(action.observation==='eg_palm_weave'){
   this.restBlend=0;this.player.position.set(25.70,groundHeight(this.world,-36.02,25.70),-36.02);this.player.setTravelPose(undefined,false);
   if(this.player.firstPerson)this.mealViewReturn={seconds:0,forward:(this.foodView?.forward??this.camera.getForwardRay().direction).clone(),date:true};
  }
  this.contacts=undefined;this.heldFood=undefined;this.approach=[];if(action.kind==='sit'&&action.observation==='eg_shade'||this.place==='eg_cairo'&&action.kind==='eat'){this.restBlend=1;this.applyRestPose();if(this.place==='eg_cairo'&&action.kind==='eat')this.mealViewReturn={seconds:0,forward:(this.foodView?.forward??this.camera.getForwardRay().direction).clone()};}else if(this.restBlend<=.001)this.player.setTravelPose(undefined,false);this.completedNonce=action.nonce;bridge.onComplete(action,this.navigationPosition.asArray());bridge.onActionPresentationChange?.(null);this.request=undefined;this.cameraFrom=undefined;this.targetFrom=undefined;
  for(const id of ['water','ful']){const item=this.props.get(id),home=this.foodHomes.get(id);if(item&&home)item.position.copyFrom(home);}
  this.props.get('water')?.position.set(97,.88,106);this.props.get('dateBite')?.setEnabled(false);this.props.get('breadBite')?.setEnabled(false);
 }
 dispose(){this.dead=true;this.openHand?.dispose();this.leftOpenHand?.dispose();this.player.setRidingProvider(undefined);this.player.setContactProvider(undefined);this.irrigation?.dispose();this.equipment.dispose();this.camel?.dispose();for(const c of this.containers)c.dispose();for(const r of this.roots)r.dispose();}
}

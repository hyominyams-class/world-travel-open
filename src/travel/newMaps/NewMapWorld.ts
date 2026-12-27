import {foodJourneyEnabled} from '../foodJourney/availability';
import {buildExhibit} from '../culture/exhibits';
import type {ActionShot} from '../actionCamera';
import palms from '../../life/animations/contactRig.generated.json';
import {newMapActionSound,newMapSoundPhase} from '../audioEvents';
import {dressingView} from '../dressingView';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {ThirdPersonPlayer} from '../../life/ThirdPersonPlayer';
import type {ContactTargets} from '../../life/contactIK';
import {groundHeight,findRoute,type NavWorld} from '../../life/navigation';
import {stepPlayer} from '../../life/playerMovement';
import type {Place} from '../../life/state';
import type {Locale} from '../../i18n';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {currentStep,activeProgress,atStep,canAct} from '../state';
import type {TravelSceneBridge,TravelRequest} from '../sceneContract';
import {ScenicCamera,scenicActionShot} from '../scenicCamera';
import {FirstPersonGaze} from '../firstPersonGaze';
import {graspedLift} from '../objectMotion';

/** Handle lift (radians) while the spoon tip is in the bowl: the 0.16 m handle clears the 0.121 m rim from the scoop point. */
const SPOON_RIM_PITCH=32*Math.PI/180;
const smooth=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
/** Spoon travel between its rest beside the dish and the scoop point: it arcs over the rim instead of running through the wall. */
const overRim=(from:Vector3,to:Vector3,u:number,weight=1)=>{const p=Vector3.Lerp(from,to,u);p.y+=Math.sin(Math.PI*u)*.10*weight;return p;};
/** Owns new-country props and contact targets. Nothing falls through to Seoul's food or book motions. */
export class NewMapWorld {
 readonly ready=Promise.resolve();
 readonly trafficStop=false;
 private roots:TransformNode[]=[];
 private materials:PBRMaterial[]=[];
 private request?:TravelRequest;
 private done=-1;private time=0;private paused=false;private finishPending=false;private contactConfirmed=false;private cueSent=false;private grabAt?:number;private route:number[][]=[];private stalled=0;
 private contacts?:ContactTargets;
 private origin=Vector3.Zero();private baseFov=.82;private scenic:ScenicCamera;
 private firstPersonGaze=new FirstPersonGaze();
 private bridge?:TravelSceneBridge;
 private tray:TransformNode;private bowl:TransformNode;private spoon:TransformNode;private cup:TransformNode;private card:TransformNode;
 private mealMeshes:AbstractMesh[]=[];
 private spoonFood?:AbstractMesh;
 private firstPersonArmSurfaces=new Map<Mesh,{indices:number[];vertices:number;applied:ReturnType<Mesh['getIndices']>}>();
 private framedMeal=false;
 private trayHome:Vector3;private table:Vector3;private seat:Vector3;private counter:Vector3;
 private leftHandFrom=Vector3.Zero();private rightHandFrom=Vector3.Zero();private frameDt=0;private lastShotShowsActor=false;private finishPosition?:Vector3;private removePoseObserver:()=>void=()=>{};
 constructor(private scene:Scene,private player:ThirdPersonPlayer,private world:NavWorld,private place:Place,private camera:UniversalCamera,_worldMeshes:AbstractMesh[],onMeshes:(meshes:AbstractMesh[])=>void,_quality:GraphicsQuality){
  this.scenic=new ScenicCamera(camera);
  const rw=place.startsWith('rw_');this.seat=new Vector3(rw?-8:-12,0,rw?-30:-18);this.seat.y=groundHeight(world,this.seat.z,this.seat.x);
  this.table=this.seat.add(new Vector3(0,.84,-.64));this.counter=new Vector3(rw?-17:-18,1.02,rw?-16.65:-10.65);this.trayHome=new Vector3(-17,1.02,-20.72);
  // Outdoor clothing/view stages need contacts, but no hidden meal geometry or food materials.
  if(place!=='rw_musanze'&&place!=='ru_tiksi_town'){
   this.tray=this.root('meal tray');this.bowl=this.root('meal bowl');this.spoon=this.root('meal spoon');this.cup=this.root('warm water cup');this.card=this.root('meal payment card');
   this.player.setContactProvider(()=>this.contacts);
   const observer=scene.onAfterAnimationsObservable.add(()=>this.afterPose());this.removePoseObserver=()=>{scene.onAfterAnimationsObservable.remove(observer);};
   return;
  }
  buildExhibit(scene,this.root('regional exhibit'),this.mat('exhibit','#ffffff',.82),rw);
  const ceramic=this.mat('ceramic','#dfd8c5',.32),metal=this.mat('cutlery','#adb5b7',.24,.8),wood=this.mat('tray wood','#745334',.7),potato=this.mat('potatoes','#e6cd82',.85),beans=this.mat('cooked beans','#793c2a',.68),broth=this.mat('cooked soup','#b59c51',.22),fish=this.mat('cooked white fish','#ded4b9',.6);
  this.tray=this.root('meal tray');this.box('tray base',this.tray,[0,0,0],[.62,.025,.43],wood);
  for(const side of [-1,1])this.box('tray grip',this.tray,[side*.29,.025,0],[.025,.035,.35],wood);
  this.bowl=this.root(rw?'potato bean plate':'fish soup bowl');
  const plate=MeshBuilder.CreateLathe('New map ceramic dish',{shape:(rw
   ?[[0,0],[.103,0],[.113,.006],[.165,.028],[.172,.038],[.167,.042],[.128,.025],[.094,.018],[0,.018]]
   :[[0,0],[.09,0],[.105,.007],[.145,.064],[.16,.113],[.157,.121],[.149,.119],[.137,.072],[.096,.015],[0,.015]]
  ).map(([radius,y])=>new Vector3(radius,y,0)),tessellation:32},scene);
  plate.parent=this.bowl;plate.material=ceramic;
  if(rw){
   for(let i=0;i<6;i++){const m=MeshBuilder.CreateSphere('RW cooked potato',{diameter:.074,segments:8},scene);m.parent=this.bowl;m.position.set(-.07+(i%2)*.045,.055,Math.floor(i/2)*.055-.06);m.scaling.set(1,.7,.9);m.material=potato;this.mealMeshes.push(m);}
   for(let i=0;i<30;i++){const m=MeshBuilder.CreateSphere('RW cooked bean',{diameter:.022,segments:6},scene);m.parent=this.bowl;m.position.set(.02+(i%5)*.021,.045+Math.floor(i/15)*.015,Math.floor(i/5)%3*.045-.045);m.scaling.set(1,.65,1.4);m.material=beans;this.mealMeshes.push(m);}
  }else{
   const liquid=MeshBuilder.CreateCylinder('RU fish soup broth',{diameter:.275,height:.008,tessellation:32},scene);liquid.parent=this.bowl;liquid.position.y=.087;liquid.material=broth;this.mealMeshes.push(liquid);
   for(let i=0;i<5;i++){const m=MeshBuilder.CreateSphere('RU cooked soup pieces',{diameter:.065,segments:8},scene);m.parent=this.bowl;m.position.set(Math.cos(i*2.4)*.08,.09,Math.sin(i*2.4)*.08);m.scaling.set(1,.45,.7);m.material=i%2?potato:fish;this.mealMeshes.push(m);}
  }
  this.spoon=this.root('meal spoon');this.box('spoon handle',this.spoon,[0,0,.07],[.015,.01,.16],metal);
  const scoop=MeshBuilder.CreateSphere('spoon bowl',{diameter:.045,segments:12},scene);scoop.parent=this.spoon;scoop.scaling.set(.7,.17,1);scoop.position.z=-.025;scoop.material=metal;
  this.spoonFood=MeshBuilder.CreateSphere(rw?'RW spoon potato bite':'RU spoon fish bite',{diameter:.042,segments:10},scene);
  this.spoonFood.parent=this.spoon;this.spoonFood.position.set(0,.014,-.025);this.spoonFood.material=rw?potato:fish;this.spoonFood.setEnabled(false);
  this.cup=this.root(rw?'Rwanda water glass':'warm water cup');
  if(rw){
   const glass=this.mat('RW water tumbler','#d7eff5',.16);glass.alpha=.32;
   const vessel=MeshBuilder.CreateCylinder('RW glass',{diameterTop:.078,diameterBottom:.066,height:.116,tessellation:20},scene);
   vessel.parent=this.cup;vessel.position.y=.058;vessel.material=glass;
   const water=this.mat('RW drinking water','#91d1ea',.18);water.alpha=.68;
   const fill=MeshBuilder.CreateCylinder('RW water',{diameterTop:.072,diameterBottom:.061,height:.084,tessellation:20},scene);
   fill.parent=this.cup;fill.position.y=.051;fill.material=water;
   const rim=MeshBuilder.CreateTorus('RW glass rim',{diameter:.076,thickness:.0025,tessellation:20},scene);
   rim.parent=this.cup;rim.position.y=.116;rim.material=ceramic;
  }else{
  // Scale the Russian mug and its local rim/grip offsets through one world matrix.
  if(place==='ru_tiksi_town')this.cup.scaling.setAll(.80);
  const cupbody=MeshBuilder.CreateLathe('RU warm water ceramic',{shape:[[0,0],[.055,0],[.061,.007],[.070,.157],[.068,.17],[.062,.17],[.060,.161],[.052,.018],[0,.018]].map(([radius,y])=>new Vector3(radius,y,0)),tessellation:32},scene);
  cupbody.parent=this.cup;cupbody.material=ceramic;
  const water=MeshBuilder.CreateDisc('RU clear warm water surface',{radius:.058,tessellation:32,sideOrientation:2},scene);water.parent=this.cup;water.rotation.x=Math.PI/2;water.position.y=.133;water.material=this.mat('water','#9caaa4',.14);
  const handle=MeshBuilder.CreateTorus('RU warm cup handle',{diameter:.09,thickness:.017,tessellation:24},scene);handle.parent=this.cup;handle.rotation.x=Math.PI/2;handle.position.set(.10,.09,0);handle.material=ceramic;
  }
  this.card=this.root('meal payment card');this.box('card',this.card,[0,0,0],[.086,.054,.002],this.mat('payment card','#304c59',.4));
  for(const root of this.roots)for(const m of root.getChildMeshes()){m.isPickable=false;m.receiveShadows=true;}
  const terminal=this.root('payment terminal');terminal.position.copyFrom(this.counter.add(new Vector3(.2,.005,.08)));terminal.rotation.x=.3;terminal.setEnabled(place==='rw_musanze');
  this.box('terminal body',terminal,[0,0,0],[.15,.035,.21],this.mat('terminal casing','#303a40',.6));
  this.box('terminal display',terminal,[0,.02,-.025],[.10,.004,.10],this.mat('terminal display','#9eb2a3',.35));
  onMeshes(this.roots.flatMap(root=>root.getChildMeshes()));this.player.setContactProvider(()=>this.contacts);
  const observer=scene.onAfterAnimationsObservable.add(()=>this.afterPose());this.removePoseObserver=()=>{scene.onAfterAnimationsObservable.remove(observer);};
 }
 private mat(name:string,color:string,roughness:number,metallic=0){const m=new PBRMaterial('New map '+name,this.scene);m.albedoColor=Color3.FromHexString(color);m.roughness=roughness;m.metallic=metallic;m.maxSimultaneousLights=4;this.materials.push(m);return m;}
 private root(name:string){const root=new TransformNode('New map '+name,this.scene);this.roots.push(root);return root;}
 private box(name:string,parent:TransformNode,at:number[],size:number[],material:PBRMaterial){const m=MeshBuilder.CreateBox('New map '+name,{width:size[0],height:size[1],depth:size[2]},this.scene);m.parent=parent;m.position.copyFromFloats(at[0],at[1],at[2]);m.material=material;return m;}
 setBaseFov(fov:number){this.baseFov=fov;}
 get busy(){return !!this.request;}
 get cameraLocked(){return this.busy||this.scenic.active;}
 private local(x:number,y:number,z:number){return Vector3.TransformCoordinates(new Vector3(x,y,z),this.player.root.computeWorldMatrix(true));}
 /** Within a seated arm's reach: the palm settled 4.5 cm short of the old (.36,.15) spot. */
 private cupHome(){return this.table.add(new Vector3(.33,this.place==='ru_tiksi_town'?-.01:0,.21));}
 private heldTray(){this.tray.position.copyFrom(this.local(0,1.04,-.24));this.tray.rotation.y=this.player.root.rotation.y;this.contacts={left:Vector3.TransformCoordinates(new Vector3(-.29,.025,0),this.tray.computeWorldMatrix(true)),right:Vector3.TransformCoordinates(new Vector3(.29,.025,0),this.tray.computeWorldMatrix(true)),lean:.05};}
 private synchronizeProps(){
  this.contacts=undefined;
  this.spoonFood?.setEnabled(false);
  const bridge=this.bridge!;const r=activeProgress(bridge.state),rw=r.rwanda,ru=r.russia,atMeal=this.place==='rw_musanze'||this.place==='ru_tiksi_town';
  const ordered=rw?rw.meal.ordered:ru!.meal.served,cleaned=rw?rw.meal.cleaned:ru!.meal.cleaned;
  this.tray.setEnabled(this.place==='rw_musanze'&&!!rw?.meal.ordered);
  this.bowl.setEnabled(atMeal&&ordered);this.spoon.setEnabled(atMeal&&ordered);this.cup.setEnabled(rw
   ?foodJourneyEnabled&&this.place==='rw_musanze'&&rw.meal.tray==='table'&&!rw.meal.waterDrunk&&!bridge.serving
   :this.place==='ru_tiksi_town'&&!!ru?.meal.served);this.card.setEnabled(false);
  this.bowl.position.copyFrom(this.table);this.spoon.position.copyFrom(this.table.add(new Vector3(.27,.02,.06)));this.spoon.rotation.set(0,0,0);this.cup.position.copyFrom(this.cupHome());this.cup.rotation.set(0,0,0);
  this.tray.position.copyFrom(rw?.meal.tray==='counter'?this.trayHome:this.table);this.tray.rotation.set(0,0,0);
  if(rw?.meal.tray==='hands')this.heldTray();
  if(rw&&this.cup.isEnabled())this.cup.position.copyFrom(this.table.add(new Vector3(-.21,.014,-.065)));
  if(rw){this.bowl.position.copyFrom(Vector3.TransformCoordinates(new Vector3(0,.035,0),this.tray.computeWorldMatrix(true)));this.spoon.position.copyFrom(Vector3.TransformCoordinates(new Vector3(.20,.055,0),this.tray.computeWorldMatrix(true)));this.spoon.rotation.y=this.tray.rotation.y;}
  if(ru?.warmCup.placement==='hand'){this.cup.position.copyFrom(this.local(.23,1.03,-.3));this.cup.rotation.y=this.player.root.rotation.y;this.contacts={right:Vector3.TransformCoordinates(new Vector3(.10,.09,0),this.cup.computeWorldMatrix(true))};}
  if(cleaned)this.moveDishes(!!rw,1);
  for(const [index,mesh] of this.mealMeshes.entries()){const tasted=rw?rw.meal.bites:ru!.meal.bites;mesh.setEnabled(!tasted||index%3!==0||!!ru&&index===0);if(ru&&index===0)mesh.position.y=tasted?.075:.087;}
 }
 private moveDishes(onTray:boolean,amount:number){
  const offset=new Vector3(onTray?.14:.07,0,onTray?0:.065).scaleInPlace(amount);
  if(onTray)this.tray.position.addInPlace(offset);
  this.bowl.position.addInPlace(offset);
  this.spoon.position.addInPlace(offset);
 }
 update(bridge:TravelSceneBridge,seconds:number,paused:boolean,_locale:Locale){
  this.bridge=bridge;this.paused=paused;if(!activeProgress(bridge.state).rwanda&&!activeProgress(bridge.state).russia){for(const root of this.roots)root.setEnabled(false);return;}
  if(paused&&this.request){bridge.onTarget?.(null);return;}
  // The regional coat mask is for the body. First-person coats use the intact
  // base arm with shader clipping/tint, just as the existing winter presentation.
  if(this.player.firstPerson&&!this.firstPersonArmSurfaces.size){
   this.player.prepareFirstPersonHands();
   for(const mesh of this.player.root.getChildMeshes())if(mesh instanceof Mesh&&/^First person (left|right) arm$/.test(mesh.name)){
    const indices=mesh.getIndices();if(indices)this.firstPersonArmSurfaces.set(mesh,{indices:Array.from(indices),vertices:mesh.getTotalVertices(),applied:indices});
   }
  }
  const r=activeProgress(bridge.state),step=currentStep(bridge.state),incoming=bridge.request,dt=paused?0:Math.min(.05,Math.max(0,seconds));
  const dressing=incoming?.kind==='clothe'&&this.request?.nonce===incoming.nonce&&this.time>incoming.seconds*(this.player.firstPerson?(incoming.id==='ru_gloves'?.20:.15):.4);
  const dressingPhase=(this.request?.nonce===incoming?.nonce?this.time:0)/Math.max(.001,incoming?.seconds??1);
  // Without hands in view, the head movement is what shows the jacket, coat or gloves going on.
  this.player.setViewGesture(incoming?.kind==='clothe'&&this.request?.nonce===incoming.nonce&&this.player.firstPerson&&!this.player.firstPersonHandsShown?dressingView(incoming.id==='ru_gloves'?'gloves':'coat',dressingPhase):undefined);
  this.player.setTravelSleeveReveal(this.player.firstPerson&&incoming?.kind==='clothe'&&incoming.id!=='ru_gloves'?Math.max(0,Math.min(1,(dressingPhase-.15)/.55)):1);
  const freeWinter=bridge.state.mode==='free'&&this.place.startsWith('ru_')&&this.place!=='ru_tiksi_tundra';
  this.player.setTravelEquipment(freeWinter||!!r.rwanda?.lightJacket||!!r.russia?.winterKit.coat||!!dressing&&(incoming?.id==='rw_layer'||incoming?.id==='ru_coat'),freeWinter||!!r.russia?.winterKit.gloves||!!dressing&&incoming?.id==='ru_gloves');
  if(this.player.firstPerson&&!incoming&&!r.seated&&(r.rwanda?.meal.tray==='hands'||r.russia?.warmCup.placement==='hand'))this.player.root.rotation.y=-this.player.yaw;
  this.frameDt=dt;this.synchronizeProps();
  if(incoming&&incoming.nonce!==this.request?.nonce&&incoming.nonce!==this.done){
   this.request=incoming;this.time=0;this.finishPending=false;this.contactConfirmed=false;this.cueSent=false;this.grabAt=undefined;this.origin.copyFrom(this.player.position);this.route=[];this.stalled=0;this.finishPosition=undefined;
   if(!['walk','travel','inspect'].includes(incoming.kind)){
    const target=[step.at[0],groundHeight(this.world,step.at[1],step.at[0]),step.at[1]+(incoming.kind==='sit'?.75:0)];
    const path=findRoute(this.world,this.player.position.asArray(),target);
    const distance=path.reduce((sum,p,i)=>sum+(i?Math.hypot(p[0]-path[i-1][0],p[2]-path[i-1][2]):0),0);
    if(path.length<2&&Vector3.Distance(this.player.position,Vector3.FromArray(target))>.15||distance>2.5){this.done=incoming.nonce;this.request=undefined;bridge.onFailure?.();}
    else if(!r.seated)this.route=path.slice(1);
   }
  }
  if(!incoming&&this.request){this.request=undefined;this.route=[];this.contacts=undefined;this.player.setTravelPose(undefined,r.seated,1,r.seated?1:0,.48,true);bridge.onActionPresentationChange?.(null);}
  if(!r.seated)this.framedMeal=false;
  if(r.seated&&!this.request){
   this.player.position.copyFrom(this.seat);
   this.player.facePoint(this.table);
   this.player.setTravelPose(undefined,true,1,1,.48,true);
   // Show the served plate once on sitting down. Subsequent looks remain user-controlled.
   if(foodJourneyEnabled&&!this.framedMeal&&this.player.firstPerson&&this.place==='rw_musanze'&&!bridge.photo){
    this.player.lookAt(this.table.asArray());
    this.player.pitch=.53;
    this.framedMeal=true;
   }
  }
  if(this.request&&!paused){
   if(this.route.length){
    const target=this.route[0],dx=target[0]-this.player.position.x,dz=target[2]-this.player.position.z,d=Math.hypot(dx,dz),amount=Math.min(d,dt);
    const before=this.player.position.clone();if(d>.001){const next=stepPlayer(this.world,this.player.position,{x:dx/d*amount,z:dz/d*amount},dt);this.player.position.set(next.x,groundHeight(this.world,next.z,next.x),next.z);this.player.facePoint(Vector3.FromArray(target));}
    if(d<.03)this.route.shift();this.stalled=Vector3.Distance(before,this.player.position)<.0001?this.stalled+dt:0;
    if(this.stalled>.8){this.done=this.request.nonce;this.request=undefined;this.route=[];bridge.onFailure?.();}
   }else{
    if(this.time===0){for(const [side,key] of [['left','Left'],['right','Right']] as const){const hand=this.player.rigNodes.get(key+'Hand');if(hand)(side==='left'?this.leftHandFrom:this.rightHandFrom).copyFrom(Vector3.TransformCoordinates(Vector3.FromArray(palms[key]),hand.computeWorldMatrix(true)));}}
    this.time+=dt;this.animate();
    if(this.request&&(this.time>=this.request.seconds||incoming?.finishView)){
     this.finishPending=true;this.request={...this.request,finishView:incoming?.finishView};
    }
   }
  }
  const fraction=this.time/Math.max(.001,this.request?.seconds??1);
  let shot:ActionShot|undefined=scenicActionShot(this.place,this.request,this.origin.asArray(),this.scenic.progress(fraction,bridge.sensory),this.world.walkBounds);
  const mealPlace=this.place==='rw_musanze'||this.place==='ru_tiksi_town';
  if(!this.player.firstPerson&&!shot&&mealPlace&&(r.seated||this.request?.kind==='sit'||this.request?.kind==='stand'))shot={id:this.place+'-meal',position:[this.seat.x+2.1,this.seat.y+1.6,this.seat.z-2],target:[this.seat.x,this.seat.y+1.05,this.seat.z-.3],fov:.82,showActor:true};
  if(!this.player.firstPerson&&!shot&&mealPlace&&this.request&&['card','pick','place'].includes(this.request.kind)){const p=this.player.position;shot={id:this.place+'-counter',position:[p.x+1.65,p.y+1.6,p.z+.7],target:[p.x,p.y+1.05,p.z-.45],fov:.84,showActor:true};}
  if(this.player.firstPerson){
   if(bridge.photo){this.scenic.clear();this.firstPersonGaze.clear();}
   else {
    const action=this.route.length?undefined:this.request;
    if(shot)this.firstPersonGaze.clear();
    else this.frameFirstPersonGaze(action,dt);
   }
  }else this.firstPersonGaze.clear();
  if(bridge.photo)shot=undefined;
  if(shot)this.lastShotShowsActor=!!shot.showActor;
  const scenic=this.scenic.update(shot,dt,paused,bridge.sensory,this.baseFov);
  this.player.setActorPresentation(!scenic||this.lastShotShowsActor);if(scenic)this.player.restoreCameraOcclusion();
  const showHands=!bridge.photo&&!scenic;
  this.player.setFirstPersonHands(showHands&&!!this.contacts?.left,showHands&&!!this.contacts?.right);
  for(const [mesh,surface] of this.firstPersonArmSurfaces)if(mesh.getIndices()!==surface.applied){mesh.setIndices(surface.indices,surface.vertices);surface.applied=mesh.getIndices();}
  if(this.player.firstPerson)this.firstPersonGaze.remember(this.camera.getForwardRay(1).direction);
  if(!this.request){bridge.onActionPresentationChange?.(null);if(!r.seated)this.player.setTravelPose(undefined,false);}
  bridge.onTarget?.(!paused&&!bridge.photo&&step.kind!=='walk'&&step.place===this.place&&atStep(step,this.player.position.asArray())&&canAct(bridge.state)?step.id:null);
 }
 private frameFirstPersonGaze(action:TravelRequest|undefined,dt:number){
  this.player.frameFirstPerson(this.baseFov);
  const eye=this.camera.position.clone(),radians=Math.PI/180;
  const explore=new Vector3(Math.sin(this.player.yaw)*Math.cos(this.player.pitch),-Math.sin(this.player.pitch),-Math.cos(this.player.yaw)*Math.cos(this.player.pitch));
  const driven=!!action&&['card','pick','place','sit','stand','eat','drink','clothe'].includes(action.kind);
  const t=this.time/Math.max(.001,action?.seconds??1),facing=new Vector3(-Math.sin(this.player.root.rotation.y),0,-Math.cos(this.player.root.rotation.y));
  let desired=explore.clone(),want:Vector3|undefined,pitch:number|undefined,min=-90,max=90;
  if(driven){
   if(action.kind==='card'){want=this.counter.add(new Vector3(.2,.005,.08));min=-32;max=-18;}
   if(action.id==='rw_meal_pick'){want=t<.5?this.trayHome:this.tray.position;min=-34;max=-22;}
   if(action.id==='rw_meal_table'){want=this.table;min=-34;max=-22;}
   if(action.kind==='sit'){want=this.table;min=-36;max=-10;}
   if(['ru_drink_pick','ru_drink_return'].includes(action.id)){want=this.cup.position;min=-36;max=-26;}
   if(['rw_meal_tidy','ru_meal_tidy'].includes(action.id)){want=this.bowl.position;min=-36;max=-26;}
   if(action.kind==='eat'){
    pitch=t<.38?-30:t<.55?-30+16*smooth((t-.38)/.17):t<.62?-14:t<.74?-8:-8-16*smooth((t-.74)/.26);
    if(t>=.20&&t<.62){want=this.firstPersonSpoonShow();pitch=Math.asin(want.subtract(eye).normalize().y)/radians-6;min=-22;max=-10;}
   }
   if(action.kind==='drink'){
    if(t<.20){pitch=-30;min=-36;max=-26;}
    else {pitch=t<.40?-30+18*smooth((t-.20)/.20):t<.50?-12:t<.62?-12+4*smooth((t-.50)/.12):t<.80?-8:-8-7*smooth((t-.80)/.20);min=-18;max=-6;}
   }
   // With no hands to watch, dressing leaves the view where the traveller was looking.
   if(action.kind==='clothe'&&this.player.firstPersonHandsShown){
    const coat=action.id!=='ru_gloves';min=coat?-30:-26;max=-14;
    if(coat?t<.90:t<.75)pitch=coat?(t<.70?-26:-26+8*smooth((t-.70)/.20)):-20;
   }
   if(want||pitch!==undefined){
    desired=pitch===undefined?want!.subtract(eye).normalize():facing;
    const angle=Math.max(min,Math.min(max,pitch??Math.asin(Math.max(-1,Math.min(1,desired.y)))/radians))*radians;
    desired=new Vector3(desired.x,0,desired.z).normalize().scale(Math.cos(angle)).add(new Vector3(0,Math.sin(angle),0));
   }
  }
  // Seed once from the actual exploration view, including the authored entry pitch.
  if(!this.firstPersonGaze.lastForward)this.firstPersonGaze.remember(this.camera.getForwardRay(1).direction);
  const dir=this.firstPersonGaze.update({nonce:action?.nonce,driven,desired,eye,dt});
  if(dir)this.player.frameFirstPerson(this.baseFov,eye.add(dir),undefined,dt,true);
 }
 private firstPersonPoints(){
  const eye=this.camera.position,forward=this.firstPersonGaze.lastForward??this.camera.getForwardRay(1).direction;
  const right=Vector3.TransformNormal(Vector3.Right(),Matrix.RotationY(this.player.root.rotation.y));
  return {eye,forward,right};
 }
 private firstPersonSpoonShow(){
  const {eye,forward,right}=this.firstPersonPoints();
  return eye.add(forward.scale(.32)).add(right.scale(.04)).add(new Vector3(0,-.07,0));
 }
 private animate(){
  const action=this.request!,bridge=this.bridge!,r=activeProgress(bridge.state),t=Math.min(1,this.time/Math.max(.001,action.seconds)),weight=smooth(t/.22)*(1-smooth((t-.8)/.2));
  bridge.onProgress(t);bridge.onActionPresentationChange?.({id:action.id,kind:action.kind});
  if(['sit','stand','eat','drink','pick','place'].includes(action.kind)&&(this.place==='rw_musanze'||this.place==='ru_tiksi_town'))this.player.facePoint(action.id==='rw_meal_pick'?this.trayHome:this.table,this.frameDt);
  if(action.kind==='sit'){this.player.position.copyFrom(Vector3.Lerp(this.seat.add(new Vector3(0,0,.75)),this.seat,smooth(t)));this.player.setTravelPose(undefined,true,1,smooth(t),.48,true);}
  else if(action.kind==='stand'){this.player.setTravelPose(undefined,true,1,1-smooth(t),.48,true);this.finishPosition=this.seat.add(new Vector3(0,0,.75));}
  else this.player.setTravelPose(undefined,r.seated,1,r.seated?1:0,.48,true);
  if(action.id==='rw_meal_pick'||action.id==='rw_meal_table'){
   const held=this.local(0,1.04,-.24),picking=action.kind==='pick',from=picking?this.trayHome:held,to=picking?held:this.table,movement=picking?graspedLift(t,this.grabAt):smooth(t/.85);
   this.tray.position.copyFrom(Vector3.Lerp(from,to,movement));this.tray.setEnabled(true);this.bowl.position.copyFrom(this.tray.position.add(new Vector3(0,.035,0)));this.spoon.position.copyFrom(this.tray.position.add(new Vector3(.20,.055,0)));
   const reach=picking?smooth(t/.24):1;
   this.contacts={left:Vector3.Lerp(this.leftHandFrom,this.tray.position.add(new Vector3(-.29,.025,0)),reach),right:Vector3.Lerp(this.rightHandFrom,this.tray.position.add(new Vector3(.29,.025,0)),reach),lean:picking?(.32*(1-movement)+.05*movement)*reach:(.05+.27*movement)*(1-smooth((t-.82)/.18))};
  }
  if(action.kind==='card'){
   this.player.facePoint(this.counter);this.card.setEnabled(true);this.card.rotation.x=Math.PI/2+.3;this.card.position.copyFrom(Vector3.Lerp(this.local(.24,.95,-.25),this.counter.add(new Vector3(.2,.035,.08)),weight));this.contacts={right:this.card.position.clone(),lean:.12*weight};
  }
  if(action.kind==='eat'){
   const home=this.spoon.position.clone(),mouth=this.player.mouthPosition(),reach=smooth(t/.20)*(1-smooth((t-.88)/.12));
   const scoop=this.bowl.position.add(new Vector3(.07,.092,.02));
   const lift=smooth((t-.33)/.27)*(1-smooth((t-.70)/.20));
   let tip=Vector3.Lerp(scoop,mouth.add(new Vector3(0,-.016,0)),lift);
   this.spoon.rotation.y=this.player.root.rotation.y+(this.player.firstPerson?25*Math.PI/180:0);
   // While the tip is in the bowl the handle rises over the rim instead of running through the bowl wall.
   const inBowl=this.player.firstPerson?(t<.20?0:t<.38?smooth((t-.20)/.18):1-smooth((t-.38)/.17)):smooth((t-.20)/.12)*(1-smooth((t-.83)/.14))*(1-lift);
   this.spoon.rotation.x=-SPOON_RIM_PITCH*inBowl;
   const tipOffset=Vector3.TransformNormal(new Vector3(0,0,-.025),this.spoon.computeWorldMatrix(true));
   if(this.player.firstPerson){
    const {eye,forward}=this.firstPersonPoints(),show=this.firstPersonSpoonShow(),mouth=eye.add(forward.scale(.11)).add(new Vector3(0,-.08,0));
    const homeTip=home.add(tipOffset);
    tip=t<.20?homeTip:t<.38?overRim(homeTip,scoop,smooth((t-.20)/.18)):t<.55?Vector3.Lerp(scoop,show,smooth((t-.38)/.17)):t<.62?show:t<.74?Vector3.Lerp(show,mouth,smooth((t-.62)/.12)):Vector3.Lerp(mouth,homeTip,smooth((t-.74)/.26));
    this.spoon.position.copyFrom(tip.subtract(tipOffset));
    this.spoonFood?.setEnabled(t>=.38&&t<=.70); // food appears when the tip reaches the bowl, with the scoop sound
   }else this.spoon.position.copyFrom(overRim(home,tip.subtract(tipOffset),smooth((t-.20)/.12)*(1-smooth((t-.83)/.14)),1-lift));
   const grip=Vector3.TransformCoordinates(new Vector3(0,0,.09),this.spoon.computeWorldMatrix(true));
   this.contacts={right:Vector3.Lerp(this.rightHandFrom,grip,reach),lean:.12*reach+.05*lift};
  }
  if(action.id==='ru_drink_pick'||action.id==='ru_drink_return'||action.id==='ru_drink_sip'){
   this.player.facePoint(this.table);const home=this.cupHome(),held=this.local(.23,1.03,-.3);
   if(action.kind==='drink'){
    if(this.player.firstPerson){
     const {eye,forward,right}=this.firstPersonPoints(),show=eye.add(forward.scale(.55)).add(right.scale(.08)).add(new Vector3(0,-.12,0)),mouth=eye.add(forward.scale(.14)).add(new Vector3(0,-.13,0));
     const tilt=t<.20?0:t<.40?.20*smooth((t-.20)/.20):t<.50?.20:t<.62?.20+.35*smooth((t-.50)/.12):t<.80?.55:.55*(1-smooth((t-.80)/.20));
     this.cup.rotation.set(tilt,this.player.root.rotation.y,0);
     const rim=Vector3.TransformNormal(new Vector3(0,.17,.059),this.cup.computeWorldMatrix(true));
     const showRoot=show,mouthRoot=mouth.subtract(rim);
     this.cup.position.copyFrom(t<.20?held:t<.40?Vector3.Lerp(held,showRoot,smooth((t-.20)/.20)):t<.50?showRoot:t<.62?Vector3.Lerp(showRoot,mouthRoot,smooth((t-.50)/.12)):t<.80?mouthRoot:Vector3.Lerp(mouthRoot,held,smooth((t-.80)/.20)));
     if(t>=.20&&t<.40){
      const centerOffset=Vector3.TransformNormal(new Vector3(0,.085,0),this.cup.computeWorldMatrix(true)),fromEye=this.cup.position.add(centerOffset).subtract(eye),distance=fromEye.length();
      if(distance<.30)this.cup.position.copyFrom(eye.add((distance>1e-6?fromEye:forward).normalize().scale(.30)).subtract(centerOffset));
     }
    }else{
     this.cup.rotation.set(.28*weight,this.player.root.rotation.y,0);
     const rim=Vector3.TransformNormal(new Vector3(0,.17,.059),this.cup.computeWorldMatrix(true));
     this.cup.position.copyFrom(Vector3.Lerp(held,this.player.mouthPosition().subtract(rim),weight));
    }
   }
   else this.cup.position.copyFrom(Vector3.Lerp(action.kind==='pick'?home:held,action.kind==='pick'?held:home,action.kind==='pick'?graspedLift(t,this.grabAt):smooth(t/.85)));
   const grip=Vector3.TransformCoordinates(new Vector3(.1,.09,0),this.cup.computeWorldMatrix(true));
   this.contacts={right:action.kind==='pick'?Vector3.Lerp(this.rightHandFrom,grip,smooth(t/.24)):grip,lean:action.kind==='pick'?.28*(1-graspedLift(t,this.grabAt))*smooth(t/.24):action.kind==='place'?.24*smooth(t/.85)*(1-smooth((t-.82)/.18)):.06};
  }
  if(action.id==='rw_meal_tidy'||action.id==='ru_meal_tidy'){
   const onTray=action.id==='rw_meal_tidy',reach=smooth(t/.28)*(1-smooth((t-.77)/.23));
   this.moveDishes(onTray,smooth((t-.40)/.32));
   const grip=onTray?this.tray.position.add(new Vector3(.22,.03,.20)):this.bowl.position.add(new Vector3(.09,.11,.125));
   this.contacts={right:Vector3.Lerp(this.rightHandFrom,grip,reach),lean:(onTray?.16:.26)*reach};
  }
  if(action.kind==='clothe'){
   if(!this.player.firstPerson)this.contacts={right:this.local(.12,1.12,-.16),left:this.local(-.12,1.1,-.16)};
   else if(action.id!=='ru_gloves'){
    const lift=smooth(t/.15),sleeve=smooth((t-.15)/.55),close=smooth((t-.70)/.20),lower=smooth((t-.90)/.10);
    const spread=.16*(1-close)+.045*close,height=1.02+.38*lift+.12*close-.04*lower,reach=.24+.31*lift+.02*Math.sin(sleeve*Math.PI);
    this.contacts={right:this.local(spread,height,-reach),left:this.local(-spread,height,-reach)};
   }else{
    const lift=smooth(t/.20),leftTug=smooth((t-.20)/.275)*(1-smooth((t-.43)/.045)),rightTug=smooth((t-.475)/.275)*(1-smooth((t-.705)/.045)),flex=t>=.75?Math.sin((t-.75)/.25*Math.PI*2)*.02:0;
    this.contacts={right:this.local(.12-.20*leftTug,1.02+.40*lift+flex,-.50+.04*leftTug),left:this.local(-.12+.20*rightTug,1.02+.40*lift-flex,-.50+.04*rightTug)};
   }
  }
 }
 get metrics(){
  const errors:Record<string,number>={};
  for(const [side,key] of [['right','Right'],['left','Left']] as const){const target=this.contacts?.[side],hand=this.player.rigNodes.get(key+'Hand');if(target&&hand)errors[side]=Vector3.Distance(target,Vector3.TransformCoordinates(Vector3.FromArray(palms[key]),hand.computeWorldMatrix(true)));}
  return {action:this.request?.id,phase:this.time/Math.max(.001,this.request?.seconds??1),contactErrors:errors,contactConfirmed:this.contactConfirmed,props:{tray:this.tray.position.asArray(),cup:this.cup.position.asArray(),spoon:this.spoon.position.asArray()},mouth:this.player.mouthPosition().asArray()};
 }
 /** Called after the avatar's IK frame, so consumption and contact sounds depend on actual hands. */
 afterPose(){
  if(!this.request||!this.bridge||this.paused)return;
  const request=this.request,phase=this.time/Math.max(.001,request.seconds),errors=Object.values(this.metrics.contactErrors);
  const needsContact=['rw_meal_pay','rw_meal_pick','rw_meal_table','rw_meal_eat','rw_meal_tidy','ru_meal_eat','ru_drink_pick','ru_drink_sip','ru_drink_return','ru_meal_tidy'].includes(request.id);
  if(phase>=.35&&phase<=.85&&errors.length&&errors.every(error=>error<=.02))this.contactConfirmed=true;
  // Sound on the contact frame itself: hands touching now count, not only the later confirmation window.
  const touching=errors.length>0&&errors.every(error=>error<=.02);
  // The reach target sits on the object from 24%; the first frame the palm is there is the grab.
  if(request.kind==='pick'&&this.grabAt===undefined&&phase>=.24&&touching)this.grabAt=phase;
  // A pick sounds when the eased lift has visibly started (1.5% ≈ 6 mm of the tray path), not at the grab frame 85 ms earlier.
  const lifted=request.kind!=='pick'||graspedLift(phase,this.grabAt)>=.015;
  if(!this.cueSent&&lifted&&phase>=newMapSoundPhase(request,this.player.firstPerson)&&(!needsContact||this.contactConfirmed||touching||request.kind==='pick'&&this.grabAt!==undefined)){
   this.cueSent=true;this.bridge.onEffect?.(request.nonce,newMapActionSound(request));
  }
  if(!this.finishPending)return;
  this.done=request.nonce;this.finishPending=false;
  if(needsContact&&!this.contactConfirmed){this.request=undefined;this.contacts=undefined;this.bridge.onFailure?.();return;}
  if(this.finishPosition)this.player.position.copyFrom(this.finishPosition);
  this.bridge.onComplete(request,this.player.position.asArray());this.request=undefined;this.contacts=undefined;
 }
 dispose(){this.removePoseObserver();this.player.setContactProvider(undefined);this.player.setTravelPose(undefined,false);this.scenic.clear();this.firstPersonArmSurfaces.clear();for(const root of this.roots)root.dispose(false);for(const material of this.materials)material.dispose();this.roots=[];this.materials=[];}
}

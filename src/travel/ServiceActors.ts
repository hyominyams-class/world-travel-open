import { motionId } from './singapore/motion';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import type { IGLTF } from '@babylonjs/loaders/glTF/2.0/glTFLoaderInterfaces';
import type { Place } from '../life/state';
import type { GraphicsQuality } from '../life/graphicsQuality';
import type { TravelRequest } from './sceneContract';
import { serviceReaction, type ServiceEvent, type ServiceMessage, type ServiceRole } from './serviceEvents';
import { greetRange, lookAngles, lookWeight, SERVICE_STANDS, ServiceIdleSchedule, type ServiceClipKey, type ServicePlace, type Viewer } from './serviceBehaviour';
interface ServiceSkinVariant {source:string;webp:string;sha256:string;}
export interface ServiceActorAsset {variants:Record<'standard'|'high',string>&{low?:string};heightM:number;forwardYaw:number;clips:{idle:string;greet:string;serve:string;scan:string;look?:string;nod?:string;work?:string};/** Clips whose hands go up onto the counter: the share of the clip spent raising them (the same share lowers them). */reach?:Partial<Record<ServiceClipKey,number>>;highSkin?:ServiceSkinVariant;}
/** The Kampong Glam stall reacts like the cafe counter but has its own stall-holder model. */
export type ServiceActorManifest=Record<ServiceRole,ServiceActorAsset|null>&{hawker?:ServiceActorAsset|null};

function bindServiceSkin(gltf:IGLTF,skin:ServiceSkinVariant):boolean{
 const source=typeof skin.source==='string'&&skin.source.match(/^\/assets\/travel\/characters\/(shared-[a-f0-9]{12}\.png)$/)?.[1];
 if(!source||!/^[a-f0-9]{64}$/.test(skin.sha256))return false;
 const file=`skin-${skin.sha256}.webp`;
 if(skin.webp!==`/assets/travel/characters/${file}`)return false;
 const material=gltf.materials?.find(item=>item.name==='Skin');
 const index=material?.pbrMetallicRoughness?.baseColorTexture?.index;
 const texture=index===undefined?undefined:gltf.textures?.[index];
 const image=texture?.source===undefined?undefined:gltf.images?.[texture.source];
 if(texture?.extensions?.KHR_texture_basisu||texture?.extensions?.EXT_texture_webp||image?.uri!==source)return false;
 image.uri=file;
 delete image.mimeType;
 return true;
}
const EYE_HEIGHT=1.55;
/** Seconds to cross-fade between clips. */
const BLEND_SECONDS=.3;
/** A bow at the start of an order shows this long before the next reaction may replace it. */
const GREET_HOLD_SECONDS=1.1;
/** Scene-owned cast. Reactions never complete quests. */
export class ServiceActors {
 private container?:AssetContainer;private root?:TransformNode;private definition?:ServiceActorAsset;private assetUrl?:string;
 private previous?:TravelRequest;private disposed=false;private generation=0;private animationEpoch=0;
 private abort=new AbortController();private quality?:GraphicsQuality;
 private current:ServiceClipKey='idle';private schedule:ServiceIdleSchedule;
 // The clip asked for next, and whether raised hands are on their way down before it plays.
 private pending?:{key:ServiceClipKey;loop:boolean};private lowering=false;
 /** What was asked for after a bow that has not shown yet: it plays once the bow has, instead of replacing it. */
 private afterBow?:{key:ServiceClipKey;loop:boolean};
 /** The clip last started and its start frame: Babylon reports frame 0 until the clip has run one tick. */
 private started?:{clip:AnimationGroup;frame:number};
 // Head turn toward the customer, laid over whatever clip plays.
 private neck?:TransformNode;private head?:TransformNode;private lookBase?:[Quaternion,Quaternion];private observers:Observer<Scene>[]=[];
 private look={yaw:0,pitch:0,amount:0};
 private constructor(private scene:Scene,private role:ServiceRole|null,private place:Place){this.schedule=new ServiceIdleSchedule(place,greetRange(place));}
 static async create(scene:Scene,place:Place,quality:GraphicsQuality='standard'){
  const actors=new ServiceActors(scene,place==='cafe'||place==='sg_kampong'?'barista':place==='convenience'?'clerk':place==='gangnam'?'vendor':null,place);
  scene.onDisposeObservable.addOnce(()=>actors.dispose());if(!actors.role)return actors;
  try{const response=await fetch('/assets/travel/characters.json',{signal:actors.abort.signal});
   if(!response.ok||actors.disposed)return actors;
   const manifest:ServiceActorManifest=await response.json(),asset=(place==='sg_kampong'?manifest.hawker:undefined)??manifest[actors.role];
   if(!asset||!Number.isFinite(asset.heightM)||asset.heightM<1||asset.heightM>2.3)return actors;
   actors.definition=asset;await actors.load(quality);
  }catch(error){if(!actors.disposed)console.warn('Service actor could not load',actors.role,error);}
  return actors;
 }
 private async load(quality:GraphicsQuality){
  const asset=this.definition,url=asset?.variants[quality]??asset?.variants.standard;if(!asset||!url?.startsWith('/assets/')||this.disposed)return;
  this.quality=quality;
  // Low and standard share the existing lightweight asset. Preserve its action
  // and avoid downloading it again when only the rendering budget changes.
  if(this.container&&this.assetUrl===url)return;
  const generation=++this.generation;
  const serviceLight=this.scene.getLightByName('Travel truck warm service light');
  if(serviceLight&&this.container){const old=new Set(this.container.meshes);serviceLight.includedOnlyMeshes=serviceLight.includedOnlyMeshes.filter(m=>!old.has(m));}
  this.animationEpoch++;this.detachLook();this.container?.dispose();this.root?.dispose();this.container=undefined;
  try{
   const skin=url===asset.variants.high&&url.startsWith('/assets/travel/characters/')?asset.highSkin:undefined;
   let aliasBound=false;
   let container:AssetContainer;
   try{
    container=await LoadAssetContainerAsync(url,this.scene,skin?{pluginOptions:{gltf:{
     onParsed:({json})=>{aliasBound=bindServiceSkin(json as IGLTF,skin);},
    }}}:undefined);
   }catch(error){
    if(!aliasBound)throw error;
    if(this.disposed||this.scene.isDisposed||generation!==this.generation)return;
    container=await LoadAssetContainerAsync(url,this.scene);
   }
   if(this.disposed||this.scene.isDisposed||generation!==this.generation){container.dispose();return;}
   container.addAllToScene();this.container=container;this.assetUrl=url;
   const root=new TransformNode('Travel service '+this.role,this.scene);this.root=root;
   for(const n of container.rootNodes)n.parent=root;
   root.computeWorldMatrix(true);const b=root.getHierarchyBoundingVectors(true),scale=asset.heightM/Math.max(.01,b.max.y-b.min.y);root.scaling.setAll(scale);
   const at=SERVICE_STANDS[this.place as ServicePlace];
   // The stall-holder stands between the back wall and the counter, facing the customers (+X).
   root.position.set(at[0],at[1]-b.min.y*scale,at[2]);root.rotation.y=this.place==='sg_kampong'?Math.PI/2:asset.forwardYaw;
   for(const m of container.meshes){m.isPickable=false;m.receiveShadows=true;}
   const serviceLight=this.scene.getLightByName('Travel truck warm service light');
   if(serviceLight)serviceLight.includedOnlyMeshes.push(...container.meshes);
   if(new URLSearchParams(location.search).has('metrics')){const canvas=this.scene.getEngine().getRenderingCanvas();if(canvas)canvas.dataset.serviceActor=JSON.stringify({role:this.role,quality,clips:container.animationGroups.map(a=>a.name),meshes:container.meshes.length,position:root.position.asArray(),heightM:asset.heightM});}
   const frames=60;
   for(const group of container.animationGroups){group.enableBlending=true;group.blendingSpeed=1/(BLEND_SECONDS*frames);}
   this.attachLook(container);
   this.pending=this.afterBow=undefined;this.lowering=false;this.current='idle';this.play('idle',true);
  }catch(error){if(!this.disposed)console.warn('Service actor LOD failed',this.role,error);}
 }
 private group(key:ServiceClipKey){const name=this.definition?.clips[key];return name?this.container?.animationGroups.find(c=>c.name===name):undefined;}
 /** Seconds into a started clip, and its length. */
 private clipClock(clip:AnimationGroup){
  const fps=clip.targetedAnimations[0]?.animation.framePerSecond||60,master=clip.animatables[0]?.masterFrame;
  // Two requests in one frame must see where the first one put the hands, not a clip still at frame 0.
  const frame=this.started?.clip===clip&&!master?this.started.frame:master??clip.from;
  return {at:Math.max(0,frame-clip.from)/fps,length:Math.max(1e-3,(clip.to-clip.from)/fps)};
 }
 /** How far the hands of the clip on screen are up onto the counter (0 hanging, 1 there), and whether they are coming down. */
 private hands(){
  const share=this.definition?.reach?.[this.current],clip=this.group(this.current);
  if(!share||!clip?.isStarted)return {up:0,falling:false};
  const {at,length}=this.clipClock(clip),t=Math.min(1,at/length);
  return t<share?{up:t/share,falling:false}:t>1-share?{up:(1-t)/share,falling:true}:{up:1,falling:false};
 }
 /**
  * Asks for a clip. It waits while a bow is still showing, and raised hands first come back down the way they
  * went up (over the counter, not through it); another clip with raised hands picks up where the hands are.
  * A later ask replaces one still waiting, except a bow: a customer who orders while the hands are coming down
  * still gets it, and what came after waits behind it.
  */
 private request(key:ServiceClipKey,loop:boolean){
  if(this.pending?.key==='greet'&&key!=='greet')this.afterBow={key,loop};
  else{this.pending={key,loop};this.afterBow=undefined;}
  this.advance();
 }
 private advance(){
  const next=this.pending,clip=this.group(this.current);if(!next||!this.container||this.lowering)return;
  if(this.current==='greet'&&clip?.isStarted&&this.clipClock(clip).at<GREET_HOLD_SECONDS)return;
  const reach=this.definition?.reach??{},hands=this.hands(),share=reach[this.current];
  if(hands.up>0&&!reach[next.key]&&clip&&share){
   this.lowering=true;
   if(!hands.falling)this.play(this.current,false,1-share*hands.up);
   return;
  }
  this.pending=this.afterBow;this.afterBow=undefined;
  const nextShare=reach[next.key];
  this.play(next.key,next.loop,nextShare&&hands.up>0?nextShare*hands.up:0);
 }
 /** Starts a clip at a share of its length, blending from the pose on screen. */
 private play(key:ServiceClipKey,loop:boolean,at=0){
  const clip=this.group(key);if(!clip||!this.container)return;
  const epoch=++this.animationEpoch;this.current=key;
  // The new clip blends from the pose on screen, without the head turn laid over it.
  this.restoreLook();
  for(const c of this.container.animationGroups){c.onAnimationGroupEndObservable.clear();c.stop();}
  const from=clip.from+(clip.to-clip.from)*Math.min(1,Math.max(0,at));
  clip.start(loop,1,from,clip.to);this.started={clip,frame:from};
  if(!loop)clip.onAnimationGroupEndObservable.addOnce(()=>{
   if(this.disposed||epoch!==this.animationEpoch)return;
   this.lowering=false;
   if(this.pending)this.advance();else this.play('idle',true);
  });
 }
 private react(event:ServiceEvent,notify:(message:ServiceMessage)=>void){
  if(this.place==='sg_kampong')event={...event,id:motionId(event.id)};
  if(!this.role)return;const reaction=serviceReaction(this.role,event);if(!reaction)return;
  // A finished step that needs no serving gets a small nod of thanks.
  const key:ServiceClipKey=reaction.clip==='idle'&&event.phase==='complete'&&this.definition?.clips.nod?'nod':reaction.clip;
  this.request(key,key==='idle');if(reaction.message)notify(reaction.message);
 }
 private attachLook(container:AssetContainer){
  this.neck=container.transformNodes.find(n=>n.name==='neck');this.head=container.transformNodes.find(n=>n.name==='Head');
  if(!this.neck?.rotationQuaternion||!this.head?.rotationQuaternion||this.head.parent!==this.neck){this.neck=this.head=undefined;return;}
  this.observers.push(
   this.scene.onBeforeAnimationsObservable.add(()=>this.restoreLook()),
   this.scene.onAfterAnimationsObservable.add(()=>this.applyLook()),
  );
 }
 private detachLook(){for(const o of this.observers)o.remove();this.observers=[];this.neck=this.head=this.lookBase=undefined;}
 private restoreLook(){
  if(!this.lookBase||!this.neck?.rotationQuaternion||!this.head?.rotationQuaternion)return;
  this.neck.rotationQuaternion.copyFrom(this.lookBase[0]);this.head.rotationQuaternion.copyFrom(this.lookBase[1]);this.lookBase=undefined;
 }
 /** Turns the neck and head toward the customer in world space, after the clip has posed them. */
 private applyLook(){
  const neck=this.neck,head=this.head,root=this.root;
  if(!neck?.rotationQuaternion||!head?.rotationQuaternion||!root)return;
  this.lookBase=[neck.rotationQuaternion.clone(),head.rotationQuaternion.clone()];
  const {amount}=this.look;if(amount<.002)return;
  const ry=root.rotation.y,yaw=this.look.yaw*amount,pitch=this.look.pitch*amount;
  const turn=new Quaternion();
  Quaternion.FromUnitVectorsToRef(new Vector3(Math.sin(ry),0,Math.cos(ry)),new Vector3(Math.sin(ry+yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(ry+yaw)*Math.cos(pitch)),turn);
  for(const [node,share] of [[neck,.4],[head,.6]] as const){
   const chain:TransformNode[]=[];for(let n=node.parent;n instanceof TransformNode;n=n.parent)chain.unshift(n);
   for(const n of chain)n.computeWorldMatrix(true);
   const parent=(node.parent as TransformNode).getWorldMatrix().clone();parent.setTranslationFromFloats(0,0,0);
   const part=Quaternion.Slerp(Quaternion.Identity(),turn,share);
   // world' = local * parent * turn, so local' = local * parent * turn * parent^-1 (rotation parts).
   const local=Matrix.Identity();Matrix.FromQuaternionToRef(node.rotationQuaternion!,local);
   const delta=Matrix.Identity();Matrix.FromQuaternionToRef(part,delta);
   const m=local.multiply(parent).multiply(delta).multiply(parent.clone().invert());
   Quaternion.FromRotationMatrixToRef(m,node.rotationQuaternion!);
  }
 }
 private behave(dt:number,viewer:Vector3|undefined){
  const root=this.root,asset=this.definition;if(!root||!asset)return;
  let seen:Viewer|undefined,target={yaw:this.look.yaw,pitch:this.look.pitch,amount:0};
  if(viewer){
   const dx=viewer.x-root.position.x,dz=viewer.z-root.position.z,distance=Math.hypot(dx,dz),ry=root.rotation.y;
   seen={distance,facing:distance<1e-3?1:(dx*Math.sin(ry)+dz*Math.cos(ry))/distance};
   if(this.schedule.engaged(seen)){
    const angles=lookAngles({x:root.position.x,y:root.position.y+asset.heightM*.93,z:root.position.z},ry,{x:viewer.x,y:viewer.y+EYE_HEIGHT,z:viewer.z});
    // While a chore's hands come down for a customer, the head already turns to them.
    const next=this.lowering?this.pending?.key:undefined,shown=next&&!asset.reach?.[next]?next:this.current;
    if(!angles.behind)target={yaw:angles.yaw,pitch:angles.pitch,amount:lookWeight(shown)};
    // Someone came near: stop looking around; at the counter, stop the chore too and attend to them.
    if(!this.pending&&(this.current==='look'||(this.current==='work'&&distance<this.schedule.greet)))this.request('idle',true);
   }
  }
  const k=1-Math.exp(-dt*4);
  if(target.amount>0){this.look.yaw+=(target.yaw-this.look.yaw)*k;this.look.pitch+=(target.pitch-this.look.pitch)*k;}
  this.look.amount+=(target.amount-this.look.amount)*k;
  // Hands on their way down to stand idle count as idle, so a customer who walked up still gets the nod.
  const idle=this.current==='idle'||(this.lowering&&this.pending?.key==='idle');
  const clip=this.schedule.tick(dt,idle,seen,{look:!!asset.clips.look,work:!!asset.clips.work,nod:!!asset.clips.nod});
  if(clip)this.request(clip,false);
  this.advance();
 }
 update(request:TravelRequest|undefined,completedNonce:number,paused:boolean,quality:GraphicsQuality,notify:(message:ServiceMessage)=>void,viewer?:Vector3){
  if(this.disposed)return;if(this.definition&&quality!==this.quality)void this.load(quality);
  if(this.previous&&this.previous.nonce!==request?.nonce){this.react({id:this.previous.travelAction??this.previous.id,nonce:this.previous.nonce,phase:this.previous.nonce===completedNonce?'complete':'cancel'},notify);this.previous=undefined;}
  if(request&&request.nonce!==this.previous?.nonce){this.previous=request;this.react({id:request.travelAction??request.id,nonce:request.nonce,phase:'start'},notify);}
  const dt=Math.min(.1,this.scene.getEngine().getDeltaTime()/1000);
  for(const a of this.container?.animationGroups??[])if(a.isStarted){
   if(paused)a.pause();else if(!a.isPlaying)a.play();
   // Babylon blends per frame; this keeps the cross-fade near BLEND_SECONDS whatever the frame rate.
   if(!paused&&dt>0)a.blendingSpeed=Math.min(1,dt/BLEND_SECONDS);
  }
  if(!paused)this.behave(dt,viewer);
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.generation++;this.animationEpoch++;this.abort.abort();this.detachLook();this.container?.dispose();this.root?.dispose();}
}

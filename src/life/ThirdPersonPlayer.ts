import {WardrobeTint} from './WardrobeTint';
import type {Outfit} from '../travel/wardrobe';
import {GarmentBaseMask} from '../travel/newMaps/GarmentBaseMask';
import {FootfallSync,type Footfall} from './footfallSync';
import {WomanFatigueMotion} from './fatigueMotion';
import {WinterClothing} from '../travel/WinterClothing';
import {FirstPersonGarmentClip,FirstPersonGloveTint} from './FirstPersonGarmentClip';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import type {GraphicsQuality} from './graphicsQuality';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type {PickingInfo} from '@babylonjs/core/Collisions/pickingInfo';
import { Ray } from '@babylonjs/core/Culling/ray';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { Scene } from '@babylonjs/core/scene';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Place, Pose } from './state';
import { playerAvatars, type PlayerAvatarId } from './playerAvatar';
import { CardiganSkinTone } from './CardiganSkinTone';
import { firstPersonArm } from './firstPersonArms';
import { perfFlag } from './perfFlags';
import {configureKtx2,canUseKtx2Image} from './ktx2';

import { bendWaist, solvePalm, type ContactTargets } from './contactIK';
import { applyUmbrellaPose, UMBRELLA_OPEN_SECONDS } from './umbrellaMotion';
import {riderRigProfiles,solveRiderLeg,type RidingTargets} from './ridingPose';

type AvatarMotion='idle'|'walk'|'run';
type LoadedAvatarMotion={clip:AnimationGroup};

export function shortestAngle(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
export function cameraMovement(yaw: number, forward: number, side: number): { x: number; z: number } {
  const length = Math.max(1, Math.hypot(forward, side));
  return { x: (Math.sin(yaw) * forward + Math.cos(yaw) * side) / length,
    z: (-Math.cos(yaw) * forward + Math.sin(yaw) * side) / length };
}

/** Replaceable full-body avatar with a lightweight mannequin fallback. */
export class ThirdPersonPlayer {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[] = [];
  readonly focus = new Vector3();
  yaw = 0;
  pitch: number;
  distance: number;
  private boom: number;
  private initialized = false;
  private windowView = false;
  private phase = 0;
  private gait = 0;
  private body: TransformNode;
  private hips: TransformNode[] = [];
  private knees: TransformNode[] = [];
  private shoulders: TransformNode[] = [];
  private elbows: TransformNode[] = [];
  private readonly indoor: boolean;
  private readonly wideRoom:boolean;
  private fill:HemisphericLight;
  private feet:AbstractMesh[]=[];
  private contacts:AbstractMesh[]=[];
  private quality:GraphicsQuality='standard';
  private actorPresentation=true;
  private readonly arms = new Map<AbstractMesh, { left?: Mesh; right?: Mesh }>();
  private actionView?: { yaw: number; pitch: number };
  private walkingCameraGround?: number;
  private walkingCameraOffset = 0;
  private readonly cameraEye = new Vector3();
  private readonly cameraTarget = new Vector3();
  private regionalCoat = false;
  private readonly reducedCameraMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private playerShadows?:ShadowGenerator;
  setGraphicsQuality(quality:GraphicsQuality,shadows:ShadowGenerator):void {
    if(this.playerShadows&&this.playerShadows!==shadows&&this.playerShadows.getShadowMap?.())for(const mesh of this.meshes)this.playerShadows.removeShadowCaster(mesh,false);
    this.quality=quality;this.playerShadows=shadows;this.syncPlayerShadows();
    if(quality!=='high')for(const contact of this.contacts)contact.visibility=0;
  }
  private syncPlayerShadows():void {
    if(!this.playerShadows)return;
    for(const mesh of this.meshes){
      if(this.quality==='high'&&this.actorPresentation&&this.place!=='observatory')this.playerShadows.addShadowCaster(mesh,false);
      else this.playerShadows.removeShadowCaster(mesh,false);
    }
  }
  setActorPresentation(visible:boolean):void {
    visible = visible && !this.firstPerson;
    if(this.actorPresentation===visible)return;
    this.actorPresentation=visible;this.syncPlayerShadows();
    if(!visible){for(const mesh of this.meshes)mesh.isVisible=false;for(const contact of this.contacts)contact.visibility=0;}
  }
  private avatarMotions?:Record<AvatarMotion,LoadedAvatarMotion>;
  private avatarMotion?:AvatarMotion;
  private idleFrame?:number;
  private avatarContainer?:AssetContainer;
  private disposed=false;
  private cold=0;private fatigue=0;private heat=0;private coldClock=0;
  private fatigueMotion?:WomanFatigueMotion;
  private motionFrame={dt:0,speed:0,running:false,paused:false};
  syncFatigueBreath(){this.fatigueMotion?.syncBreath();}
  get fatigueDebug(){return this.fatigueMotion?.debug;}
  setCold(amount:number){this.cold=amount;}
  setFatigue(amount:number){this.fatigue=amount;}
  setHeat(amount:number){this.heat=amount;}
  private travelPose?:{target?:Vector3;seated:boolean;weight:number;seatBlend:number;seatHeight:number;groundedSeat:boolean};
  private cameraProbe?:{position:Vector3;yaw:number;pitch:number;distance:number;count:number;shoulder:number;range:number};
  private umbrellaSeconds?:number;
  private bedBlend=0;
  private footfallSync=new FootfallSync();private footstepListener?:(step:Footfall)=>void;private locomoting=false;
  /** Short-lived target for the optional tasting sequence, independent of story props. */
  tastingGrip?:Vector3;
  private contactProvider?:()=>ContactTargets|undefined;
  private contactSpines=new Map<string,{position:Vector3;rotation:Quaternion}>();
  private travelNodes=new Map<string,TransformNode>();
  private travelRest=new Map<string,{position:Vector3;rotation:Quaternion}>();
  private winterClothing?:WinterClothing;private regionalGarmentMask?:GarmentBaseMask;
  private gloveTints:FirstPersonGloveTint[]=[];private garmentBaseClips:FirstPersonGarmentClip[]=[];private travelGloves=false;private travelCoat=false;
  private ridingProvider?:()=>RidingTargets|undefined;
  private ridingErrors={hips:0,leftHand:0,rightHand:0,leftFoot:0,rightFoot:0};
  setRidingProvider(provider:(()=>RidingTargets|undefined)|undefined):void {
    if(this.ridingProvider&&!provider)for(const [name,node]of this.travelNodes){const r=this.travelRest.get(name);if(r){node.position.copyFrom(r.position);node.rotationQuaternion=r.rotation.clone();}}
    this.ridingProvider=provider;this.cameraProbe=undefined;
  }
  get riding():boolean{return !!this.ridingProvider?.();}
  get ridingContactErrors(){return {...this.ridingErrors};}
  refreshRidingPose(resetCamera=false):void{this.applyTravelPose();if(resetCamera){this.initialized=false;this.cameraProbe=undefined;}}
  get rigNodes():ReadonlyMap<string,TransformNode>{return this.travelNodes;}
  private eyePositionToRef(result:Vector3):Vector3{
    if(this.riding){
      const head=this.travelNodes.get('Head');
      if(head){
        head.computeWorldMatrix(true);
        return result.copyFrom(head.getAbsolutePosition()).addInPlaceFromFloats(0,.10,0);
      }
    }
    return result.copyFrom(this.position).addInPlaceFromFloats(0,1.6,0);
  }
  eyePosition():Vector3{return this.eyePositionToRef(new Vector3());}

  constructor(private scene: Scene, private camera: UniversalCamera, private place: Place, shadows: ShadowGenerator, readonly firstPerson = false) {
    this.actorPresentation = !firstPerson;
    this.indoor = !place.startsWith('sg_')&&!place.startsWith('eg_')&&!['cityhall', 'myeongdong', 'namsan', 'gangnam'].includes(place);
    this.wideRoom=place==='apartment'||place==='library'||place==='cafe';
    this.distance = place==='observatory'?3.2:this.indoor?4.0:5.8; this.boom = this.distance;
    this.pitch = place==='namsan'?-.22:place==='observatory'?.18:this.indoor?.08:.12;
    this.root = new TransformNode('Player', scene);
    this.root.metadata = { role: 'player', representation: 'mannequin', heightM: 1.76 };
    this.body = new TransformNode('Player body', scene); this.body.parent = this.root;
    const shell = new StandardMaterial('Mannequin ivory', scene); shell.diffuseColor = Color3.FromHexString('#d9d5c9'); shell.specularColor.set(.15,.15,.15);
    const torso = new StandardMaterial('Mannequin torso', scene); torso.diffuseColor = Color3.FromHexString('#739089'); torso.specularColor.set(.12,.12,.12);
    const joint = new StandardMaterial('Mannequin joints', scene); joint.diffuseColor = Color3.FromHexString('#536861'); joint.specularColor.set(.12,.12,.12);
    for(const material of [shell,torso,joint]){material.maxSimultaneousLights=8;material.useLogarithmicDepth=place==='observatory';}
    this.fill=new HemisphericLight('Player soft fill',new Vector3(0,1,-.3),scene);this.fill.intensity=.30;this.fill.groundColor.set(.32,.34,.31);
    const part = (name: string, at: number[], size: number[], material = shell, parent: TransformNode = this.body) => {
      const mesh = MeshBuilder.CreateSphere('Player ' + name, { diameter: 1, segments: 12 }, scene);
      mesh.parent = parent; mesh.position.copyFromFloats(at[0],at[1],at[2]); mesh.scaling.copyFromFloats(size[0],size[1],size[2]);
      mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
      this.meshes.push(mesh); shadows.addShadowCaster(mesh,false); return mesh;
    };
    part('pelvis',[0,.89,0],[.33,.24,.24],torso);
    part('chest',[0,1.19,0],[.44,.55,.265],torso);
    part('neck',[0,1.45,0],[.115,.14,.115]);
    part('head',[0,1.60,-.005],[.235,.31,.25]);
    part('nose',[0,1.60,-.127],[.036,.046,.054]);
    for (const side of [-1,1]) {
      const pivot = (name: string, x: number, y: number, parent: TransformNode) => { const node = new TransformNode('Player '+name+side,scene);node.parent=parent;node.position.set(x,y,0);return node; };
      const hip = pivot('hip',side*.105,.85,this.body); this.hips.push(hip);
      part('thigh',[0,-.18,0],[.145,.40,.155],shell,hip);
      const knee = pivot('knee',0,-.38,hip);this.knees.push(knee);
      part('knee joint',[0,0,0],[.115,.115,.115],joint,knee);
      part('shin',[0,-.17,0],[.108,.37,.12],shell,knee);
      this.feet.push(part('foot',[0,-.411,-.065],[.13,.115,.28],joint,knee));
      const shoulder = pivot('shoulder',side*.257,1.36,this.body);this.shoulders.push(shoulder);
      part('shoulder cap',[0,0,0],[.15,.15,.15],shell,shoulder);
      part('upper arm',[0,-.145,0],[.105,.31,.115],shell,shoulder);
      const elbow = pivot('elbow',0,-.28,shoulder);this.elbows.push(elbow);
      part('elbow joint',[0,0,0],[.087,.087,.087],joint,elbow);
      part('forearm',[0,-.135,0],[.085,.28,.095],shell,elbow);
      part('hand',[0,-.30,0],[.085,.14,.06],shell,elbow);
      shoulder.rotation.z=side*.06;
    }
    this.fill.renderPriority=5;this.fill.includedOnlyMeshes=[...this.meshes];
    const pixels=new Uint8Array(64*64*4);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){const r=((x-31.5)/31.5)**2+((y-31.5)/31.5)**2;pixels[(y*64+x)*4+3]=Math.round(255*Math.max(0,(Math.exp(-r*3.6)-Math.exp(-3.6))/(1-Math.exp(-3.6))));}
    const feather=RawTexture.CreateRGBATexture(pixels,64,64,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);feather.hasAlpha=true;
    const contact=new StandardMaterial('Player ground contact',scene);contact.disableLighting=true;contact.emissiveColor.set(.025,.03,.025);contact.alpha=.17;contact.opacityTexture=feather;contact.backFaceCulling=false;contact.disableDepthWrite=true;contact.useLogarithmicDepth=place==='observatory';
    for(let i=0;i<2;i++) {
      const disc=MeshBuilder.CreateGround('Player foot contact',{width:.24,height:.36},scene);disc.material=contact;disc.isPickable=false;disc.visibility=0;this.contacts.push(disc);
    }
  }

  async loadAvatar(id:PlayerAvatarId, shadows:ShadowGenerator):Promise<void> {
    id='woman';
    const definition=playerAvatars.woman;
    let container:AssetContainer,url=definition.url;const variant=this.firstPerson?(definition.firstPersonTextureVariant??definition.textureVariant):definition.textureVariant,caps=this.scene.getEngine().getCaps();
    if(variant&&canUseKtx2Image(caps,variant.textureUrl)){
      // The shared avatar may be the first KTX2 asset, including in indoor maps.
      await configureKtx2(this.scene.getEngine());if(this.disposed||this.scene.isDisposed)return;
      if(canUseKtx2Image(caps,variant.textureUrl))url=variant.url;
    }
    try{container=await LoadAssetContainerAsync(url,this.scene);}
    catch(error){if(this.disposed||this.scene.isDisposed)return;if(url===definition.url)throw error;console.warn('Avatar texture variant unavailable; using preserved original',error);container=await LoadAssetContainerAsync(definition.url,this.scene);}
    if(this.disposed||this.scene.isDisposed){container.dispose();return;}
    const meshes=container.meshes.filter(mesh=>mesh.getTotalVertices()>0);
    const motions={} as Record<AvatarMotion,LoadedAvatarMotion>;
    for(const motion of ['idle','walk','run'] as const){
      const clip=container.animationGroups.find(group=>group.name===definition.motions[motion]);
      if(!meshes.length||!clip){container.dispose();throw Error(`Player ${motion} animation is incomplete`);}
      motions[motion]={clip};
    }
    container.addAllToScene();
    const model=new TransformNode('Player avatar',this.scene);model.parent=this.root;model.rotation.y=definition.forwardYaw;
    for(const node of container.rootNodes)node.parent=model;
    for(const mesh of meshes){mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=true;shadows.addShadowCaster(mesh,false);}
    if(id==='woman')for(const material of container.materials)if(material instanceof PBRMaterial){
      // The supplied material defaults to metallic=1 and full emission. Skin and
      // knit should respond softly to light without washing out the 4K face map.
      material.metallic=0;material.roughness=.82;material.emissiveColor.set(.055,.055,.055);
      new CardiganSkinTone(material);
      for(const texture of material.getActiveTextures())if(texture instanceof Texture){
        texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
        texture.anisotropicFilteringLevel=8;
      }
    }
    for(const {clip} of Object.values(motions))clip.stop();
    this.avatarContainer=container;this.avatarMotions=motions;this.avatarMotion='idle';this.idleFrame=definition.idleFrame;motions.idle.clip.start(true);
    if(this.idleFrame!==undefined){motions.idle.clip.goToFrame(this.idleFrame);motions.idle.clip.pause();}
    this.body.dispose(false,true);this.meshes.splice(0,this.meshes.length,...meshes);
    // Babylon wraps array.splice for light filters; keep it off the player's own list.
    this.fill.renderPriority=5;this.fill.includedOnlyMeshes=[...this.meshes];for(const contact of this.contacts)contact.visibility=0;
    this.root.metadata={role:'player',representation:id==='woman'?'cardigan-protagonist':'meshy-temporary',avatar:id,heightM:definition.heightM};
    for(const node of container.transformNodes){const name=node.name.replace(/^mixamorig:/,'');this.travelNodes.set(name,node);this.travelRest.set(name,{position:node.position.clone(),rotation:node.rotationQuaternion?.clone()??Quaternion.FromEulerVector(node.rotation)});}
    if(this.place.startsWith('rw_')||this.place.startsWith('ru_'))this.regionalGarmentMask=new GarmentBaseMask(meshes);
    if(this.firstPerson)for(const m of new Set(meshes.map(mesh=>mesh.material))){
      if(m instanceof PBRMaterial)this.wardrobeTints.push(new WardrobeTint(m));
    }
    // Egypt fits its own sleeves through EgyptOutfitCoverage; do not clip them twice.
    if(this.firstPerson&&!this.place.startsWith('eg_'))for(const material of new Set(meshes.map(mesh=>mesh.material)))if(material instanceof PBRMaterial){
      this.garmentBaseClips.push(new FirstPersonGarmentClip(material,this.travelNodes,false,true,.08,true));
      if(this.place==='gangnam'||this.place.startsWith('rw_')||this.place.startsWith('ru_'))this.gloveTints.push(new FirstPersonGloveTint(material));
    }
    if(this.place==='gangnam'||this.place.startsWith('rw_')||this.place.startsWith('ru_')){this.winterClothing=new WinterClothing(this.scene,id,this.root,this.travelNodes,shadows,this.place.startsWith('rw_')?'/assets/rwanda/clothing':this.place.startsWith('ru_')?'/assets/russia/clothing':'/assets/travel/clothing',this.place.startsWith('rw_')?['coat']:['coat','gloves']);await this.winterClothing.load();this.meshes.push(...this.winterClothing.meshes);this.fill.renderPriority=5;this.fill.includedOnlyMeshes=[...this.meshes];}
    if(this.disposed||this.scene.isDisposed)return;
    this.scene.onBeforeAnimationsObservable.add(()=>{for(const [name,p] of this.contactSpines){const node=this.travelNodes.get(name)!;node.position.copyFrom(p.position);node.rotationQuaternion=p.rotation;}this.contactSpines.clear();});
    if(id==='woman'){
      this.fatigueMotion=new WomanFatigueMotion(this.travelNodes);
      this.scene.onBeforeAnimationsObservable.add(()=>this.fatigueMotion?.restore());
    }
    this.syncPlayerShadows();
    this.restoreCameraOcclusion();
    // New interaction poses are applied after animation evaluation. Supplied clips
    // and their keyframes remain untouched, and locomotion owns the legs when walking.
    this.scene.onAfterAnimationsObservable.add(()=>{
      if(!this.fatigueMotion&&this.fatigue>0){const spine=this.travelNodes.get('Spine2')??this.travelNodes.get('Spine');if(spine?.rotationQuaternion){const breath=(.025+.018*Math.sin(this.coldClock*4.2))*this.fatigue;spine.rotationQuaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Right(),breath));}}
      if(!this.fatigueMotion&&this.heat>0){
        const spine=this.travelNodes.get('Spine2')??this.travelNodes.get('Spine'),head=this.travelNodes.get('Head');
        if(spine?.rotationQuaternion)spine.rotationQuaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Right(),(.055+.018*Math.sin(this.coldClock*3.4))*this.heat));
        if(head?.rotationQuaternion)head.rotationQuaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Right(),.07*this.heat));
      }
      const contact:ContactTargets|undefined=this.tastingGrip?{right:this.tastingGrip}:this.contactProvider?.();
      this.fatigueMotion?.apply({...this.motionFrame,strength:this.fatigue,
        blocked:this.riding||!!this.travelPose?.seated||this.bedBlend>0,
        legContact:!!contact?.crouch||!!contact?.lean,
        contact:!!contact||!!this.travelPose?.target||this.umbrellaSeconds!==undefined,
        leftHand:!!contact?.left||this.umbrellaSeconds!==undefined,
        rightHand:!!contact?.right||!!this.travelPose?.target||this.umbrellaSeconds!==undefined});
      if(this.cold>0){const spine=this.travelNodes.get('Spine2')??this.travelNodes.get('Spine');if(spine?.rotationQuaternion){const wave=Math.sin(this.coldClock*35)*Math.pow(Math.max(0,Math.sin(this.coldClock*2)),2)*this.cold*.014;spine.rotationQuaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Forward(),wave));}}
      this.applyTravelPose();
      const mode=this.avatarMotion;
      if(this.fatigueMotion?.ownsFootfalls){
        this.footfallSync.reset();
        for(const event of this.fatigueMotion.takeFootfalls())this.footstepListener?.(event);
        return;
      }
      this.fatigueMotion?.takeFootfalls();
      if(this.locomoting&&(mode==='walk'||mode==='run')){
        const clip=this.avatarMotions?.[mode].clip,frame=clip?.animatables[0]?.masterFrame;
        if(clip&&frame!==undefined)for(const event of this.footfallSync.sample(this.root.metadata?.avatar??'woman',mode,frame,clip.to,clip.isPlaying))this.footstepListener?.(event);
      }else this.footfallSync.reset();
    });
  }

  /** This authored motion is calibrated to the approved cardigan avatar. */
  get umbrellaHand():TransformNode|undefined {return this.root.metadata?.avatar==='woman'?this.travelNodes.get('RightHand'):undefined;}
  setFootstepListener(listener:((step:Footfall)=>void)|undefined):void {this.footstepListener=listener;this.footfallSync.reset();}
  setContactProvider(provider:(()=>ContactTargets|undefined)|undefined):void {this.contactProvider=provider;}
  setTravelUmbrella(seconds:number|undefined):void {this.umbrellaSeconds=this.umbrellaHand?seconds:undefined;}

  setTravelPose(target:Vector3|undefined,seated:boolean,weight=1,seatBlend=seated?1:0,seatHeight=.72,groundedSeat=false):void {
    if(this.travelPose?.seated&&!seated)for(const name of ['Hips','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot']){const node=this.travelNodes.get(name),rest=this.travelRest.get(name);if(node&&rest){node.position.copyFrom(rest.position);node.rotationQuaternion=rest.rotation.clone();}}
    this.travelPose={target,seated,weight,seatBlend,seatHeight,groundedSeat};
  }
  /** Recline backwards: local face (-Z) points up, head (+Y) toward the pillows (-Z). */
  setBedPose(blend:number):void {
    if(this.bedBlend>0&&blend<=0){const spine=this.travelNodes.get('Spine1'),rest=this.travelRest.get('Spine1');if(spine&&rest)spine.rotationQuaternion=rest.rotation.clone();}
    this.bedBlend=Math.max(0,Math.min(1,blend));
    this.root.rotation.x=Math.PI/2*this.bedBlend;
    if(this.bedBlend>0)this.root.rotation.y=Math.PI;
  }
  get equipmentReady():boolean{return !this.winterClothing||this.winterClothing.ready;}
  private sleeveReveal=1;
  setTravelSleeveReveal(value:number):void {this.sleeveReveal=Math.max(0,Math.min(1,value));}
  setTravelEquipment(coat:boolean,gloves:boolean):void {
    this.travelGloves=gloves;this.travelCoat=coat;
    this.winterClothing?.set(coat,gloves);
    for(const tint of this.gloveTints){const colors=this.winterClothing?.colors;if(colors?.coat)tint.sleeveColor.copyFromFloats(colors.coat.r,colors.coat.g,colors.coat.b);if(colors?.gloves)tint.gloveColor.copyFromFloats(colors.gloves.r,colors.gloves.g,colors.gloves.b);}
    this.regionalCoat=coat;
    this.regionalGarmentMask?.set(coat);
  }
  mouthPosition():Vector3 {const node=this.travelNodes.get('headfront')??this.travelNodes.get('Head');node?.computeWorldMatrix(true);return (node?.getAbsolutePosition().clone()??this.position.add(new Vector3(0,1.58,0))).add(new Vector3(0,this.root.metadata?.avatar==='woman'?.012:-.055,0));}
  handPosition():Vector3 {const hand=this.travelNodes.get('RightHand');hand?.computeWorldMatrix(true);return hand?.getAbsolutePosition().clone()??this.position.add(new Vector3(.25,1,-.25));}
  facePoint(target:Vector3,dt?:number):void {const yaw=-Math.atan2(target.x-this.position.x,-(target.z-this.position.z));this.root.rotation.y=dt===undefined?yaw:this.root.rotation.y+shortestAngle(this.root.rotation.y,yaw)*(1-Math.exp(-Math.min(.15,dt)*12));}
  private aimNode(node:TransformNode,child:TransformNode,target:Vector3):void {
    node.computeWorldMatrix(true);child.computeWorldMatrix(true);
    const inverse=(node.parent as TransformNode).getWorldMatrix().clone().invert();
    const origin=node.position;
    const from=Vector3.TransformCoordinates(child.getAbsolutePosition(),inverse).subtract(origin).normalize();
    const to=Vector3.TransformCoordinates(target,inverse).subtract(origin).normalize();
    if(from.lengthSquared()<.1||to.lengthSquared()<.1)return;
    const delta=Quaternion.Identity();Quaternion.FromUnitVectorsToRef(from,to,delta);
    node.rotationQuaternion=delta.multiply(node.rotationQuaternion??Quaternion.FromEulerVector(node.rotation));node.computeWorldMatrix(true);
  }
  private applyTravelPose():void {
    const ride=this.ridingProvider?.();
    if(ride){
      const avatar=this.root.metadata?.avatar==='man'?'man':'woman',profile=riderRigProfiles[avatar];
      for(const name of ['Hips',...profile.spine,profile.neck,'LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase']){const node=this.travelNodes.get(name),base=this.travelRest.get(name);if(node&&base){node.position.copyFrom(base.position);node.rotationQuaternion=base.rotation.clone();}}
      this.root.rotation.y=ride.yaw;this.root.computeWorldMatrix(true);
      const hips=this.travelNodes.get('Hips');if(hips){hips.computeWorldMatrix(true);const offset=hips.getAbsolutePosition().subtract(this.root.getAbsolutePosition());this.root.position.copyFrom(ride.seat.subtract(offset));this.root.computeWorldMatrix(true);hips.computeWorldMatrix(true);this.ridingErrors.hips=Vector3.Distance(hips.getAbsolutePosition(),ride.seat);}
      const lean=this.travelNodes.get(profile.spine[1]),leanRest=this.travelRest.get(profile.spine[1]);if(lean&&leanRest)lean.rotationQuaternion=leanRest.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),-.10));
      this.ridingErrors.leftFoot=solveRiderLeg(this.travelNodes,this.travelRest,'Left',ride.leftFoot,this.root);
      this.ridingErrors.rightFoot=solveRiderLeg(this.travelNodes,this.travelRest,'Right',ride.rightFoot,this.root);
      this.ridingErrors.leftHand=solvePalm(this.travelNodes,this.travelRest,'Left',ride.leftHand,this.root,avatar==='woman',true);
      this.ridingErrors.rightHand=solvePalm(this.travelNodes,this.travelRest,'Right',ride.rightHand,this.root,avatar==='woman',true);
      for(const contact of this.contacts)contact.visibility=0;return;
    }
    if(this.bedBlend>0){
      // The male idle includes a weight shift and a bent knee; both legs rest flat.
      for(const name of ['Hips','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase']){
        const node=this.travelNodes.get(name),base=this.travelRest.get(name);
        if(node&&base){node.position.copyFrom(base.position);node.rotationQuaternion=base.rotation.clone();}
      }
      // The pillow is above the quilt. Support the head without lifting the legs.
      const spine=this.travelNodes.get('Spine1'),rest=this.travelRest.get('Spine1');
      if(spine&&rest)spine.rotationQuaternion=rest.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),.18*this.bedBlend));
      return;
    }
    // A free tasting may run without any guided pose (notably in Egypt).
    if(this.tastingGrip){
      solvePalm(this.travelNodes,this.travelRest,'Right',this.tastingGrip,this.root,this.root.metadata?.avatar==='woman',true);
      return;
    }
    const pose=this.travelPose;if(!pose)return;
    const hips=this.travelNodes.get('Hips'),rest=this.travelRest.get('Hips');
    if(pose.seated&&hips&&rest){hips.position.copyFrom(rest.position);hips.computeWorldMatrix(true);const worldTarget=hips.getAbsolutePosition().clone();worldTarget.y=this.position.y+pose.seatHeight+(pose.groundedSeat?.24:.16);const localTarget=Vector3.TransformCoordinates(worldTarget,(hips.parent as TransformNode).getWorldMatrix().clone().invert());Vector3.LerpToRef(rest.position,localTarget,pose.seatBlend,hips.position);for(const side of ['Right','Left']){const upper=this.travelNodes.get(side+'UpLeg'),lower=this.travelNodes.get(side+'Leg');if(upper&&lower){upper.rotationQuaternion=this.travelRest.get(side+'UpLeg')!.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),-1.25*pose.seatBlend));lower.rotationQuaternion=this.travelRest.get(side+'Leg')!.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),1.5*pose.seatBlend));}}}
    if(pose.seated&&pose.groundedSeat){
      for(const side of ['Left','Right'] as const){
        const foot=this.travelNodes.get(side+'Foot');if(!foot)continue;
        foot.computeWorldMatrix(true);
        const planted=Vector3.TransformCoordinates(new Vector3(side==='Left'?-.13:.13,.11,-.46),this.root.computeWorldMatrix(true));
        solveRiderLeg(this.travelNodes,this.travelRest,side,Vector3.Lerp(foot.getAbsolutePosition(),planted,pose.seatBlend),this.root);
      }
    }
    if(this.umbrellaSeconds!==undefined){
      const moving=this.avatarMotion==='walk'||this.avatarMotion==='run';
      applyUmbrellaPose(this.travelNodes,this.umbrellaSeconds,moving);
      if(moving&&(this.umbrellaSeconds===0||this.umbrellaSeconds>=UMBRELLA_OPEN_SECONDS-.02)){
        const target=Vector3.TransformCoordinates(new Vector3(-.27,.84,-.04+Math.sin(this.coldClock*3.5)*.10),this.root.computeWorldMatrix(true));
        solvePalm(this.travelNodes,this.travelRest,'Left',target,this.root,this.root.metadata?.avatar==='woman');
      }
      return;
    }
    const contact=this.contactProvider?.();
    if(contact){
      const feet=contact.lean&&!pose.seated?(['Left','Right'] as const).map(side=>({side,target:this.travelNodes.get(side+'Foot')?.getAbsolutePosition().clone()})):[];
      if(contact.lean)for(const name of ['Hips',...riderRigProfiles[this.root.metadata?.avatar==='man'?'man':'woman'].spine,'LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot']){const node=this.travelNodes.get(name);if(node?.rotationQuaternion)this.contactSpines.set(name,{position:node.position.clone(),rotation:node.rotationQuaternion.clone()});}
      if(!pose.seated&&contact.crouch&&hips&&rest){
        const amount=Math.min(.18,contact.crouch);hips.position.y=rest.position.y-amount*100;
        for(const side of ['Right','Left']){const leg=this.travelNodes.get(side+'UpLeg'),knee=this.travelNodes.get(side+'Leg');
          if(leg&&knee){leg.rotationQuaternion=this.travelRest.get(side+'UpLeg')!.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),-.5*amount/.18));knee.rotationQuaternion=this.travelRest.get(side+'Leg')!.rotation.multiply(Quaternion.RotationAxis(Vector3.Right(),.9*amount/.18));}}
      }

      if(contact.lean)bendWaist(this.travelNodes,riderRigProfiles[this.root.metadata?.avatar==='man'?'man':'woman'].spine,this.root,contact.lean);
      for(let attempt=0;attempt<7;attempt++){
        const rightError=contact.right?solvePalm(this.travelNodes,this.travelRest,'Right',contact.right,this.root,this.root.metadata?.avatar==='woman'):0;
        const leftError=contact.left?solvePalm(this.travelNodes,this.travelRest,'Left',contact.left,this.root,this.root.metadata?.avatar==='woman'):0;
        if(!contact.lean||Math.max(rightError,leftError)<.012||attempt===6)break;
        if(attempt===3&&hips&&!pose.seated){
          const shift=Vector3.TransformNormal(new Vector3(0,0,-Math.min(.20,Math.max(rightError,leftError))),this.root.computeWorldMatrix(true));
          const inverse=(hips.parent as TransformNode).computeWorldMatrix(true).clone().invert();
          hips.position.addInPlace(Vector3.TransformNormal(shift,inverse));hips.computeWorldMatrix(true);
          for(const foot of feet)if(foot.target)solveRiderLeg(this.travelNodes,this.travelRest,foot.side,foot.target,this.root);
        }
        bendWaist(this.travelNodes,riderRigProfiles[this.root.metadata?.avatar==='man'?'man':'woman'].spine,this.root,.06);
      }
      return;
    }
    if(!pose.target&&pose.seated){
      // Rest palms on the thighs, instead of inheriting the last reaching pose.
      const matrix=this.root.computeWorldMatrix(true);
      for(const side of ['Right','Left'] as const){const target=Vector3.TransformCoordinates(new Vector3(side==='Right'?.15:-.15,pose.seatHeight+.15,-.23),matrix);solvePalm(this.travelNodes,this.travelRest,side,target,this.root,this.root.metadata?.avatar==='woman');}
      return;
    }
    if(!pose.target)return;
    const upper=this.travelNodes.get('RightArm'),fore=this.travelNodes.get('RightForeArm'),hand=this.travelNodes.get('RightHand');if(!upper||!fore||!hand)return;
    for(const n of [upper,fore,hand])n.computeWorldMatrix(true);
    const start=upper.getAbsolutePosition().clone(),a=Vector3.Distance(start,fore.getAbsolutePosition()),b=Vector3.Distance(fore.getAbsolutePosition(),hand.getAbsolutePosition());
    const target=Vector3.Lerp(hand.getAbsolutePosition(),pose.target,pose.weight),dir=target.subtract(start),d=Math.min(a+b-.001,Math.max(Math.abs(a-b)+.001,dir.length()));dir.normalize();
    const pole=Vector3.TransformNormal(new Vector3(.5,-.6,-.4),Matrix.RotationY(this.root.rotation.y));
    const normal=pole.subtract(dir.scale(Vector3.Dot(pole,dir))).normalize(),along=(a*a-b*b+d*d)/(2*d);
    const elbow=start.add(dir.scale(along)).add(normal.scale(Math.sqrt(Math.max(0,a*a-along*along))));
    this.aimNode(upper,fore,elbow);this.aimNode(fore,hand,start.add(dir.scale(d)));
  }

  private useAvatarMotion(motion:AvatarMotion,paused:boolean):void {
    const motions=this.avatarMotions;if(!motions)return;
    if(this.avatarMotion!==motion){
      if(this.avatarMotion)motions[this.avatarMotion].clip.stop();
      motions[motion].clip.enableBlending=true;motions[motion].clip.blendingSpeed=.09;motions[motion].clip.start(true);this.avatarMotion=motion;
    }
    const active=motions[motion].clip;
    if(motion==='idle'&&this.idleFrame!==undefined){active.goToFrame(this.idleFrame);active.pause();return;}
    if(paused)active.pause();else if(!active.isPlaying)active.play(true);
  }

  get position(): Vector3 { return this.root.position; }
  orbit(dx: number, dy: number): void { this.yaw += dx*.004;this.pitch=Math.max(-1.12,Math.min(.95,this.pitch+dy*.003)); }
  zoom(delta: number): void { if(!this.firstPerson)this.distance=Math.max(this.indoor?1.6:2.6,Math.min(this.wideRoom?6:this.indoor?4.2:9,this.distance+delta)); }
  lookAt(target: number[]): void {
    this.yaw=Math.atan2(target[0]-this.position.x,-(target[2]-this.position.z));
    const horizontal=Math.hypot(target[0]-this.position.x,target[2]-this.position.z);
    if(Math.abs(target[1]-this.position.y)>10)this.pitch=Math.max(-1.0,Math.min(.65,-Math.atan2(target[1]-this.position.y-1.35,Math.max(1,horizontal))));
  }
  reset(position: Vector3, target: number[], saved = false): void {
    this.position.copyFrom(position);this.lookAt(target);this.root.rotation.y=-this.yaw;
    if (this.firstPerson) {
      const dy = target[1] - position.y - (saved ? 1.45 : 1.60);
      this.pitch = Math.max(-1.12, Math.min(.95, -Math.atan2(dy, Math.hypot(target[0]-position.x, target[2]-position.z))));
      this.actionView = undefined;
      this.walkingCameraGround = position.y;
      this.walkingCameraOffset = 0;
    }
    // Babylon right-handed TransformNode rotations face local -Z with -yaw.
    this.initialized=false;
    this.updateContacts();
  }
  getPose(): Pose {
    // Preserve the legacy eye-height anchor; never store the following camera as player position.
    const eye=this.position.add(new Vector3(0,1.45,0));
    const pitch = this.firstPerson ? this.pitch : 0;
    return { position:eye.asArray(),target:eye.add(new Vector3(Math.sin(this.yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(this.yaw)*Math.cos(pitch))).asArray() };
  }
  animate(dt: number, velocity: {x:number;z:number}, running: boolean, paused: boolean): void {
    this.motionFrame={dt,speed:Math.hypot(velocity.x,velocity.z),running,paused};
    if(this.riding){this.locomoting=false;this.footfallSync.reset();this.useAvatarMotion('idle',paused);const clip=this.avatarMotions?.idle.clip;if(clip){clip.goToFrame(this.idleFrame??clip.from);clip.pause();}return;}
    this.locomoting=!paused&&Math.hypot(velocity.x,velocity.z)>.05&&!this.travelPose?.seated&&this.bedBlend<=0;
    if(this.travelPose?.seated){this.useAvatarMotion('idle',paused);return;}
    // Bed alignment is authored motion, never a walk or run; freeze a relaxed idle.
    if(this.bedBlend>0){
      this.useAvatarMotion('idle',true);
      const idle=this.avatarMotions?.idle.clip;if(idle){idle.goToFrame(this.idleFrame??idle.from);idle.pause();}
      for(const contact of this.contacts)contact.visibility=0;
      return;
    }
    const speed=Math.hypot(velocity.x,velocity.z);if(!paused)this.coldClock+=dt;
    if(this.avatarMotions){this.useAvatarMotion(speed<=.05?'idle':running?'run':'walk',paused);if(speed>.05)this.avatarMotions[running?'run':'walk'].clip.speedRatio=Math.max(.35,Math.min(1.5,speed/(running?3.4:1.9)));if(paused)return;if(speed>.05){const facing=this.firstPerson?-this.yaw:-Math.atan2(velocity.x,-velocity.z);this.root.rotation.y+=shortestAngle(this.root.rotation.y,facing)*(1-Math.exp(-dt*14));}return;}
    if(paused)return;
    this.gait+=(Math.min(1,speed/1.5)-this.gait)*(1-Math.exp(-dt*12));
    if(speed>.05){const facing=-Math.atan2(velocity.x,-velocity.z);this.root.rotation.y+=shortestAngle(this.root.rotation.y,facing)*(1-Math.exp(-dt*14));}
    this.phase+=dt*speed*(running?3.9:4.8);
    const amplitude=(running?.72:.48)*this.gait;
    for(let i=0;i<2;i++) {
      const swing=Math.sin(this.phase+i*Math.PI);
      this.hips[i].rotation.x=swing*amplitude;
      this.knees[i].rotation.x=-Math.max(0,-swing)*(running?1.05:.70)*this.gait;
      this.shoulders[i].rotation.x=-swing*amplitude*.75;
      this.elbows[i].rotation.x=-(running?.85:.20)*this.gait;
    }
    this.body.rotation.z=Math.sin(this.phase)*.025*this.gait;
    this.body.rotation.x=running?-.06*this.gait:0;
    this.updateContacts();
  }
  private updateContacts():void {
    if(this.quality!=='high'||!this.actorPresentation||this.place==='observatory'){for(const contact of this.contacts)contact.visibility=0;return;}
    this.root.computeWorldMatrix(true);
    for(let i=0;i<this.feet.length;i++) {
      const foot=this.feet[i];foot.computeWorldMatrix(true);const position=foot.getAbsolutePosition();
      this.contacts[i].position.set(position.x,this.position.y+.004,position.z);
      this.contacts[i].visibility=Math.max(0,Math.min(1,1-(position.y-this.position.y-.06)*6));
    }
  }
  /** Room walls stay intact; close views hide only the actor, never the room. */
  restoreCameraOcclusion():void {for(const mesh of this.meshes)mesh.isVisible=this.actorPresentation&&this.place!=='observatory';}
  /** Extract hidden arm geometry during loading, before the first interaction. */
  prepareFirstPersonHands(): void {
    if (!this.firstPerson || this.disposed || !this.firstPersonHandsShown) return;
    if(this.meshes.every(source=>this.arms.has(source)))return;
    // Extract the full geometry even if a restored outfit already masks the knit.
    this.regionalGarmentMask?.set(false);
    try { for (const source of this.meshes) {
      if(this.arms.has(source))continue;
      const region=this.winterClothing?.firstPersonRegion(source);
      const pair = { left: firstPersonArm(source, 'Left',region), right: firstPersonArm(source, 'Right',region) };
      this.arms.set(source, pair);
      for (const arm of [pair.left, pair.right]) if (arm) {
        this.fill.includedOnlyMeshes.push(arm);
        if(this.avatarContainer?.meshes.includes(source))this.regionalGarmentMask?.addMeshes([arm]);
      }
    }} finally { this.regionalGarmentMask?.set(this.regionalCoat); }
  }
  /** Whether first-person actions draw the avatar's arms at all (`firstPersonHands`). */
  private readonly handPreference=perfFlag('firstPersonHands');
  private wardrobeTints:WardrobeTint[]=[];
  private wardrobe?:Outfit;
  private fitting=false;
  setWardrobe(outfit:Outfit|undefined,fitting:boolean){
    this.fitting=fitting;
    if(this.wardrobe===outfit)return;
    this.wardrobe=outfit;
    for(const tint of this.wardrobeTints)tint.set(outfit??{});
  }
  get firstPersonHandsShown(){
    return !this.fitting&&(this.handPreference||!!this.wardrobe?.layer||!!this.wardrobe?.gloves);
  }
  setFirstPersonHands(left: boolean, right: boolean, hiddenSources?: ReadonlySet<AbstractMesh>): void {
    if (!this.firstPerson || this.disposed) return;
    if (!this.firstPersonHandsShown) left = right = false;
    this.winterClothing?.setFirstPersonClip(left||right,this.sleeveReveal);
    for(const tint of this.gloveTints){tint.visible=this.travelGloves&&(left||right);tint.coat=this.travelCoat&&(left||right);}
    for(const clip of this.garmentBaseClips){clip.fpClip=left||right;clip.sleeveReveal=this.sleeveReveal;clip.baseSleeve=!this.travelCoat;}
    // Retain lazy preparation for actors or equipment added after initial loading.
    if (left || right) this.prepareFirstPersonHands();
    for (const [source, arms] of this.arms) {
      const equipped = source.isEnabled() && !hiddenSources?.has(source) && !this.winterClothing?.firstPersonRegion(source);
      if (arms.left) arms.left.isVisible = equipped && left;
      if (arms.right) arms.right.isVisible = equipped && right;
    }
  }
  updateFirstPersonGroundHeight(dt: number): void {
    const ground = this.position.y;
    const difference = (this.walkingCameraGround ?? ground) - ground;
    // Keep the lens close to the current ground and snap to scripted relocations.
    this.walkingCameraOffset = dt > 0 && !this.reducedCameraMotion && Math.abs(difference) < .45
      ? Math.max(-.12, Math.min(.12, difference)) * Math.exp(-18 * dt)
      : 0;
    this.walkingCameraGround = ground + this.walkingCameraOffset;
  }
  private viewGesture?: {yaw: number; pitch: number; roll: number};
  /** A small head movement added on top of the framed view (radians; positive pitch looks down).
   * It tells an action that has no visible hands or object, such as dressing. */
  setViewGesture(gesture?: {yaw: number; pitch: number; roll: number}): void { this.viewGesture = gesture; }
  frameFirstPerson(fov: number, target?: Vector3, ceiling?: number, actionSeconds?: number, resolvedGaze=false): void {
    const eye = this.eyePositionToRef(this.cameraEye);
    const pose = this.travelPose;
    if (!this.riding) {
      eye.y += pose?.seated
        ? (pose.seatHeight + .81 - 1.60) * pose.seatBlend
        : this.walkingCameraOffset;
    }
    if (this.bedBlend > 0) {
      const head = this.travelNodes.get('Head');
      if (head) {
        head.computeWorldMatrix(true).getTranslationToRef(eye);
        eye.addInPlaceFromFloats(0, .14, 0);
      } else eye.y = this.position.y + .35;
    }
    if (ceiling !== undefined) eye.y = Math.min(eye.y, ceiling - .1);
    let yaw = this.yaw, pitch = this.pitch;
    if (actionSeconds !== undefined) {
      if (target && Vector3.DistanceSquared(eye, target) > .04) {
        const x = target.x - eye.x, y = target.y - eye.y, z = target.z - eye.z;
        yaw = Math.atan2(x, -z);
        pitch = -Math.atan2(y, Math.hypot(x, z));
        const view = this.actionView ?? {yaw: this.yaw, pitch: this.pitch};
        const blend = resolvedGaze || actionSeconds > 0 && this.reducedCameraMotion ? 1 : 1 - Math.exp(-12 * actionSeconds);
        view.yaw += shortestAngle(view.yaw, yaw) * blend;
        view.pitch += (pitch - view.pitch) * blend;
        this.actionView = view;
        ({ yaw, pitch } = view);
      } else this.actionView = undefined;
    }
    // A mounted rider's view rocks with the animal's stride; reduced motion keeps the horizon level.
    const ride = this.riding && !this.reducedCameraMotion ? this.ridingProvider?.() : undefined;
    const gesture = this.reducedCameraMotion ? undefined : this.viewGesture;
    const lean = (ride?.roll ?? 0) * .7 + (gesture?.roll ?? 0);
    if (ride?.pitch) pitch += ride.pitch * .5;
    if (gesture) { yaw += gesture.yaw; pitch += gesture.pitch; }
    const targetPosition = this.cameraTarget;
    if (this.bedBlend > 0) targetPosition.set(0, .94, -.34);
    else targetPosition.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    eye.addToRef(targetPosition,targetPosition);
    this.camera.position.copyFrom(eye);
    this.camera.setTarget(targetPosition);
    // setTarget levels the camera; roll is applied afterwards and turns the up vector with it.
    if (lean) this.camera.rotation.z = lean;
    this.camera.fov = fov;
    this.restoreCameraOcclusion();
  }
  updateCamera(dt: number, occluders: ReadonlySet<number>,floorHeight:(z:number,x?:number)=>number=()=>this.position.y,room?:{minX:number;maxX:number;minZ:number;maxZ:number;ceilingY:number},intersect?:(ray:Ray,mesh:AbstractMesh)=>PickingInfo): void {
    const side=new Vector3(Math.cos(this.yaw),0,Math.sin(this.yaw));
    const head=this.riding?this.eyePosition().subtract(new Vector3(0,.2,0)):this.position.add(new Vector3(0,this.indoor?1.42:1.28,0));
    let shoulder=this.indoor?.58:.18;
    const cached=this.cameraProbe;
    const probe=!cached||Vector3.DistanceSquared(cached.position,this.position)>.0001||Math.abs(cached.yaw-this.yaw)>.002||Math.abs(cached.pitch-this.pitch)>.002||cached.distance!==this.distance||cached.count!==occluders.size;
    const shoulderRay=new Ray(head,side,shoulder+.18);
    const cameraCandidate=(ray:Ray,mesh:AbstractMesh)=>{if(!occluders.has(mesh.uniqueId)||!mesh.isEnabled()||!mesh.isVisible||mesh.isDescendantOf(this.root))return false;const b=mesh.getBoundingInfo().boundingBox;return ray.intersectsBoxMinMax(b.minimumWorld,b.maximumWorld);};
    const pickCamera=intersect?(ray:Ray)=>{
      let closest:PickingInfo|null=null;for(const mesh of this.scene.meshes)if(cameraCandidate(ray,mesh)){const hit=intersect(ray,mesh);if(hit.hit&&(!closest||hit.distance<closest.distance))closest=hit;}return closest;
    }:undefined;
    const shoulderHit=probe?(pickCamera?pickCamera(shoulderRay):this.scene.pickWithRay(shoulderRay,mesh=>cameraCandidate(shoulderRay,mesh))):null;
    if(shoulderHit?.hit)shoulder=Math.max(0,shoulderHit.distance-.22);
    if(!probe&&cached)shoulder=cached.shoulder;
    const target=head.add(side.scale(shoulder));
    if(room){target.x=Math.max(room.minX+.2,Math.min(room.maxX-.2,target.x));target.z=Math.max(room.minZ+.2,Math.min(room.maxZ-.2,target.z));}
    if(!this.initialized){this.focus.copyFrom(target);this.initialized=true;}else Vector3.LerpToRef(this.focus,target,1-Math.exp(-dt*14),this.focus);
    const direction=new Vector3(-Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch));
    if(this.place==='observatory'){
      this.camera.position.copyFrom(this.position.add(new Vector3(0,1.6,0)));
      this.camera.setTarget(this.camera.position.subtract(direction.scale(12)));
      this.restoreCameraOcclusion();for(const contact of this.contacts)contact.visibility=0;return;
    }
    const atWindow=this.place==='cafe'&&this.position.x<(this.windowView?-2.25:-2.45)&&Math.sin(this.yaw)<-.5;
    if(this.windowView&&!atWindow)this.boom=.15;
    this.windowView=atWindow;
    if(atWindow){
      this.camera.position.copyFrom(this.position.add(new Vector3(0,1.60,this.place==='cafe'?.8:0)));
      if(room)this.camera.position.z=Math.max(room.minZ+.18,Math.min(room.maxZ-.18,this.camera.position.z));
      this.camera.setTarget(this.camera.position.subtract(direction.scale(12)));
      for(const mesh of this.meshes)mesh.isVisible=false;
      for(const contact of this.contacts)contact.visibility=0;
      return;
    }
    let range=probe?this.distance:cached!.range;
    if(probe)for(const offset of [0,-.18,.18]){
      const ray=new Ray(this.focus.add(side.scale(offset)),direction,this.distance);
      const hit=pickCamera?pickCamera(ray):this.scene.pickWithRay(ray,mesh=>cameraCandidate(ray,mesh));
      if(hit?.hit)range=Math.min(range,Math.max(.24,hit.distance-.22));
    }
    if(room){
      for(const [origin,delta,low,high] of [[this.focus.x,direction.x,room.minX+.18,room.maxX-.18],[this.focus.z,direction.z,room.minZ+.18,room.maxZ-.18],[this.focus.y,direction.y,floorHeight(this.focus.z,this.focus.x)+.2,room.ceilingY-.2]]){
        if(Math.abs(delta)>.00001)range=Math.min(range,Math.max(0,((delta>0?high:low)-origin)/delta));
      }
    }
    if(probe)this.cameraProbe={position:this.position.clone(),yaw:this.yaw,pitch:this.pitch,distance:this.distance,count:occluders.size,shoulder,range};
    this.boom=range<this.boom?range:this.boom+(range-this.boom)*(1-Math.exp(-dt*6));
    this.camera.position.copyFrom(this.focus.add(direction.scale(this.boom)));
    this.camera.position.y=Math.max(this.camera.position.y,floorHeight(this.camera.position.z,this.camera.position.x)+.32);
    // Preserve the requested upward angle when the camera touches the ground.
    this.camera.setTarget(this.camera.position.subtract(direction.scale(8)));
    const close=this.camera.position.subtract(head).length()<(this.indoor?2.15:1.25)||(!this.indoor&&this.pitch<-.60);
    for(const mesh of this.meshes)mesh.isVisible=!close&&this.actorPresentation;
    if(this.avatarMotions){
      // A soft grounding contact complements real shadows; no vertical root shift.
      for(let i=0;i<this.contacts.length;i++){
        const foot=this.travelNodes.get(i?'RightFoot':'LeftFoot')?.getAbsolutePosition();
        const x=foot?.x??this.position.x+(i?-.09:.09),z=foot?.z??this.position.z;
        const ground=floorHeight(z,x),lift=foot?Math.max(0,foot.y-ground-.15):0;
        const slopeX=(floorHeight(z,x+.08)-floorHeight(z,x-.08))/.16,slopeZ=(floorHeight(z+.08,x)-floorHeight(z-.08,x))/.16;
        this.contacts[i].position.set(x,ground+.008,z);
        const normal=new Vector3(-slopeX,1,-slopeZ).normalize(),rotation=Quaternion.Identity();Quaternion.FromUnitVectorsToRef(Vector3.Up(),normal,rotation);this.contacts[i].rotationQuaternion=rotation;
        this.contacts[i].visibility=close||this.quality!=='high'||!this.actorPresentation?0:Math.max(0,.5-lift*3.5);
      }
    }
  }
  dispose(): void { if(this.disposed)return;this.disposed=true;for(const contact of this.contacts)contact.dispose();this.fill.dispose();this.winterClothing?.dispose();this.regionalGarmentMask?.dispose();this.avatarContainer?.dispose();this.root.dispose(false,true); }
}

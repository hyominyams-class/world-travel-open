import { FirstPersonClothing } from './FirstPersonClothing';
import { bareClothing } from './clothing';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { LifeState, HeldItem } from './state';
import { bookColors, umbrellaColors } from './state';

export type Gesture = 'water'|'book'|'photo'|'umbrella_open'|'umbrella_close'|'garment_wear'|'hood_adjust';
type Equipment = Pick<LifeState,'heldItem'|'umbrellaOpen'|'umbrellaColor'|'selectedBook'|'borrowedBook'|'waterUsed'|'clothing'>;
interface Pending { kind:Gesture; resolve:(completed:boolean)=>void }
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>{const x=clamp(n);return x*x*(3-2*x);};

/** A separate camera preserves hand proportions and prevents near-wall mesh clipping.
 * All visible hands are skinned anatomical geometry; the only live texture is the camera's LCD.
 */
export class FirstPersonView {
  readonly scene:Scene;
  readonly camera:UniversalCamera;
  private readonly presentation:TransformNode;
  private readonly sun:DirectionalLight;
  private readonly ambient:HemisphericLight;
  private readonly bounce:HemisphericLight;
  private readonly groups:Map<string,AnimationGroup>;
  private readonly nodes:Map<string,TransformNode>;
  private readonly canvas:HTMLCanvasElement;
  private readonly lcd:DynamicTexture;
  private readonly garments:FirstPersonClothing;
  private clothing=bareClothing();
  private gait=0;
  private motion=0;
  private readonly canopyMaterial:PBRMaterial|undefined;
  private readonly canopyStitchMaterial:PBRMaterial|undefined;
  private readonly bookMaterial:PBRMaterial|undefined;
  private activeGroup:AnimationGroup|null=null;
  private activeClip='';
  private shown:HeldItem='none';
  private requested:HeldItem='none';
  private requestedFromState:HeldItem='none';
  private phase:'idle'|'lowering'|'raising'='idle';
  private phaseTime=0;
  private clock=0;
  private clipTime=0;
  private clipDuration=0;
  private pending:Pending|null=null;
  private queued:Pending|null=null;
  private umbrellaOpen=false;
  private completedUmbrella: boolean | null = null;
  private dead=false;
  private wasPaused=false;
  private preview=false;
  private lastLcd=-1;
  private sway=new Vector3();
  private readonly motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
  private blend:{start:number;poses:Map<TransformNode,{position:Vector3;scale:Vector3;rotation:Quaternion}>}|null=null;

  private constructor(scene:Scene,camera:UniversalCamera,canvas:HTMLCanvasElement,groups:AnimationGroup[],nodes:TransformNode[],rootNodes:TransformNode[],sun:DirectionalLight,ambient:HemisphericLight) {
    this.scene=scene;this.camera=camera;this.canvas=canvas;this.sun=sun;this.ambient=ambient;
    this.bounce=scene.getLightByName('Viewmodel street bounce') as HemisphericLight;
    this.groups=new Map(groups.map(g=>[g.name,g]));this.nodes=new Map(nodes.map(n=>[n.name,n]));
    this.presentation=new TransformNode('First person presentation',scene);
    for(const node of rootNodes)node.parent=this.presentation;
    this.lcd=new DynamicTexture('Live camera view',{width:512,height:288},scene,false);
    this.lcd.wrapU=Texture.CLAMP_ADDRESSMODE;this.lcd.wrapV=Texture.CLAMP_ADDRESSMODE;
    this.canopyMaterial=scene.materials.find(m=>m.name==='UmbrellaFabric') as PBRMaterial|undefined;
    this.canopyStitchMaterial=scene.materials.find(m=>m.name==='UmbrellaStitch') as PBRMaterial|undefined;
    this.bookMaterial=scene.materials.find(m=>m.name==='BookCover') as PBRMaterial|undefined;
    const screen=scene.materials.find(m=>m.name==='CameraScreen');
    if(screen instanceof PBRMaterial){screen.albedoTexture=this.lcd;screen.emissiveTexture=this.lcd;screen.albedoColor=Color3.White();screen.emissiveColor=new Color3(.3,.3,.3);screen.metallic=0;screen.roughness=.22;}
    for(const g of groups)g.stop();
    this.garments=new FirstPersonClothing(scene);
    this.show('none',false);this.hold();
  }

  static async create(engine:Engine,canvas:HTMLCanvasElement):Promise<FirstPersonView> {
    const scene=new Scene(engine);scene.useRightHandedSystem=true;scene.autoClear=false;scene.autoClearDepthAndStencil=true;scene.clearColor=new Color4(0,0,0,0);scene.skipPointerMovePicking=true;
    try {
      const camera=new UniversalCamera('First person lens',Vector3.Zero(),scene);camera.setTarget(new Vector3(0,0,-1));camera.minZ=.015;camera.maxZ=4;camera.fov=.95;scene.activeCamera=camera;
      scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;scene.imageProcessingConfiguration.exposure=1.02;
      scene.environmentTexture=new CubeTexture('/assets/cityhall/environment/sky',scene,['_px.jpg','_py.jpg','_pz.jpg','_nx.jpg','_ny.jpg','_nz.jpg']);scene.environmentIntensity=.42;
      const ambient=new HemisphericLight('Viewmodel soft bounce',new Vector3(0,1,0),scene);ambient.intensity=.62;ambient.groundColor=new Color3(.28,.23,.21);
      const bounce=new HemisphericLight('Viewmodel street bounce',new Vector3(0,-.15,1),scene);bounce.intensity=.5;bounce.diffuse=new Color3(.84,.87,.88);bounce.groundColor=new Color3(.30,.30,.27);
      const sun=new DirectionalLight('Viewmodel daylight',new Vector3(.5,-.8,.2).normalize(),scene);sun.intensity=1.8;sun.shadowMinZ=.015;sun.shadowMaxZ=4;sun.autoCalcShadowZBounds=false;sun.orthoLeft=-1.2;sun.orthoRight=1.2;sun.orthoTop=1.2;sun.orthoBottom=-1.2;
      const shadows=new ShadowGenerator(1024,sun);shadows.usePercentageCloserFiltering=true;shadows.bias=.00003;shadows.normalBias=.0006;
      const container=await LoadAssetContainerAsync('/assets/first-person/first-person.glb',scene);container.addAllToScene();
      const required=['water_hold','water_use','book_hold','book_receive','camera_hold','camera_shutter','umbrella_hold','umbrella_open','umbrella_close','empty_hold','garment_wear','hood_adjust'];
      if(required.some(name=>!container.animationGroups.some(g=>g.name===name)))throw Error('First person animation clips missing');
      for(const mesh of container.meshes){mesh.isPickable=false;mesh.receiveShadows=true;if(mesh.getTotalVertices()>0)shadows.addShadowCaster(mesh,false);}
      for(const mesh of container.meshes){const targets=mesh.morphTargetManager;if(targets)for(let i=0;i<targets.numTargets;i++)if(targets.getTarget(i).name==='Folded')targets.getTarget(i).influence=.0001;}
      for(const mesh of container.meshes)if(mesh.material instanceof PBRMaterial){
        const m=mesh.material;m.maxSimultaneousLights=3;
        if(m.name==='Skin'){m.albedoColor=new Color3(.96,1.0,1.03);m.roughness=m.metallicTexture?1:.56;m.metallic=0;m.metallicF0Factor=.65;if(m.bumpTexture)m.bumpTexture.level=.85;}
        if(m.name==='Cotton'||m.name==='Cuff')m.roughness=.9;
        if(m.name==='Nails'){m.roughness=.32;m.metallic=0;}
      }
      const allNodes=[...container.transformNodes,...container.meshes];
      const roots=container.rootNodes.filter(n=>n instanceof TransformNode) as TransformNode[];
      // Set final garment maps and variants before the first shader compile. Replacing a
      // material while its parallel compile is pending can invalidate that program.
      const view=new FirstPersonView(scene,camera,canvas,container.animationGroups,allNodes,roots,sun,ambient);
      for(const skeleton of container.skeletons)skeleton.prepare();
      scene.render();
      // Continue compilation through normal render passes; inactive props must not block loading.
      return view;
    }catch(e){scene.dispose();throw e;}
  }

  private node(name:string):TransformNode|undefined{return this.nodes.get(name);}
  private show(item:HeldItem,using=false):void {
    this.shown=item;
    const visible:Record<string,boolean>={
      HandRig_R:!this.preview,HandRig_L:!this.preview&&(item==='none'||item==='book'||item==='camera'||using),
      WaterBottle:item==='water',WaterCap:item==='water',HeldBook:item==='book',HeldCamera:item==='camera',HeldUmbrella:item==='umbrella',
    };
    for(const [name,on] of Object.entries(visible))this.node(name)?.setEnabled(on);
  }

  private select(name:string):void {
    if(this.activeClip===name)return;
    if(this.activeGroup){
      const poses=new Map<TransformNode,{position:Vector3;scale:Vector3;rotation:Quaternion}>();
      for(const node of new Set(this.activeGroup.targetedAnimations.map(a=>a.target)))if(node instanceof TransformNode)poses.set(node,{position:node.position.clone(),scale:node.scaling.clone(),rotation:node.rotationQuaternion?.clone()??Quaternion.FromEulerVector(node.rotation)});
      this.blend={start:this.clock,poses};
    }
    this.activeGroup?.stop();const group=this.groups.get(name);if(!group)throw Error('Missing first person clip '+name);
    this.activeGroup=group;this.activeClip=name;group.start(false,1,group.from,group.to);group.pause();group.goToFrame(group.from);
    this.clipTime=0;this.clipDuration=Math.max(.016,(group.to-group.from)/60);
  }
  private hold():void {this.select(this.shown==='none'?'empty_hold':this.shown+'_hold');this.show(this.shown,false);}
  private request(item:HeldItem):void {
    this.requested=item;
    if(item===this.shown){if(this.phase==='lowering'){this.phase='raising';this.phaseTime=0;}return;}
    if(this.shown==='none'){this.show(item,false);this.hold();this.phase='raising';this.phaseTime=0;}
    else {this.phase='lowering';this.phaseTime=0;}
  }

  sync(equipment:Equipment,preview:boolean):void {
    if(this.dead)return;
    const item=preview?'none':equipment.heldItem;
    const previewChanged=this.preview!==preview;this.preview=preview;this.clothing=equipment.clothing;
    if(previewChanged)this.show(item,!!this.pending);
    if(preview)this.show('none',false);
    if(item!==this.requestedFromState){
      this.requestedFromState=item;
      if(this.pending||this.queued)this.cancelGesture();
      this.request(item);
    }
    const acknowledged = this.completedUmbrella === equipment.umbrellaOpen;
    const openChanged=this.umbrellaOpen!==equipment.umbrellaOpen;this.umbrellaOpen=equipment.umbrellaOpen;
    if (acknowledged) this.completedUmbrella = null;
    if(openChanged&&!acknowledged&&this.shown==='umbrella'&&this.phase==='idle'&&!this.pending){this.select(this.umbrellaOpen?'umbrella_open':'umbrella_close');this.show('umbrella',true);}
    if(this.canopyMaterial)this.canopyMaterial.albedoColor=Color3.FromHexString(umbrellaColors[equipment.umbrellaColor]).toLinearSpace();
    if(this.canopyStitchMaterial&&this.canopyMaterial)this.canopyStitchMaterial.albedoColor=this.canopyMaterial.albedoColor.scale(.72);
    if(this.bookMaterial)this.bookMaterial.albedoColor=Color3.FromHexString(bookColors[equipment.borrowedBook??equipment.selectedBook]);
  }

  gesture(kind:Gesture):Promise<boolean> {
    if(this.dead||this.pending||this.queued)return Promise.resolve(false);
    const item:HeldItem=kind==='garment_wear'||kind==='hood_adjust'?'none':kind==='photo'?'camera':kind.startsWith('umbrella_')?'umbrella':kind as HeldItem;
    return new Promise(resolve=>{
      const pending={kind,resolve};
      if(this.shown!==item||this.phase!=='idle'){this.queued=pending;this.request(item);}
      else this.begin(pending);
    });
  }
  private begin(pending:Pending):void {
    this.pending=pending;
    this.show(pending.kind==='garment_wear'||pending.kind==='hood_adjust'?'none':pending.kind==='photo'?'camera':pending.kind.startsWith('umbrella_')?'umbrella':pending.kind as HeldItem,true);
    this.select(pending.kind==='garment_wear'||pending.kind==='hood_adjust'?pending.kind:pending.kind==='photo'?'camera_shutter':pending.kind==='book'?'book_receive':pending.kind.startsWith('umbrella_')?pending.kind:'water_use');
  }
  cancelGesture():void {
    this.completedUmbrella=null;
    const pending=this.pending,queued=this.queued;this.pending=null;this.queued=null;pending?.resolve(false);queued?.resolve(false);
    if(!this.dead){this.hold();this.request(this.requestedFromState);}
  }

  lighting(direction:Vector3,color:Color3,sunIntensity:number,ambientIntensity:number,view:Matrix,yaw:number):void {
    if(this.dead)return;
    const local=Vector3.TransformNormal(direction,view).normalize();this.sun.direction.copyFrom(local);this.sun.position.copyFrom(new Vector3(0,-.15,-.6).subtract(local.scale(1.5)));
    this.bounce.intensity=Math.max(.08,Math.min(.65,ambientIntensity*.85));
    this.sun.diffuse.copyFrom(color);this.sun.intensity=Math.max(.16,Math.min(2.3,sunIntensity));this.ambient.intensity=Math.max(.30,Math.min(.72,ambientIntensity));this.scene.environmentIntensity=.26+Math.min(.25,ambientIntensity*.3);
    if(this.scene.environmentTexture instanceof CubeTexture)this.scene.environmentTexture.rotationY=-yaw;
  }

  render(dt:number,paused:boolean,moving=false,lookDelta=0,running=false):void {
    if(this.dead)return;
    if(paused&&!this.wasPaused)this.cancelGesture();this.wasPaused=paused;
    const elapsed=paused?0:Math.min(dt,.06);this.clock+=elapsed;
    const aspect=this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight);
    this.camera.fov=Math.min(1.55,2*Math.atan(Math.tan(.95/2)*Math.max(1,1.25/aspect)));
    if(this.phase!=='idle'){
      this.phaseTime+=elapsed;
      if(this.phase==='lowering'&&this.phaseTime>=.20){this.show(this.requested,false);this.hold();this.phase=this.requested==='none'?'idle':'raising';this.phaseTime=0;}
      else if(this.phase==='raising'&&this.phaseTime>=.32){this.phase='idle';this.phaseTime=0;}
    }
    if(this.phase==='idle'&&this.queued){const queued=this.queued;this.queued=null;this.begin(queued);}
    this.garments.update(this.clothing,this.camera.fov,aspect,this.preview);
    if(!this.preview&&this.activeGroup){
      this.clipTime+=elapsed;
      const timed=this.pending||this.activeClip==='umbrella_open'||this.activeClip==='umbrella_close';
      const normalized=timed?clamp(this.clipTime/this.clipDuration):(this.clipTime%this.clipDuration)/this.clipDuration;
      this.activeGroup.goToFrame(this.activeGroup.from+normalized*(this.activeGroup.to-this.activeGroup.from));
      if(this.blend){
        const weight=ease((this.clock-this.blend.start)/.16);
        for(const [node,pose] of this.blend.poses){node.position=Vector3.Lerp(pose.position,node.position,weight);node.scaling=Vector3.Lerp(pose.scale,node.scaling,weight);node.rotationQuaternion=Quaternion.Slerp(pose.rotation,node.rotationQuaternion??Quaternion.FromEulerVector(node.rotation),weight);}
        if(weight>=1)this.blend=null;
      }
      if(timed&&normalized>=1){const completed=this.pending;this.pending=null;if(completed?.kind.startsWith('umbrella_'))this.completedUmbrella=completed.kind==='umbrella_open';this.hold();completed?.resolve(true);if(completed&&this.preview)this.request('none');}
      if(this.shown==='umbrella'&&this.activeClip==='umbrella_hold'){
        const runner=this.node('UmbrellaRunner');if(runner)runner.position.y=(this.completedUmbrella ?? this.umbrellaOpen)?.48:.20;
      }
      if(this.shown==='umbrella'){
        const runner=this.node('UmbrellaRunner');const amount=clamp(((runner?.position.y??.20)-.20)/.28),folded=1-amount;
        const clothHeight=.44+.56*amount,shaftHeight=.38+.62*amount,poleTop=.11+.64*shaftHeight;
        const canopy=this.node('UmbrellaCanopy');if(canopy){canopy.scaling.y=clothHeight;canopy.position.y=poleTop-.105*clothHeight;}
        const shaft=this.node('Umbrella shaft');if(shaft){shaft.scaling.y=shaftHeight;shaft.position.y=.11+.32*shaftHeight;}
        for(const mesh of this.scene.meshes){
          if(mesh.name.startsWith('Umbrella rib'))mesh.setEnabled(amount>.15);
          const targets=mesh.morphTargetManager;if(targets)for(let i=0;i<targets.numTargets;i++)if(targets.getTarget(i).name==='Folded')targets.getTarget(i).influence=Math.max(.0001,folded);
        }
      }
      const lowering=this.phase==='lowering'?ease(this.phaseTime/.20):this.phase==='raising'?1-ease(this.phaseTime/.32):0;
      this.motion+=((moving&&!this.pending?1:0)-this.motion)*(1-Math.exp(-elapsed*7));
      this.gait+=elapsed*(running?9:6)*this.motion;
      const target=new Vector3(Math.max(-.009,Math.min(.009,-lookDelta*.8))+Math.sin(this.gait)*.004*this.motion,Math.sin(this.gait*2)*(running?.008:.004)*this.motion+Math.sin(this.clock*1.5)*.0018,0);
      // Empty hands alternate below the frame; held props remain attached to their grip.
      if(this.shown==='none'&&!this.pending){
        for(const [name,sign] of [['HandRig_R',1],['HandRig_L',-1]] as const){
          const hand=this.node(name);
          if(hand&&!this.motionPreference.matches){hand.position.y+=Math.sin(this.gait)*sign*(running?.038:.019)*this.motion;hand.position.z+=Math.cos(this.gait)*sign*.018*this.motion;}
        }
      }
      if(this.motionPreference.matches)target.setAll(0);
      Vector3.LerpToRef(this.sway,target,1-Math.exp(-elapsed*9),this.sway);
      const umbrellaFraming=this.shown==='umbrella';
      this.presentation.rotation.z=umbrellaFraming?-.065:0;
      this.presentation.position.set(this.sway.x-(umbrellaFraming?.09:0),this.sway.y-lowering*.38+(umbrellaFraming?.19:0),umbrellaFraming?.22:0);
      if(this.shown==='camera'&&this.clock-this.lastLcd>.15){
        this.lastLcd=this.clock;const ctx=this.lcd.getContext();ctx.drawImage(this.canvas,0,0,512,288);this.lcd.update(false);
      }
      this.scene.render();
    }
  }

  get restrictMovement():boolean {return !!this.pending||!!this.queued;}
  getDebug(){return {held:this.shown,requested:this.requestedFromState,clip:this.activeClip,time:this.clipTime,phase:this.phase,pending:!!this.pending,clothing:{...this.clothing},bones:this.scene.skeletons.reduce((n,s)=>n+s.bones.length,0)};}
  dispose():void {if(this.dead)return;this.dead=true;this.cancelGesture();this.activeGroup?.stop();this.scene.dispose();}
}

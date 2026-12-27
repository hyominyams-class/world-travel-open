import type {ThirdPersonPlayer} from '../../life/ThirdPersonPlayer';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {makePortion} from './portions';
import {servingAsset} from './assets';
import type {Scene} from '@babylonjs/core/scene';
import type {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {ServingView} from './presentation';

const ease=(t:number)=>{t=Math.max(0,Math.min(t,1));return t*t*(3-2*t);};
/** The serving shares the live scene, its lights and the existing first-person camera. */
export class ServingProp {
 private pack?:AssetContainer;
 private bitten?:AssetContainer;
 private board?:TransformNode;
 private boardMaterials:StandardMaterial[]=[];
 private morsel?:TransformNode;
 private detached?:TransformNode;
 private looseBeans?:TransformNode;
 private foodOnSpoon?:TransformNode;
 private root:TransformNode;
 private turntable:TransformNode;
 private spoon?:TransformNode;
 private utensil?:StandardMaterial;
 private dead=false;
 private elapsed=0;
 private consumed=false;
 private finished=false;
 private returnTime=0;
 private ready=false;
 needsPlayRate(view:ServingView){
  return !this.dead&&(view.clearing||!this.finished&&(!this.ready||view.eating));
 }
 private stillAngle?:number;
 private lastFocus?:ServingView['focus'];
 private lastAspect=0;
 private bitePoint=new Vector3();
 private handPoint=new Vector3();
 private contactOffset(view:ServingView){
  const {food,style}=view.item;
  if(this.detached)return style==='share'?new Vector3(-.014,.008,0):Vector3.Zero();
  if(this.spoon)return new Vector3(0,.008,0);
  if(this.morsel){
   const mesh=this.pack?.meshes.find(m=>m.name==='portion');
   if(mesh)return mesh.getBoundingInfo().boundingBox.center.clone();
  }
  if(style==='sip'){
   if(food==='tea'||food==='bandung')return new Vector3(.015,.19,-.012);
   if(food==='eg_water')return new Vector3(0,.185,.014);
   if(food==='rw_water')return new Vector3(0,.116,.038);
   return new Vector3(0,.094,.043);
  }
  if(food==='kr_hotteok')return new Vector3(0,.014,-.061);
  return new Vector3(0,.018,.047);
 }
 constructor(private scene:Scene,private camera:UniversalCamera,private player:ThirdPersonPlayer,readonly token:number,view:ServingView){
  this.root=new TransformNode('Tasting',scene);
  this.root.parent=camera;
  this.turntable=new TransformNode('Tasting rotation',scene);
  this.turntable.parent=this.root;
  this.root.setEnabled(false);
  void this.load(view);
 }
 private async model(url:string,length:number,bitten=false){
  const pack=await LoadAssetContainerAsync(url,this.scene);
  if(this.dead||this.scene.isDisposed){pack.dispose();return;}
  if(bitten)this.bitten=pack;else this.pack=pack;
  pack.addAllToScene();
  const base=pack.meshes[0];
  if(length){
   const bounds=base.getHierarchyBoundingVectors(true);
   const size=bounds.max.subtract(bounds.min);
   const scale=length/Math.max(size.x,size.y,size.z);
   base.scaling.scaleInPlace(scale);
   base.position.set(-(bounds.min.x+size.x/2)*scale,-bounds.min.y*scale,-(bounds.min.z+size.z/2)*scale);
  }
  base.parent=this.turntable;
  base.setEnabled(!bitten);
  for(const m of pack.meshes){
   m.isPickable=false;m.renderingGroupId=3;
   if(m.name==='inside'||/LOD[12]$/.test(m.name))m.setEnabled(false);
  }
  return pack;
 }
 private material(label:string,color:string){
  const m=new StandardMaterial(label,this.scene);
  m.diffuseColor=Color3.FromHexString(color);
  m.emissiveColor=m.diffuseColor.scale(.14);
  m.specularColor.set(.035,.035,.035);
  this.boardMaterials.push(m);
  return m;
 }
 private makeBoard(view:ServingView){
  this.board=new TransformNode('Tasting stand',this.scene);
  this.board.parent=this.camera;
  const radius=view.item.style==='sip' ? .089 : .146;
  const surface=this.material('Serving tray','#985f33');
  const edge=this.material('Serving tray edge','#dfa660');
  const shadow=this.material('Contact','#593a24');
  for(const [name,r,h,y,mat] of [
   ['Base',radius,.011,-.010,surface],['Lip',radius+.001,.002,-.005,edge],
   ['Top',radius-.007,.003,-.003,surface],['Shade',radius*.64,.001,-.001,shadow],
  ] as const){
   const m=MeshBuilder.CreateCylinder(name,{diameter:r*2,height:h,tessellation:48},this.scene);
   m.parent=this.board;m.position.y=y;m.material=mat;m.isPickable=false;m.renderingGroupId=3;
  }
 }
 private async load(view:ServingView){
  const {style}=view.item;
  try{
   const model=servingAsset(view.item);
   if(!await this.model(model.url,model.length))return;
   if(model.bitten&&!await this.model(model.bitten,model.length*.9,true))return;
   for(const asset of [this.pack,this.bitten]){
    if(!asset)continue;
    for(const mat of asset.materials)if(mat instanceof PBRMaterial){
     // Brighten close-ups in evening locations without adding a light to the whole street.
     mat.directIntensity=view.item.stop==='kr_truck'||view.item.stop.startsWith('ru_')?2.4:1.2;
     mat.environmentIntensity=1.1;
    }
   }
   if(style!=='bag')this.makeBoard(view);
   const saucer=this.pack?.meshes.find(m=>m.name==='saucer');
   if(saucer&&this.board){saucer.parent=this.board;saucer.position.y=.004;}
   if(style==='piece')this.morsel=this.pack?.meshes.find(m=>m.name==='portion');
   if(style==='piece'&&!this.morsel||style==='share'){
    const material=this.material('Serving portion','#ffffff');
    material.emissiveColor.set(.018,.009,.002);
    material.backFaceCulling=false;
    this.detached=makePortion(this.turntable,material,view.item.food==='eg_dates');
    if(style==='share'){
     const beans=MeshBuilder.CreateSphere('Ful on baladi',{diameterX:.034,diameterY:.012,diameterZ:.033,segments:9},this.scene);
     beans.parent=this.detached;beans.position.set(-.012,.009,0);
     beans.material=this.material('Ful','#8b4e2e');beans.isPickable=false;beans.renderingGroupId=3;
     this.looseBeans=beans;
    }
   }
   if(style==='spoon'){
    this.spoon=new TransformNode('Tasting spoon',this.scene);
    this.spoon.parent=this.root;
    this.utensil=new StandardMaterial('Brushed steel',this.scene);
    this.utensil.diffuseColor=Color3.FromHexString('#c7d5d7');
    const scoop=MeshBuilder.CreateSphere('Scoop',{diameterX:.052,diameterY:.009,diameterZ:.038,segments:10},this.scene);
    const handle=MeshBuilder.CreateBox('Spoon handle',{width:.14,height:.004,depth:.012},this.scene);
    handle.position.set(.085,.022,0);handle.rotation.z=.25;
    const bite=MeshBuilder.CreateSphere('Spoonful',{diameterX:.035,diameterY:.015,diameterZ:.027,segments:8},this.scene);
    const filling:Record<string,string>={sg_laksa:'#ef9830',rw_isombe:'#52622e',ru_cream:'#ffe4d8',eg_koshary:'#bc5924',ru_salamaat:'#e7aa52'};
    bite.material=this.material('Spoonful',filling[view.item.food]??'#eacc89');
    bite.parent=this.spoon;bite.position.y=.009;bite.renderingGroupId=3;bite.isPickable=false;
    this.foodOnSpoon=bite;
    for(const m of [scoop,handle]){m.parent=this.spoon;m.material=this.utensil;m.isPickable=false;m.renderingGroupId=3;}
   }
   this.bitePoint=this.contactOffset(view);
   this.handPoint=this.morsel?this.bitePoint.add(new Vector3(.012,0,.005)):this.detached?new Vector3(.021,.003,0):this.spoon?new Vector3(.133,.035,0):style==='sip'?new Vector3(.042,.043,0):new Vector3(.035,0,.027);
   this.update(view,0);
   this.root.setEnabled(true);
   // Existing geometry can be active before the PBR shader has compiled.
   await Promise.all(this.root.getChildMeshes().filter(m=>m.isEnabled()&&m.material).map(m=>m.material!.forceCompilationAsync(m)));
   if(this.dead||this.scene.isDisposed)return;
   this.ready=true;
   view.report(this.token,'ready');
  }catch{
   if(!this.dead){this.dispose();view.report(this.token,'failed');}
  }
 }
 update(view:ServingView,dt:number){
  if(!this.pack||this.dead)return;
  if(this.finished){
   if(view.clearing&&this.returnTime<1){
    const previous=this.returnTime;
    this.returnTime=Math.min(1,previous+Math.min(.1,dt)/.42);
    const delta=ease(this.returnTime)-ease(previous);
    for(const node of [this.root,this.board]){
     if(!node)continue;
     node.position.z-=.24*delta;
     node.position.y-=.44*delta;
    }
    if(this.returnTime===1)view.report(this.token,'cleared');
   }
   return;
  }
  // Nothing moves while the menu is waiting for input. Parent world matrices follow the camera.
  const engine=this.scene.getEngine();
  const w=engine.getAspectRatio(this.camera);
  if(this.ready&&!view.eating&&!this.player.firstPersonHandsShown&&this.lastFocus===view.focus&&this.stillAngle===view.angle&&this.lastAspect===w)return;
  if(this.ready){this.lastFocus=view.focus;this.stillAngle=view.angle;this.lastAspect=w;}
  const {food,style}=view.item,sip=style==='sip',bag=style==='bag';
  if(view.eating)this.elapsed+=Math.min(.1,dt);
  const t=Math.min(1,this.elapsed/(view.reduced ? .35 : 2.1));
  const lift=(style==='share'?ease((t-.31)/.29):ease((t-.15)/.45))-ease((t-.7)/.3);
  const reach=view.reduced?0:lift;

  const distance=(food==='eg_water'? .54 : sip? .41 : bag? .34 : .51)
   *Math.max(1,.85/w,Math.min(1.42,450/this.scene.getEngine().getRenderingCanvas()!.clientHeight));
  // Fit previews in camera space. Moving a tray far away to fit a short display
  // would put the utensil beyond the shoulder's reach. Keep the projection intact.
  const previewScale=Math.min(1,.36/distance);
  this.root.scaling.setAll(previewScale);
  const centreY=food==='eg_water' ? -.088 : sip ? -.055 : bag ? .008 : -.029;
  this.root.position.set(0,centreY*previewScale,-distance*previewScale);
  const angle=Math.atan2(Math.sin(view.angle),Math.cos(view.angle))*(1-ease(t*4));
  this.root.rotation.set(sip? .23 : bag? 1.12 : food==='kr_gimbap'? .78 : .51,0,0);
  this.turntable.rotation.y=angle+(food==='kr_hotteok'?Math.PI:0);
  if(this.board){
   this.board.scaling.copyFrom(this.root.scaling);
   this.board.position.copyFrom(this.root.position);
   this.board.rotation.copyFrom(this.root.rotation);
   if(sip&&['rw_tea','rw_coffee','kr_omija','ru_warm_water'].includes(food))this.root.position.y+=.004*previewScale;
  }
  if(food==='kr_hotteok'){
   this.root.rotation.x+=1.1*ease((t-.76)/.24);
  }
  if(this.spoon)this.spoon.setEnabled(!view.focus);
  if(this.board)this.board.setEnabled(!view.focus);
  if(view.focus&&!view.eating){
   const {x,y,height,distance}=view.focus;
   this.root.rotation.set(Math.PI/2,0,0);
   this.turntable.rotation.y=0;
   this.root.scaling.setAll(1);
   this.root.position.set(-x,-y,-height-distance*Math.max(1,.75/w));
   this.player.tastingGrip=undefined;
   this.player.setFirstPersonHands(false,false);
   return;
  }
  const held=this.detached??this.spoon??this.morsel??this.root;
  if(this.detached){
   if(style==='share'){
    // Start on the edge of the tray, clear the lip, dip once and lift.
    const over=ease(t/.18),dip=ease((t-.18)/.08)-ease((t-.26)/.09);
    this.detached.position.set(.061-.04*over,.013+.079*over-.024*dip,.098-.082*over);
    this.detached.rotation.z=.26*over;
    this.looseBeans?.setEnabled(t>=.25&&t<.6);
   }else{
    const date=food==='eg_dates';
    this.detached.position.set(date?.012:.021,date?.015:.009,date?.069:.101);
   }
  }else if(this.spoon){
   const low=['rw_ugali','rw_potato_beans','sg_chicken'].includes(food);
   const dip=ease(t/.21)-ease((t-.21)/.16);
   this.spoon.position.set(.04-.04*ease(t/.25)+.04*ease((t-.8)/.2),(low ? .052 : .084)-.025*dip,.031);
   this.foodOnSpoon?.setEnabled(t>.2&&t<.6);
  }else if(this.morsel)this.morsel.position.setAll(0);
  else if(reach){
   const straw=food==='tea'||food==='bandung';
   this.root.rotation.x+=reach*(sip?(straw?-.2:.87):-.6);
  }
  if(!this.ready)return;
  // Move just the detachable portion, utensil or cup. Keep the plate on the board.
  const mouth=this.player.mouthPosition();
  const contact=Vector3.TransformCoordinates(this.bitePoint,held.computeWorldMatrix(true));
  if(reach>0){
   const inverse=held.parent!.getWorldMatrix().clone().invert();
   const delta=mouth.subtract(contact).scale(reach);
   delta.y+=.048*Math.sin(reach*Math.PI);
   held.position.addInPlace(Vector3.TransformNormal(delta,inverse));
  }
  const matrix=held.computeWorldMatrix(true);
  if(view.eating||this.player.firstPersonHandsShown){
   this.player.tastingGrip=Vector3.TransformCoordinates(this.handPoint,matrix);
   if(this.player.firstPersonHandsShown)this.player.setFirstPersonHands(false,true);
  }
  if(!this.consumed&&t>=.6){
   const error=Vector3.Distance(Vector3.TransformCoordinates(this.bitePoint,matrix),mouth);
   if(!view.reduced&&(!Number.isFinite(error)||error>.015)){
    this.dispose();view.report(this.token,'failed');return;
   }
   this.consumed=true;
   if(this.bitten){this.pack.meshes[0].setEnabled(false);this.bitten.meshes[0].setEnabled(true);}
   this.detached?.setEnabled(false);
   for(const m of this.pack.meshes){
    if(m.name==='inside')m.setEnabled(true);
    if(m.name==='portion')m.setEnabled(false);
    if(m.name==='liquid'){m.scaling.y=.54;m.position.y=.005;}
   }
   view.report(this.token,'consumed');
  }
  if(t===1){this.player.tastingGrip=undefined;this.player.setFirstPersonHands(false,false);this.finished=true;view.report(this.token,'finished');}
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;this.player.tastingGrip=undefined;this.player.setFirstPersonHands(false,false);
  this.bitten?.dispose();this.pack?.dispose();
  this.board?.dispose();this.root.dispose();
  for(const m of this.boardMaterials)m.dispose();
  this.utensil?.dispose();
 }
}

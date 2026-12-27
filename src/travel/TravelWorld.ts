import {alignStallColliders} from './layout';
import {FirstPersonGaze} from './firstPersonGaze';
import {PedestrianSignals} from './PedestrianSignals';
import {perfFlag} from '../life/perfFlags';
import {SightGrid,type SightRegion} from './sightGrid';
import {countryDefinitions} from './countries';
import {stepInteractionRadius} from './interactionRegion';
import {nearbyBench,plazaBenches} from './benchRest';
import {actionShot,DUSK_END_MINUTE} from './actionCamera';
import {scenicActionSeconds,scenicActionShot,ScenicCamera,sitMotionSeconds} from './scenicCamera';
import { motionId } from './singapore/motion';
import { sgFurniture, sgBench, singaporeSteps } from './singapore/story';
import { hubSteps, koreaSteps } from './story';
import { activeProgress } from './state';
import {bookTablePosition,bookSupportOffsets,bookRestHeight} from './bookPlacement';
import '@babylonjs/core/Rendering/outlineRenderer';
import {stepPlayer} from '../life/playerMovement';
import {vitalitySpeed} from './comfort';
import { Ray } from '@babylonjs/core/Culling/ray';
import type { ContactTargets } from '../life/contactIK';
import { bookReachLean,contactPhase,liftPath,pickPath,placePath,smoothStep } from './objectMotion';
import { AuthoredUmbrella } from './AuthoredUmbrella';
import { umbrellaMotion,UMBRELLA_OPEN_SECONDS } from '../life/umbrellaMotion';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { crossingStart,crossingEnd,pedestrianGreen,crossingTrafficStop } from './crossing';
import { ServiceActors } from './ServiceActors';
import {travelCameraBlockers} from './cameraBlockers';
import {cafeStanding,cafeSeat,namsanSeat,namsanStanding} from './cafeContact';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { ThirdPersonPlayer } from '../life/ThirdPersonPlayer';
import { groundHeight, findRoute, invalidateNavigation, type NavWorld } from '../life/navigation';
import type { Place } from '../life/state';
import type { GraphicsQuality } from '../life/graphicsQuality';
import { currentStep, handItem, atStep, canAct, canToggleUmbrella, isInHomeBed,type TravelState } from './state';
import type { TravelSceneBridge, TravelRequest } from './sceneContract';
import type { Locale,MessageKey } from '../i18n';
import { createReadableSign } from '../life/readableSign';
import { translate } from '../i18n';
import {HOME_BED_APPROACH,HOME_BED_POSE,isNearHomeBed} from './homeBed';
import {travelActionSound,travelSoundPhase} from './audioEvents';
import {dressingView} from './dressingView';

/** Top of the store checkout counter built by tools/blender/build_convenience_v2.py (centre 1.025, 0.065 thick). */
const SHOP_COUNTER_TOP=1.0575;
/** Where the folded umbrella lies on the counter: its canopy (radius 0.08) rests on the 8 mm mat. */
const SHOP_COUNTER_UMBRELLA=[2.20,SHOP_COUNTER_TOP+.008+.081,3.07] as const;
const packagingServicePlaces=new Set([...koreaSteps,...singaporeSteps].filter(step=>step.kind==='card').map(step=>step.place));

/** Scene-owned props. Item identity is stable across all placements within a scene. */
/** Drop Babylon's per-vertex pick points (`Geometry._positionsCache`). A later native pick on
 * the same mesh builds them again; nothing else reads them. */
function releasePickPoints(meshes:readonly AbstractMesh[]):void{
 for(const mesh of meshes){
  const source=(mesh as AbstractMesh&{sourceMesh?:Mesh}).sourceMesh??mesh as Mesh;
  const geometry=source.geometry as unknown as {_positions:unknown;_positionsCache?:unknown[]}|null|undefined;
  if(geometry?._positionsCache?.length){geometry._positions=null;geometry._positionsCache.length=0;}
 }
}

export class TravelWorld {
 private anchors={book:new Vector3(0,.978,-3.55),bookTable:new Vector3(...bookTablePosition),coffeePickup:new Vector3(1.77,1.10,-1.7),coffeeTable:new Vector3(-3.29,1.018,-1.25),coffeeReturn:new Vector3(2.70,.92,3.15)};
 private worldMeshSet:Set<AbstractMesh>;
 private sight?:SightGrid;private sightBuild?:Promise<void>;
 private serviceCompletedNonce=-1;
 private bookTableSupported=false;
 private roots:TransformNode[]=[];private mats:StandardMaterial[]=[];
 private packagingArt:{material:StandardMaterial;panel:number}[]=[];
 private packagingReady=false;
 // Country-only props are absent in the library. Its animation callback only handles the book.
 private book:TransformNode;private cup!:TransformNode;private water!:TransformNode;private hotDrink!:TransformNode;private umbrella!:TransformNode;private umbrellaModel!:AuthoredUmbrella;private snack!:TransformNode;private card!:TransformNode;
 private bookHinge:TransformNode;private waterStream!:Mesh;private coffeeLiquid!:Mesh;private waterLiquid!:Mesh;private bite!:Mesh;private marker:Mesh;
 private request?:TravelRequest;private actionTime=0;private completedNonce=-1;private alignFrom=new Vector3();private alignTime=0;private approach:number[][]=[];private approachStalled=0;private effectSent=false;private focused?:AbstractMesh;private focusId:string|null=null;private effectClock=0;private steam:Mesh[]=[];private breath:Mesh[]=[];
 private bridge?:TravelSceneBridge;private paused=false;private signal?:PedestrianSignals;private loc:Locale='ko';
 private cameraShot?:string;private cameraBlendPosition?:Vector3;private cameraBlendTarget?:Vector3;private baseFov=.82;private cameraBlendFov?:number;
 private actionOrigin?:{position:Vector3;yaw:number};private presentationNonce?:number;
 private scenicCamera:ScenicCamera;
 setBaseFov(fov:number){this.baseFov=fov;}
 get cameraLocked(){return !!this.request||this.scenicCamera.active;}
 private reduceCameraMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 private firstPersonGaze?:FirstPersonGaze;
 private singaporeSnackVisibleOffset?:Vector3;
 private signs:{root:Mesh;texture:DynamicTexture;key:MessageKey|'travel.snackShop'|'travel.warmRest'|'travel.country.kr'|'travel.water.label'|'travel.umbrella.label'|'travel.water.return';transparent?:boolean}[]=[];
 private containers:{dispose():void}[]=[];
 private archiveAssets:Promise<void>[]=[];
 private bittenPastry!:TransformNode;private serviceLight?:PointLight;private shopProps:AbstractMesh[]=[];private shopPropLight?:HemisphericLight;private detailedSnack?:TransformNode;private bittenSnack?:TransformNode;private truckFallback?:TransformNode;private pastryTail?:Mesh;private dead=false;private actors?:ServiceActors;
 readonly ready:Promise<void>;
 constructor(private scene:Scene,private player:ThirdPersonPlayer,private world:NavWorld,private place:Place,private camera:UniversalCamera,private worldMeshes:AbstractMesh[],private registerBlockers:(meshes:AbstractMesh[])=>void,initialQuality:GraphicsQuality,initialTravel:TravelState) {
  this.scenicCamera=new ScenicCamera(camera);
  this.worldMeshSet=new Set(worldMeshes);
  this.ready=ServiceActors.create(scene,place,initialQuality).then(actors=>{if(this.dead)actors.dispose();else this.actors=actors;});
  const mat=(name:string,color:string)=>{const m=new StandardMaterial('Travel '+name,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor.set(.12,.12,.12);m.maxSimultaneousLights=4;m.emissiveColor.set(.035,.035,.035);this.mats.push(m);return m;};
  const wood=mat('oak','#9a7857'),teal=mat('teal','#234d4a'),gold=mat('brass','#bf9a55'),paper=mat('paper','#e9dfc8'),dark=mat('metal','#29383b'),coffee=mat('peach rooibos iced tea','#b87932'),broth=mat('hot broth','#b96b31'),watermat=mat('water','#8cbdc2');
  const glass=mat('cup','#d1e1dd');glass.alpha=.42;glass.backFaceCulling=false;
  const root=(name:string)=>{const n=new TransformNode('Travel '+name,scene);this.roots.push(n);return n;};
  const box=(name:string,size:number[],pos:number[],m:StandardMaterial,parent?:TransformNode)=>{const v=MeshBuilder.CreateBox('Travel '+name,{width:size[0],height:size[1],depth:size[2]},scene);v.position.copyFromFloats(pos[0],pos[1],pos[2]);v.material=m;v.parent=parent??null;v.isPickable=false;v.receiveShadows=true;return v;};
  const cyl=(name:string,height:number,diameter:number,pos:number[],m:StandardMaterial,parent:TransformNode)=>{const v=MeshBuilder.CreateCylinder('Travel '+name,{height,diameter,tessellation:24},scene);v.position.copyFromFloats(pos[0],pos[1],pos[2]);v.material=m;v.parent=parent;v.isPickable=false;return v;};
  this.book=root('travel book');this.bookHinge=new TransformNode('Travel book hinge',scene);this.bookHinge.parent=this.book;this.bookHinge.position.x=-.1175;box('book pages',[.22,.04,.3],[0,0,0],paper,this.book);box('book cover',[.235,.008,.315],[.1175,.024,0],teal,this.bookHinge);box('book back',[.235,.008,.315],[0,-.024,0],teal,this.book);
  // The hub book can only be on a shelf, table, or in hand in the library.
  if(place==='library'){
   const jacket=mat('jacket','#ffffff');jacket.diffuseTexture=new Texture('/assets/travel/world-book.svg',scene,false,false);(jacket.diffuseTexture as Texture).uScale=.45;(jacket.diffuseTexture as Texture).uOffset=.55;
   const bookArt=MeshBuilder.CreatePlane('Travel book artwork',{width:.228,height:.303},scene);bookArt.rotation.x=Math.PI/2;bookArt.position.set(.1175,.029,0);bookArt.parent=this.bookHinge;bookArt.material=jacket;bookArt.isPickable=false;
   const bindingFace=(name:string,points:number[],u0:number,u1:number)=>{const mesh=new Mesh(name,scene),data=new VertexData();data.positions=points;data.indices=[0,1,2,0,2,3];data.uvs=[u0,1,u1,1,u1,0,u0,0];data.normals=[];VertexData.ComputeNormals(points,data.indices,data.normals);data.applyToMesh(mesh);const material=mat(name,'#ffffff');material.backFaceCulling=false;material.diffuseTexture=new Texture('/assets/travel/world-book.svg',scene,false,false);mesh.material=material;mesh.parent=this.book;mesh.isPickable=false;};
   bindingFace('Travel book back art',[-.114,-.029,.151,.114,-.029,.151,.114,-.029,-.151,-.114,-.029,-.151],0,.45);
   bindingFace('Travel book spine art',[-.122,-.028,.152,-.122,.028,.152,-.122,.028,-.152,-.122,-.028,-.152],.455,.535);
   const bookTitle=MeshBuilder.CreatePlane('Travel localized book title',{width:.18,height:.036},scene);bookTitle.rotation.x=Math.PI/2;bookTitle.position.set(.1175,.0305,-.09);bookTitle.parent=this.bookHinge;bookTitle.isPickable=false;
   const titleTexture=new DynamicTexture('Travel book title',{width:1024,height:192},scene,false);titleTexture.hasAlpha=true;const titleMaterial=mat('book lettering','#ffffff');titleMaterial.diffuseTexture=titleTexture;titleMaterial.useAlphaFromDiffuseTexture=true;titleMaterial.disableLighting=true;titleMaterial.emissiveColor.set(1,1,1);bookTitle.material=titleMaterial;this.signs.push({root:bookTitle,texture:titleTexture,key:'travel.marker.book',transparent:true});this.drawSigns();
  }
  if(place!=='library'){
   if(place==='sg_kampong'){this.anchors.coffeePickup=Vector3.FromArray([...sgFurniture.pickup]);this.anchors.coffeeTable=Vector3.FromArray([...sgFurniture.table]);this.anchors.coffeeReturn=Vector3.FromArray([...sgFurniture.table]);coffee.diffuseColor=Color3.FromHexString('#d5698d');coffee.specularColor.set(.02,.02,.02);glass.alpha=.17;glass.backFaceCulling=true;}
   const makeCup=(name:string)=>{const r=root(name);const shell=MeshBuilder.CreateCylinder('Travel '+name+' shell',{height:.15,diameterTop:.085,diameterBottom:.062,tessellation:32},scene);shell.material=glass;shell.parent=r;shell.position.y=.075;shell.isPickable=false;return r;};
   this.cup=makeCup(place==='sg_kampong'?'iced bandung':'peach iced tea');this.coffeeLiquid=cyl('iced tea liquid',.11,.068,[0,.065,0],coffee,this.cup);cyl('lid',.006,.088,[0,.153,0],place==='sg_kampong'?glass:paper,this.cup);const straw=cyl('straw',.145,.005,[.019,.193,0],dark,this.cup);straw.rotation.z=-.13;
   if(place==='sg_kampong'){
    const milk=new PBRMaterial('Singapore rose milk',scene);milk.albedoColor=Color3.FromHexString('#ed91b0').toLinearSpace();milk.metallic=0;milk.roughness=.68;milk.emissiveColor.set(.045,.015,.023);milk.maxSimultaneousLights=4;this.coffeeLiquid.material=milk;this.containers.push(milk);
    const rim=mat('bandung clear rim','#e8efed');rim.alpha=.40;rim.specularColor.set(.10,.10,.10);
    for(const [y,diameter] of [[.003,.063],[.151,.086]]){const ring=MeshBuilder.CreateTorus('Bandung cup rim',{diameter,thickness:.002,tessellation:32},scene);ring.position.y=y;ring.parent=this.cup;ring.material=rim;ring.isPickable=false;}
   }
   if(place!=='sg_kampong'){
    const sleeveMat=mat('cup sleeve art','#ffffff');
    this.packagingArt.push({material:sleeveMat,panel:0});
    cyl('illustrated cup sleeve',.035,.082,[0,.042,0],sleeveMat,this.cup);
   }
   for(let i=0;i<4;i++)box('ice',[.023,.02,.026],[(i%2-.5)*.032,.129,(Math.floor(i/2)-.5)*.032],glass,this.cup);
   this.waterStream=cyl('water stream',.145,.009,[-2.82,1.0575,3.2],watermat,root('water effects'));this.waterStream.setEnabled(false);
   this.water=makeCup('water cup');this.waterLiquid=cyl('water liquid',.105,.064,[0,.061,0],watermat,this.water);
   this.hotDrink=makeCup('hot broth cup');cyl('hot broth',.105,.064,[0,.061,0],broth,this.hotDrink);cyl('hot cup sleeve',.055,.082,[0,.06,0],teal,this.hotDrink);
   this.umbrella=root('umbrella');
   this.umbrellaModel=new AuthoredUmbrella(this.umbrella,scene,dark,mat('umbrella fabric','#70836a'));
   const bagArt=mat('bag art','#ffffff');this.packagingArt.push({material:bagArt,panel:1});
   this.snack=root(place==='sg_kampong'?'curry puff':'bungeoppang');box('snack bag',[.12,.13,.055],[0,.015,0],bagArt,this.snack);
   const bread=mat('baked pastry','#bc743c');this.bite=MeshBuilder.CreateSphere('Travel fish pastry',{diameter:1,segments:16},scene);this.bite.scaling.set(.085,.05,.15);this.bite.position.y=.115;this.bite.material=bread;this.bite.parent=this.snack;this.bite.isPickable=false;
   const tail=box('pastry tail',[.10,.027,.05],[0,.11,.084],bread,this.snack);tail.rotation.y=.3;this.pastryTail=tail;
   this.bittenPastry=new TransformNode(place==='sg_kampong'?'Travel bitten curry puff fallback':'Travel bitten bungeoppang',scene);this.bittenPastry.parent=this.snack;
   const half=MeshBuilder.CreateSphere('Travel pastry after a bite',{diameter:1,segments:16},scene);half.scaling.set(.085,.05,.075);half.position.set(0,.115,.036);half.parent=this.bittenPastry;half.material=bread;half.isPickable=false;
   const filling=box('sweet red bean filling',[.060,.032,.006],[0,.115,-.002],mat(place==='sg_kampong'?'curried potato':'red bean paste',place==='sg_kampong'?'#b48a36':'#683a35'),this.bittenPastry);filling.rotation.x=.12;this.bittenPastry.setEnabled(false);if(place==='sg_kampong'){tail.setEnabled(false);this.bite.scaling.set(.12,.08,.055);this.snack.getChildMeshes().filter(m=>m.name.includes('snack bag')).forEach(m=>m.setEnabled(false));}

   const cardArt=mat('card art','#ffffff');this.packagingArt.push({material:cardArt,panel:2});
   this.card=root('travel card');box('card',[.085,.002,.054],[0,0,0],cardArt,this.card);box('card chip',[.016,.003,.014],[-.022,.002,0],gold,this.card);
   const initialHeld=handItem(initialTravel);
   if(packagingServicePlaces.has(place)||initialHeld==='coffee'||initialHeld==='snack')this.preparePackagingArt();
  }
  this.marker=MeshBuilder.CreateTorus('Travel destination',{diameter:.62,thickness:.023,tessellation:40},scene);const markerMat=mat('destination','#e9c676');markerMat.emissiveColor=Color3.FromHexString('#b28a38');this.marker.material=markerMat;this.marker.isPickable=false;
  const station=(name:string,x:number,z:number,w=.5)=>{const y=groundHeight(world,z,x);const n=root(name);n.position.set(x,y,z);box(name+' base',[w,.78,.38],[0,.39,0],wood,n);box(name+' surface',[w+.05,.04,.42],[0,.80,0],teal,n);return n;};
  if(place==='library'){
   const secondBook=root('Singapore shelf book');box('Singapore pages',[.21,.045,.29],[.6,.97,-3.55],paper,secondBook);const secondArt=mat('Singapore shelf cover','#ffffff');secondArt.diffuseTexture=new Texture('/assets/travel/singapore-book.webp',scene,false,false);(secondArt.diffuseTexture as Texture).uScale=.45;(secondArt.diffuseTexture as Texture).uOffset=.55;const cover=MeshBuilder.CreatePlane('Singapore book on shelf',{width:.228,height:.303},scene);cover.rotation.x=Math.PI/2;cover.position.set(.6,.998,-3.55);cover.material=secondArt;cover.parent=secondBook;cover.isPickable=false;
   // A real pickup surface supports the travel book instead of leaving it floating.
   box('travel book shelf',[1.2,.055,.36],[.3,.9225,-3.55],wood);
   box('travel book shelf support',[.09,.92,.09],[0,.46,-3.60],wood);

   for(let i=0;i<4;i++){const art=mat('wall artwork '+i,'#ffffff');const texture=new Texture('/assets/travel/library-art.webp',scene,false,false);texture.uScale=.5;texture.vScale=.5;texture.uOffset=(i%2)*.5;texture.vOffset=Math.floor(i/2)*.5;art.diffuseTexture=texture;const panel=MeshBuilder.CreatePlane('Travel framed artwork '+i,{width:.65,height:.65},scene);panel.position.set(-1.6+i*1.05,2.75,-4.15);panel.material=art;panel.isPickable=false;}
   // The common hub has its own quiet courtyard rather than Seoul weather outside.
   const court=root('courtyard');box('courtyard grass',[8,.08,12],[-9,-.05,0],mat('court grass','#657e58'),court);
   box('courtyard boundary',[.18,2.5,12],[-13,1.2,0],paper,court);
   station('miniature pedestal',-4.15,-3.15,.65);this.archiveAssets.push(this.addAsset('bookcase',[-4.15,.83,-3.15],.38));
   this.archiveAssets.push(this.addAsset('hydrangea',[-7.8,0,-1.5],.7));
  }
  const illustration=(tile:number,position:Vector3)=>{const panel=MeshBuilder.CreatePlane('Travel service illustration',{width:.25,height:.25},scene);panel.position.copyFrom(position);panel.rotation.y=Math.PI/2;panel.isPickable=false;const material=mat('service illustration '+tile,'#ffffff');material.backFaceCulling=false;const tex=new Texture('/assets/travel/print-illustrations.webp',scene,false,true);tex.uScale=.5;tex.vScale=.5;tex.uOffset=tile%2*.5;tex.vOffset=tile<2?.5:0;material.diffuseTexture=tex;panel.material=material;};
  if(place==='cafe'){station('cup return station',2.85,3.15,.45);
   illustration(1,new Vector3(-2.78,1.31,3.2));this.addSign('travel.water.label',new Vector3(-2.77,1.51,3.2),.42,.09,new Vector3(1,0,0));
   this.addSign('travel.water.return',new Vector3(-2.75,.95,3.2),.42,.09,new Vector3(1,0,0));

   const waterStation=station('water station',-2.95,3.2,.55);box('dispenser',[.24,.34,.20],[0,1,0],paper,waterStation);box('water tap',[.06,.035,.14],[.13,1.115,0],dark,waterStation);
   box('pickup mat',[.32,.015,.29],[1.75,1.08,-1.7],teal);box('return tray',[.40,.03,.35],[2.85,.87,3.15],teal);
   const terminal=box('order terminal',[.23,.22,.06],[2.0,1.19,2.0],dark);terminal.rotation.z=-.18;
   box('card reader',[.14,.035,.18],[1.80,1.06,2.0],gold);
  }
  if(place==='myeongdong'){
   station('summer rest',2.6,-26,.6);
   this.addSign('travel.shop',new Vector3(4.60,2.6,-6.3),3.6,.55);
   box('store awning',[1.8,.09,3.8],[3.9,2.4,-6.3],teal);
  }
  if(place==='convenience'){
   illustration(2,new Vector3(-2.73,1.30,2.72));this.addSign('travel.umbrella.label',new Vector3(-2.72,1.51,2.72),.42,.10,new Vector3(1,0,0));
   this.shopProps.push(box('umbrella checkout mat',[.5,.008,.26],[2.26,SHOP_COUNTER_TOP+.004,3.07],teal));
   box('checkout terminal',[.16,.045,.22],[2.10,SHOP_COUNTER_TOP+.0225,3.42],dark);
  }
  if(place==='gangnam'){
   const y=world.floorY;const dx=crossingEnd.x-crossingStart.x,dz=crossingEnd.z-crossingStart.z,len=Math.hypot(dx,dz);const stripes:Mesh[]=[];for(let distance=2;distance<len-2;distance+=2){const paint=box('crosswalk stripe',[.9,.016,4.3],[crossingStart.x+dx*distance/len,.055,crossingStart.z+dz*distance/len],paper);paint.rotation.y=-Math.atan2(dz,dx);stripes.push(paint);}
   // 3-9 (`signalMerge`): the painted stripes never move, so they draw as one mesh.
   const crosswalk=perfFlag('signalMerge')&&stripes.length>1?Mesh.MergeMeshes(stripes,true,false,undefined,false,false):null;
   if(crosswalk){crosswalk.name='Travel crosswalk stripes';crosswalk.isPickable=false;crosswalk.receiveShadows=true;crosswalk.freezeWorldMatrix();this.containers.push(crosswalk);}
   // A dedicated service truck beside the footpath, with separate pickup/cleanup surfaces.
   const truck=root('winter food truck');this.truckFallback=truck;truck.position.set(-53,groundHeight(world,-20,-53),-20);
   box('truck body',[2.2,1.1,3.2],[0,1.0,0],teal,truck);box('truck roof',[2.3,.12,3.3],[0,2.5,0],paper,truck);
   box('truck cab',[2.1,1.9,1.1],[0,1.05,-2.0],paper,truck);box('truck windshield',[1.7,.65,.03],[0,1.6,-2.565],glass,truck);
   box('service shelf',[.6,.06,2.2],[1.3,1.08,0],wood,truck);box('awning',[1,.08,2.5],[1.3,2.2,0],gold,truck);
   // A low truck panel hides the seller's legs while leaving the service window open.
   const serviceGround=groundHeight(world,-20.5,-51.72);
   const serviceApron=box('truck service apron',[.12,1.08,2.18],[-51.72,serviceGround+.54,-20.5],teal);
   box('truck counter edge',[.36,.055,2.20],[-51.58,serviceGround+1.11,-20.5],wood);
   box('truck card terminal',[.14,.035,.18],[-51.47,serviceGround+1.155,-20],dark);
   for(const x of [-1.02,1.02])for(const z of [-1.85,1.1]){const wheel=cyl('truck wheel',.18,.53,[x,.265,z],dark,truck);wheel.rotation.z=Math.PI/2;}
   this.addSign('travel.snackShop',new Vector3(-51.85,y+2.60,-20),1.65,.28,new Vector3(1,0,0));
   station('snack cleanup',-45.3,-16,.45);const lampLight=new PointLight('Travel truck warm service light',new Vector3(-51.4,2.15,-20),scene);this.serviceLight=lampLight;lampLight.renderPriority=10;lampLight.includedOnlyMeshes=[...truck.getChildMeshes(),serviceApron,...this.player.meshes,...this.snack.getChildMeshes()];lampLight.diffuse.set(1,.78,.48);lampLight.intensity=4;lampLight.range=7;void this.addDetailedProp('winter-truck');void this.addDetailedProp('bungeoppang');void this.addDetailedProp('bungeoppang-bitten');
   this.signal=new PedestrianSignals(scene,(z,x)=>groundHeight(world,z,x),perfFlag('signalMerge'));
  }
  if(place==='library'){
   const point=this.anchors.bookTable;
   const heights=bookSupportOffsets.map(([x,z])=>scene.pickWithRay(new Ray(new Vector3(point.x+x,1.3,point.z+z),Vector3.Down(),.85),m=>worldMeshes.includes(m)&&m.isEnabled()&&m.isVisible)?.pickedPoint?.y);
   const height=bookRestHeight(heights);
   if(height!==undefined){point.y=height;this.bookTableSupported=true;}
  }
  if(place==='cafe')for(const key of ['coffeePickup','coffeeTable'] as const){
   const point=this.anchors[key],hit=scene.pickWithRay(new Ray(new Vector3(point.x,point.y+.20,point.z),Vector3.Down(),.65),m=>worldMeshes.includes(m));
   if(hit?.pickedPoint&&hit.pickedPoint.y>.45)point.y=hit.pickedPoint.y;
  }
  // 3-11 (`pickPointsRelease`): the support picks above keep a Vector3 per vertex of every mesh
  // they tested (the library's 475k-triangle exterior shell: about 1M objects), which the
  // collector then walks on every full pass.
  if(perfFlag('pickPointsRelease'))releasePickPoints(worldMeshes);
  if(place==='cafe'){
   const pickupMat=scene.getMeshByName('Travel pickup mat');if(pickupMat)pickupMat.position.y=this.anchors.coffeePickup.y+.0075;
   this.anchors.coffeePickup.y+=.015;
  }
  if(place==='cafe')this.anchors.coffeeReturn.y=.887;
  this.player.setContactProvider(()=>this.bridge?this.objectContacts(this.bridge):undefined);
  if(place!=='library'){
   const vapor=mat('warm vapor','#f1ece0');vapor.alpha=.12;vapor.disableLighting=true;vapor.emissiveColor.set(.65,.66,.64);
   for(let i=0;i<8;i++){const puff=MeshBuilder.CreateSphere('Travel vapor '+i,{diameter:.025,segments:6},scene);puff.material=vapor;puff.isPickable=false;puff.setEnabled(false);(i<5?this.steam:this.breath).push(puff);}
  }
  if(place==='gangnam'){
    const rest=root('winter shelter'),shelterGround=groundHeight(world,-12.95,-48);rest.position.y=shelterGround;
    box('shelter ground sill',[2.45,.08,.72],[-48,.025,-12.88],paper,rest);
    box('wind shelter back',[2.4,1.74,.07],[-48,.83,-12.5],wood,rest);box('wind shelter side',[.07,1.74,1.1],[-49.2,.83,-13],wood,rest);
    for(const x of [-48.78,-47.22])box('shelter seat leg',[.11,.50,.11],[x,.235,-12.95],wood,rest);
    for(const x of [-49.16,-46.84])box('shelter upright',[.10,1.72,.10],[x,.86,-12.51],wood,rest);
    for(const x of [-49.16,-46.84])box('shelter front post',[.12,1.76,.12],[x,.86,-13.56],paper,rest);
    box('shelter roof',[2.55,.10,1.48],[-48,1.76,-13.03],paper,rest);
    box('shelter seat',[1.8,.10,.38],[-48,.50,-12.95],wood,rest);
    const heater=root('guarded electric shelter heater');heater.position.set(-48,groundHeight(world,-14.5,-48),-14.5);
    box('heater weighted base',[.64,.07,.40],[0,.035,0],dark,heater);
    box('heater closed housing',[.48,.65,.22],[0,.40,0],dark,heater);
    box('heater ceramic panel',[.35,.43,.015],[0,.42,-.12],broth,heater);
    for(let i=0;i<8;i++)box('heater safety grille',[.012,.49,.025],[-.19+i*.054,.42,-.15],paper,heater);
    box('heater guard top',[.52,.03,.27],[0,.74,0],dark,heater);
    const restLight=new PointLight('Travel shelter warmth',new Vector3(-48,2.1,-14.5),scene);restLight.renderPriority=6;restLight.diffuse.set(1,.82,.57);restLight.intensity=2.4;restLight.range=5;restLight.includedOnlyMeshes=[...rest.getChildMeshes(),...this.player.meshes];this.containers.push(restLight);
    this.addSign('travel.warmRest',new Vector3(-48,1.65,-12.56),1.5,.28);
    this.signs[this.signs.length-1].root.rotation.y=0;
  }
  if(place==='sg_kampong'){
   // The GLB vertices carry world coordinates. Move the existing meshes by
   // their measured bounding centres without changing the imported hierarchy.
   const move=(name:string,x:number,z:number)=>{const mesh=scene.getMeshByName(name);if(!mesh)return;mesh.computeWorldMatrix(true);const center=mesh.getBoundingInfo().boundingBox.centerWorld,delta=new Vector3(x-center.x,0,z-center.z);mesh.position.addInPlace(mesh.parent?Vector3.TransformNormal(delta,mesh.parent.computeWorldMatrix(true).clone().invert()):delta);mesh.computeWorldMatrix(true);};
   for(const name of ['SG stool seat','SG stool leg'])move(name,...sgFurniture.seat);
   move('SG return basket',-9.50,.55);
   for(const name of ['SG napkin holder','SG napkins'])move(name,-9.95,.55);
   move('SG diner tray',-9.50,1);
   move('SG pastry plate',sgFurniture.snack[0],sgFurniture.snack[2]);
   alignStallColliders(world.colliders);
   invalidateNavigation(world);
   box('Singapore card terminal',[.17,.035,.23],[-10.65,1.085,12],dark);
   box('Singapore pickup coaster',[.20,.012,.20],[-10.65,1.078,8],teal);
   this.addSign('travel.sg.shop.food',new Vector3(-10.3,2.65,18.1),2.5,.36,new Vector3(1,0,0));
   this.addSign('travel.sg.shop.pickup',new Vector3(-10.95,1.52,8),.75,.16,new Vector3(1,0,0));
   for(const [i,slug] of ['bandung','curry-puff'].entries()){
    const art=mat('Singapore menu '+slug,'#ffffff');art.diffuseTexture=new Texture('/assets/travel/field-guide/food/'+slug+'-v1.webp',scene,false,true);art.emissiveColor.set(.18,.18,.18);
    const board=MeshBuilder.CreatePlane('Singapore menu food '+slug,{width:.60,height:.40,sideOrientation:Mesh.DOUBLESIDE},scene);board.position.set(-12.77,1.68,12+i*.8);board.rotation.y=Math.PI/2;board.material=art;board.isPickable=false;this.roots.push(board);
   }
   const light=new PointLight('Singapore food stall warm light',new Vector3(-10.5,2.48,7),scene);light.diffuse.set(1,.82,.63);light.intensity=7;light.range=13;light.renderPriority=8;light.includedOnlyMeshes=[...this.player.meshes,...this.cup.getChildMeshes(),...this.snack.getChildMeshes(),...worldMeshes.filter(m=>/SG stall|SG service|SG counter|SG customer|SG diner|SG pastry|SG napkin/.test(m.name))];this.containers.push(light);
  }
  if(place==='sg_kampong')this.ready=Promise.all([this.ready,this.addSingaporeFood()]).then(()=>{});
  const movable=place==='library'?[this.book]:[this.book,this.cup,this.water,this.hotDrink,this.umbrella,this.snack,this.card];for(const n of movable)n.setEnabled(false);
  this.registerBlockers(travelCameraBlockers(scene.meshes,this.player.meshes,this.player.root,movable));
  if(place==='sg_rainforest')scene.getMeshByName('SG hero crown -55 canopy cards')?.setEnabled(false);
  for(const mesh of worldMeshes)if(place==='library'&&mesh.name.includes('Checkout_book'))mesh.setEnabled(false);
  scene.onAfterAnimationsObservable.add(()=>{
   if(!this.bridge||this.dead)return;
   if(place==='library')this.placeLibraryBook(this.bridge);
   else this.placeItems(this.bridge);
  });
 }
 private async addSingaporeFood(){
  for(const [slug,bitten] of [['curry-puff',false],['curry-puff-bitten',true]] as const){
   const container=await LoadAssetContainerAsync('/assets/singapore/models/'+slug+'.glb',this.scene);if(this.dead){container.dispose();return;}container.addAllToScene();this.containers.push(container);
   const root=new TransformNode('Travel Singapore '+slug,this.scene);root.parent=this.snack;root.scaling.setAll(.16);root.position.y=0;this.roots.push(root);
   for(const n of container.rootNodes)n.parent=root;
   for(const mesh of container.meshes){mesh.isPickable=false;mesh.receiveShadows=true;if(/LOD[12]/.test(mesh.name))mesh.setEnabled(false);}
   if(bitten)this.bittenSnack=root;else {
    this.detailedSnack=root;
    const mesh=container.meshes.find(mesh=>mesh.name==='SG curry-puff LOD0');
    if(mesh){mesh.computeWorldMatrix(true);this.singaporeSnackVisibleOffset=Vector3.TransformCoordinates(mesh.getBoundingInfo().boundingBox.centerWorld,this.snack.computeWorldMatrix(true).clone().invert());}
   }
  }
  this.bite.setEnabled(false);this.pastryTail?.setEnabled(false);const light=this.scene.getLightByName('Singapore food stall warm light');if(light)light.includedOnlyMeshes.push(...this.snack.getChildMeshes());
 }
 private async addDetailedProp(id:'winter-truck'|'bungeoppang'|'bungeoppang-bitten'){try{const response=await fetch('/assets/travel/models.json');if(!response.ok)return;const manifest=await response.json(),def=manifest[id];if(!def)return;const c=await LoadAssetContainerAsync(def.url,this.scene);if(this.dead){c.dispose();return;}c.addAllToScene();this.containers.push(c);const root=new TransformNode('Travel detailed '+id,this.scene);this.roots.push(root);for(const n of c.rootNodes)n.parent=root;root.rotation.y=def.yaw??0;root.computeWorldMatrix(true);const bounds=root.getHierarchyBoundingVectors(true),size=bounds.max.subtract(bounds.min),scale=def.length/Math.max(size.x,size.z,size.y);root.scaling.setAll(scale);root.position.set(-(bounds.min.x+size.x/2)*scale,-bounds.min.y*scale,-(bounds.min.z+size.z/2)*scale);if(id==='winter-truck'){root.position.addInPlace(new Vector3(-53,groundHeight(this.world,-20.5,-53)-.08,-20.5));this.truckFallback?.setEnabled(false);this.registerBlockers(c.meshes.filter(m=>m.getTotalVertices()>0));}else{root.parent=this.snack;root.position.y+=.08;if(id==='bungeoppang')this.detailedSnack=root;else this.bittenSnack=root;this.bite.setEnabled(false);this.pastryTail?.setEnabled(false);}if(this.serviceLight)this.serviceLight.includedOnlyMeshes.push(...c.meshes);for(const mesh of c.meshes){mesh.isPickable=false;mesh.receiveShadows=true;}for(const m of c.materials)if(m instanceof PBRMaterial){m.metallic=0;m.roughness=.8;m.emissiveColor.set(.025,.025,.025);m.maxSimultaneousLights=4;if(id==='winter-truck'){m.backFaceCulling=true;m.twoSidedLighting=false;}}}catch(error){console.warn('Detailed travel prop unavailable',id,error);}}
 private addSign(key:MessageKey,position:Vector3,width:number,height:number,normal=new Vector3(-1,0,0)){const root=createReadableSign(this.scene,position,normal,width,height);const texture=new DynamicTexture('Travel sign '+key,{width:1024,height:192},this.scene,false);const material=new StandardMaterial('Travel sign material',this.scene);material.diffuseTexture=texture;material.backFaceCulling=false;material.disableLighting=true;material.emissiveColor.set(1,1,1);root.material=material;this.mats.push(material);this.signs.push({root,texture,key});this.drawSigns();}
 private drawSigns(){for(const {texture,key,transparent} of this.signs){const c=texture.getContext();c.clearRect(0,0,1024,192);if(!transparent){c.fillStyle='#244d47';c.fillRect(0,0,1024,192);}c.font='56px sans-serif';const value=translate(this.loc,key),size=Math.min(56,56*940/Math.max(1,c.measureText(value).width));c.font=size+'px sans-serif';c.fillStyle='#f4eedb';c.fillText(value,(1024-c.measureText(value).width)/2,118);texture.update();}}
 private async addAsset(id:string,at:number[],height:number){try{const c=await LoadAssetContainerAsync('/assets/travel/open-props/'+id+'.glb',this.scene);if(this.dead){c.dispose();return;}c.addAllToScene();this.containers.push(c);const r=new TransformNode('Travel archive '+id,this.scene);this.roots.push(r);for(const n of c.rootNodes)n.parent=r;r.computeWorldMatrix(true);const bounds=r.getHierarchyBoundingVectors(true);const size=bounds.max.subtract(bounds.min);const scale=height/Math.max(.01,size.y);r.scaling.setAll(scale);r.position.set(at[0]-(bounds.min.x+size.x/2)*scale,at[1]-bounds.min.y*scale,at[2]-(bounds.min.z+size.z/2)*scale);for(const m of c.meshes){m.isPickable=false;m.receiveShadows=true;}}catch(error){console.warn('Optional library display unavailable',error);}}

 private preparePackagingArt(){
  if(this.packagingReady||this.dead)return;
  this.packagingReady=true;
  for(const {material,panel} of this.packagingArt){
   const texture=new Texture('/assets/travel/packaging-art.webp',this.scene,false,false);
   texture.uScale=1/3;texture.uOffset=panel/3;
   material.diffuseTexture=texture;
  }
 }

 update(bridge:TravelSceneBridge,dt:number,paused:boolean,locale:Locale){
  this.softenShopProps();
  const leavingBed=this.place==='apartment'&&!!this.bridge&&isInHomeBed(this.bridge.state)&&!isInHomeBed(bridge.state);
  if(leavingBed){this.player.position.set(HOME_BED_APPROACH.x,groundHeight(this.world,HOME_BED_APPROACH.z,HOME_BED_APPROACH.x),HOME_BED_APPROACH.z);this.player.setBedPose(0);}
  this.bridge=bridge;this.paused=paused;this.actors?.update(bridge.request,this.serviceCompletedNonce,paused,bridge.quality??'standard',message=>bridge.onService?.(message),this.player.position);const st=currentStep(bridge.state),request=bridge.request;const seated=bridge.state.mode!=='hub'&&activeProgress(bridge.state).seated;
  if(!this.packagingReady){
   const held=handItem(bridge.state);
   if(request?.kind==='card'||held==='coffee'||held==='snack')this.preparePackagingArt();
  }
  if(locale!==this.loc){this.loc=locale;this.drawSigns();}
  this.effectClock+=paused?0:dt;
  const active=(motionId(st.id)!=='book_table'||this.bookTableSupported)&&bridge.state.mode!=='free'&&st.id!=='crossing_wait'&&st.kind!=='walk'&&!paused&&!bridge.photo&&atStep(st,this.player.position.asArray())&&canAct(bridge.state);
  const anchor=active?(this.objectActionAnchor(motionId(st.id))??new Vector3(st.at[0],this.player.position.y+1,st.at[1])):undefined;
  const focus=anchor&&!this.interactionBlocked(anchor)?st.id:null;
  if(focus!==this.focusId){if(this.focused)this.focused.renderOutline=false;this.focusId=focus;this.focused=undefined;
    if(focus&&anchor){const object=motionId(st.id)==='book'?this.book:['book_table'].includes(motionId(st.id))?this.book:motionId(st.id).startsWith('coffee')?this.cup:motionId(st.id).startsWith('umbrella')?this.umbrella:motionId(st.id).startsWith('snack')?this.snack:undefined;
      this.focused=object?.getChildMeshes().find(m=>m.isEnabled())??this.nearestInteractionMesh(anchor);
      if(this.focused){this.focused.renderOutline=true;this.focused.outlineColor=Color3.FromHexString('#72e2d4');this.focused.outlineWidth=.008;}
    }bridge.onTarget?.(focus);
  }
  // The cue marks what to use next. It leaves the object while an action plays and once the object is in hand.
  if(this.focused){const held=handItem(bridge.state),inHand=held==='coffee'&&this.focused.isDescendantOf(this.cup)||held==='umbrella'&&this.focused.isDescendantOf(this.umbrella)||held==='snack'&&this.focused.isDescendantOf(this.snack);this.focused.renderOutline=!request&&!inHand;}
  const sensory=bridge.sensory==='off'?0:bridge.sensory==='reduced'?.25:1;
  for(let i=0;i<this.steam.length;i++){const puff=this.steam[i],phase=(this.effectClock*.45+i/5)%1;puff.setEnabled(sensory>0&&this.place==='gangnam'&&activeProgress(bridge.state).snack.paid&&activeProgress(bridge.state).snack.placement!=='returned');puff.position.copyFrom(this.snack.position).addInPlace(new Vector3(Math.sin(i*4+phase)*.03,.13+phase*.16,0));puff.scaling.setAll((1+phase)*sensory);puff.visibility=(1-phase)*.55;}
  for(let i=0;i<this.breath.length;i++){const puff=this.breath[i],phase=(this.effectClock*.5+i*.13)%1;puff.setEnabled(sensory>0&&activeProgress(bridge.state).vitals.low&&activeProgress(bridge.state).vitals.coldExposure>=activeProgress(bridge.state).vitals.heatExposure&&bridge.weather.temperatureC<5&&!paused&&phase<.5);puff.position.copyFrom(this.player.mouthPosition()).addInPlace(Vector3.TransformNormal(new Vector3(0,phase*.03,-phase*.25),Matrix.RotationY(this.player.root.rotation.y)));puff.scaling.setAll((1+phase*4)*sensory);puff.visibility=(1-phase*2)*.4;}
  const dest=bridge.destination;this.marker.setEnabled(!!dest);if(dest)this.marker.position.set(dest.position[0],groundHeight(this.world,dest.position[2],dest.position[0])+.055,dest.position[2]);
  if(request&&request.nonce!==this.request?.nonce&&request.nonce!==this.completedNonce){
   const hot=!!request.travelAction?.startsWith('hotDrink'),homeRest=request.travelAction==='homeRest';
   const near=request.travelAction==='benchRest'?nearbyBench(this.place,this.player.position.asArray())?.id===request.benchId:request.umbrellaToggle?canToggleUmbrella(bridge.state):request.returnUmbrella?Math.hypot(this.player.position.x+1.95,this.player.position.z-2.72)<.95:request.water?Math.hypot(this.player.position.x+2.05,this.player.position.z-3.2)<.96:hot?Math.hypot(this.player.position.x+51.7,this.player.position.z+20)<.96:homeRest?isNearHomeBed(this.player.position.asArray()):atStep(st,this.player.position.asArray());
   const allowed=(motionId(request.id)!=='book_table'||this.bookTableSupported)&&(request.travelAction?true:request.umbrellaToggle?canToggleUmbrella(bridge.state):request.water||canAct(bridge.state));
   if(near&&(homeRest||motionId(st.id)!=='crossing_wait'||bridge.crossingClear)&&allowed){this.request={...request,seconds:request.kind==='place'?Math.max(2.2,request.seconds):request.seconds};this.actionTime=0;this.alignTime=0;this.effectSent=false;this.approachStalled=0;this.approach=[];this.alignFrom.copyFrom(this.player.position);this.actionOrigin={position:this.player.position.clone(),yaw:this.player.root.rotation.y};
    const contact=request.travelAction==='benchRest'?undefined:this.objectActionAnchor(motionId(request.id))??(request.water?new Vector3(-2.82,.835,3.2):hot?new Vector3(-51.45,1.25,-19.85):undefined);
    if(contact&&!seated){const at=request.water?new Vector3(-2.23,this.player.position.y,3.2):hot?new Vector3(-51,this.player.position.y,-20):new Vector3(st.at[0],this.player.position.y,st.at[1]);if(this.place==='sg_kampong'&&['coffee_pay','coffee_pick'].includes(motionId(request.id)))at.x=sgFurniture.serviceStandingX;if(this.place==='sg_kampong'&&['coffee_table','coffee_sit','snack_pick','snack_clean'].includes(motionId(request.id))){at.x=sgFurniture.standing[0];at.z=sgFurniture.standing[1];}if(this.place==='gangnam'&&motionId(request.id)==='snack_clean')at.x=-45.92;if(this.place==='cafe'&&motionId(request.id)==='coffee_return')at.x=2.20;if(this.place==='cafe'&&['coffee_table','coffee_collect'].includes(motionId(request.id))){at.x=cafeStanding[0];at.z=cafeStanding[1];}
      if(Vector3.Distance(new Vector3(at.x,this.player.position.y,at.z),this.player.position)>.025){const path=findRoute(this.world,this.player.position.asArray(),[at.x,this.player.position.y,at.z]);const length=path.reduce((sum,p,i)=>sum+(i?Math.hypot(p[0]-path[i-1][0],p[2]-path[i-1][2]):0),0);
        if(path.length<2||length>(atStep(st,this.player.position.asArray())?2.6:1.8)){this.request=undefined;bridge.onFailure?.();}else this.approach=path.slice(1);
      }
    }}else{this.completedNonce=request.nonce;bridge.onFailure?.();}
  }
  if(!request){if(this.request&&this.completedNonce!==this.request.nonce&&this.actionOrigin){this.player.position.copyFrom(this.actionOrigin.position);this.player.root.rotation.y=this.actionOrigin.yaw;}if(this.request?.travelAction==='homeRest'&&!isInHomeBed(bridge.state)&&!leavingBed)this.player.position.copyFrom(this.alignFrom);this.request=undefined;this.actionTime=0;this.approach=[];}
  if(this.request&&!paused){
    if(this.approach.length){let budget=1.1*(bridge.state.mode==='country'?vitalitySpeed(activeProgress(bridge.state).vitals):1)*dt;const before=this.player.position.clone();
      while(budget>0&&this.approach.length){const target=this.approach[0],dx=target[0]-this.player.position.x,dz=target[2]-this.player.position.z,d=Math.hypot(dx,dz);if(d<.025){this.approach.shift();continue;}const amount=Math.min(d,budget);const q=stepPlayer(this.world,this.player.position,{x:dx/d*amount,z:dz/d*amount},dt);this.player.position.set(q.x,groundHeight(this.world,q.z,q.x),q.z);budget-=amount;if(Math.hypot(q.x-target[0],q.z-target[2])<.025)this.approach.shift();}
      if(!this.approach.length)this.alignFrom.copyFrom(this.player.position);
      this.approachStalled=Vector3.Distance(before,this.player.position)<.001?this.approachStalled+dt:0;
      if(this.approachStalled>.5){this.request=undefined;this.approach=[];bridge.onFailure?.();}
    }else{
      this.actionTime+=dt;const phase=this.actionTime/Math.max(.1,this.request.seconds);
      const bookContact=motionId(this.request.id)==='book_table'&&this.request.kind==='place'&&phase>=.72;
      if(bookContact&&!this.effectSent){
       const camera=this.scene.activeCamera,engine=this.scene.getEngine();
       const point=camera?Vector3.Project(this.anchors.bookTable,Matrix.Identity(),this.scene.getTransformMatrix(),camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight())):undefined;
       bridge.onEffect?.(this.request.nonce,'book-arrival',point?[point.x/engine.getRenderWidth(),point.y/engine.getRenderHeight()]:undefined);
      }
      const soundPhase=this.player.firstPerson&&motionId(this.request.id)==='snack_eat'?.60:this.player.firstPerson&&this.request.kind==='drink'?.62:travelSoundPhase(this.request);
      if(!this.effectSent&&phase>=soundPhase){this.effectSent=true;bridge.onEffect?.(this.request.nonce,travelActionSound(this.request));}
      bridge.onProgress(Math.min(1,phase));
      if((phase>=1||bridge.request?.finishView&&(Object.hasOwn(scenicActionSeconds,this.request.id)||this.request.kind==='view'||st.presentationPolicy==='actionThenGuide'))&&this.completedNonce!==this.request.nonce){const done={...this.request,...(this.request.kind==='view'?{viewMinute:DUSK_END_MINUTE}:{})};if(this.place==='sg_kampong'&&done.id==='sg_sit'&&this.player.firstPerson){this.player.yaw=0;this.player.pitch=18*Math.PI/180;}this.completedNonce=done.nonce;this.serviceCompletedNonce=done.nonce;bridge.onComplete(done,this.player.getPose().position);}
    }
  }
  this.signal?.update(pedestrianGreen(st.id,activeProgress(bridge.state).signalSeconds,activeProgress(bridge.state).crossingStarted,bridge.crossingClear));
  const dressingPhase=this.request?.kind==='clothe'?this.actionTime/Math.max(.1,this.request.seconds):0;
  const dressing=this.request?.kind==='clothe'&&dressingPhase>(this.player.firstPerson?motionId(this.request.id)==='coat'?.15:.20:.5);
  // Without hands in view, the head movement is what shows the coat or gloves going on.
  this.player.setViewGesture(this.request?.kind==='clothe'&&this.player.firstPerson&&!this.player.firstPersonHandsShown&&!this.approach.length?dressingView(motionId(this.request.id)==='coat'?'coat':'gloves',dressingPhase):undefined);
  this.player.setTravelSleeveReveal(this.player.firstPerson&&this.request?.kind==='clothe'&&motionId(this.request.id)==='coat'?Math.max(0,Math.min(1,(dressingPhase-.15)/.55)):1);
  this.player.setTravelEquipment(bridge.state.mode!=='hub'&&(activeProgress(bridge.state).coat||dressing&&motionId(this.request?.id)==='coat'),bridge.state.mode!=='hub'&&(activeProgress(bridge.state).gloves||dressing&&motionId(this.request?.id)==='gloves'));
  const held=handItem(bridge.state),action=this.approach.length?undefined:this.request;
  this.player.setTravelUmbrella(held==='umbrella'&&!(this.place==='convenience'&&this.player.firstPerson)&&(!action||!['pick','place','card'].includes(action.kind))?this.umbrellaTime(bridge):undefined);
  const bench=action?.travelAction==='benchRest'?plazaBenches.find(b=>b.id===action.benchId):undefined;
  const seat=bench?undefined:this.place==='sg_kampong'?sgFurniture.seat:this.place==='sg_marina'?sgBench.seat:this.place==='cafe'?cafeSeat:this.place==='namsan'?namsanSeat:undefined;
  const standing=this.place==='sg_kampong'?sgFurniture.standing:this.place==='sg_marina'?sgBench.standing:this.place==='cafe'?cafeStanding:namsanStanding;
  if(seat&&seated&&action?.kind!=='stand'){this.player.position.set(seat[0],groundHeight(this.world,seat[1],seat[0]),seat[1]);if(this.place==='sg_kampong')this.player.facePoint(new Vector3(seat[0],this.player.position.y,seat[1]-2));}
  if(seat&&action?.kind==='sit'){const t=smoothStep(this.actionTime/Math.max(.1,sitMotionSeconds(action.seconds)));this.player.position.x=this.alignFrom.x+(seat[0]-this.alignFrom.x)*t;this.player.position.z=this.alignFrom.z+(seat[1]-this.alignFrom.z)*t;this.player.position.y=groundHeight(this.world,this.player.position.z,this.player.position.x);this.player.facePoint(this.place==='cafe'?new Vector3(-4,this.player.position.y,seat[1]):new Vector3(seat[0],this.player.position.y,seat[1]-2));}
  if(seat&&action?.kind==='stand'){const t=smoothStep(this.actionTime/Math.max(.1,action.seconds));this.player.position.x=seat[0]+(standing[0]-seat[0])*t;this.player.position.z=seat[1]+(standing[1]-seat[1])*t;this.player.position.y=groundHeight(this.world,this.player.position.z,this.player.position.x);}
  const bedRested=this.place==='apartment'&&isInHomeBed(bridge.state);
  const bedAction=action?.travelAction==='homeRest';
  let bedBlend=bedRested?1:0;
  if(action?.travelAction==='homeRest'){
   // Enter the resting pose immediately; the five-second timer measures rest only.
   bedBlend=1;
   this.player.position.set(HOME_BED_POSE.x,HOME_BED_POSE.y,HOME_BED_POSE.z);
  }
  else if(bedRested)this.player.position.set(HOME_BED_POSE.x,HOME_BED_POSE.y,HOME_BED_POSE.z);
  const bookContact=this.anchors.bookTable.asArray();
  const contacts:Record<string,number[]>={book:[0,.98,-3.55],book_table:bookContact,order:[1.8,1.12,1.35],coffee_pay:[1.8,1.12,1.35],coffee_pick:[1.75,1.1,-1.7],coffee_table:[-3.15,1.01,-1.7],coffee_down:[-3.15,1.01,-1.7],coffee_collect:[-3.15,1.01,-1.7],coffee_return:[2.85,.92,3.15],umbrella_pick:[-2.72,.7,2.72],umbrella_counter:[...SHOP_COUNTER_UMBRELLA],umbrella_pay:[2.10,SHOP_COUNTER_TOP+.047,3.42],umbrella_collect:[...SHOP_COUNTER_UMBRELLA],snack_order:[-51.7,1.25,-20],snack_pay:[-51.7,1.25,-20],snack_pick:[-51.7,1.25,-20],snack_clean:[-45.3,.95,-16],hotDrink:[-51.45,1.25,-19.85]};
  const actionContact=action?this.objectActionAnchor(motionId(action.id)):undefined;
  const contact=actionContact??(action?.travelAction?.startsWith('hotDrink')?Vector3.FromArray(contacts.hotDrink):action?.water?new Vector3(-2.82,.95,3.2):action?.returnUmbrella?new Vector3(-2.72,.7,2.72):contacts[motionId(st.id)]?Vector3.FromArray(contacts[motionId(st.id)]):undefined);
  if(!bedAction&&action&&contact&&!this.approach.length&&!['drink','eat','sit','stand'].includes(action.kind))this.player.facePoint(contact,this.place==='sg_kampong'?dt:undefined);
  let target:Vector3|undefined;
  if(held!=='none'||action&&['pick','place','card','drink','eat','open','clothe'].includes(action.kind)){
   const mouth=action&&(action.kind==='drink'||action.kind==='eat');
   const mouthHeight=held==='coffee'||motionId(st.id)==='coffee_drink'?1.32:1.43;const local=new Vector3(.24,seated?(mouth?mouthHeight-.36:.73):(mouth?mouthHeight:1.05),mouth?-.20:-.38);
   target=Vector3.TransformCoordinates(local,this.player.root.getWorldMatrix());if(mouth&&!this.player.firstPerson){const isCoffee=held==='coffee'||motionId(st.id)==='coffee_drink';const offset=Vector3.TransformNormal(new Vector3(isCoffee?.019:0,isCoffee?.185:held==='snack'?.13:.08,0),Matrix.RotationY(this.player.root.rotation.y));const mouthTarget=this.player.mouthPosition().subtract(offset),t=Math.min(1,Math.max(0,(this.actionTime-this.alignTime)/Math.max(.01,action!.seconds)));const lift=t<.3?t/.3:t>.8?(1-t)/.2:1;const rest=held==='none'&&motionId(st.id)==='coffee_drink'?new Vector3(-3.15,1.095,-1.7):Vector3.TransformCoordinates(new Vector3(.24,seated?.96:1.05,-.38),this.player.root.getWorldMatrix());target=Vector3.Lerp(rest,mouthTarget,Math.max(0,lift));}
   if(action&&!mouth&&['pick','place','card','inspect'].includes(action.kind)){const k=Math.sin(Math.PI*Math.min(1,this.actionTime/Math.max(.1,action.seconds)));if(contact)target=Vector3.Lerp(target,contact,k);}
  }
  const blend=bedAction||bedRested?0:action?.kind==='sit'?Math.min(1,this.actionTime/(sitMotionSeconds(action.seconds)+this.alignTime)):action?.kind==='stand'?Math.max(0,1-this.actionTime/(action.seconds+this.alignTime)):bridge.state.mode!=='hub'&&seated?1:0;this.player.setTravelPose(bedAction||bedRested?undefined:target,blend>0,1,blend,this.place==='cafe'?.72:this.place==='sg_kampong'?.39:.48);
  this.player.setBedPose(bedBlend);
  if(bench&&action){
   const settle=smoothStep(this.actionTime/1.1)*(1-smoothStep((this.actionTime-(action.seconds-1.1))/1.1));
   this.player.position.x=this.alignFrom.x+(bench.x-this.alignFrom.x)*settle;
   this.player.position.z=this.alignFrom.z+(bench.z-this.alignFrom.z)*settle;
   this.player.position.y=groundHeight(this.world,this.player.position.z,this.player.position.x);
   this.player.facePoint(new Vector3(bench.x+bench.faceX*2,this.player.position.y,bench.z));
   this.player.setTravelPose(undefined,settle>0,1,settle,bench.seatHeight,true);
  }

  const cameraAction=action??(bedRested?{nonce:-1,id:'homeRest',kind:'lie' as const,seconds:1,travelAction:'homeRest' as const}:seated&&['cafe','sg_kampong'].includes(this.place)?{nonce:-1,id:'table_rest',kind:'inspect' as const,seconds:1}:undefined);
  const cameraProgress=Math.min(1,this.actionTime/Math.max(.1,action?.seconds??1));
  const scenicProgress=this.scenicCamera.progress(cameraProgress,bridge.sensory);
  const panorama=scenicActionShot(this.place,cameraAction,this.player.position.asArray(),scenicProgress,this.world.walkBounds);
  const sampled=this.player.firstPerson?undefined:actionShot(this.place,cameraAction,this.player.position.asArray(),this.player.root.rotation.y,seated,scenicProgress,this.world.walkBounds);
  const hands = !!action && ['pick','place','card','drink','eat','open','clothe'].includes(action.kind);
  const twoHands = action?.kind === 'clothe' || action?.kind === 'open' || action?.id === 'sg_tidy' ||
    held === 'book' || (bridge.state.mode === 'hub' && hands) || !!action?.water && action.water === 'fill';
  if(this.player.firstPerson&&!bridge.photo){
   if(!this.request && held!=='none' && !seated) this.player.root.rotation.y=-this.player.yaw;
   if(panorama){this.firstPersonGaze?.clear();}
   else this.frameFirstPersonGaze(action,contact,seated,paused&&this.request?0:dt);
  }
  else {this.firstPersonGaze?.clear();}
  const shot=!bridge.photo&&sampled?{...sampled,position:Vector3.FromArray(sampled.position),target:Vector3.FromArray(sampled.target)}:undefined;
  const presentationNonce=bridge.photo?undefined:this.request?.nonce;
  if(presentationNonce!==this.presentationNonce){this.presentationNonce=presentationNonce;bridge.onActionPresentationChange?.(this.request?{id:this.request.id,kind:this.request.kind}:null);}
  let scenicOwnsCamera=false;
  if(bridge.photo){this.scenicCamera.clear();this.cameraShot=undefined;this.cameraBlendPosition=undefined;this.cameraBlendTarget=undefined;this.cameraBlendFov=undefined;}
  else if(this.scenicCamera.update(panorama,dt,paused,bridge.sensory,this.baseFov)){
   scenicOwnsCamera=true;this.player.restoreCameraOcclusion();this.cameraShot=undefined;this.cameraBlendPosition=undefined;this.cameraBlendTarget=undefined;this.cameraBlendFov=undefined;
  }else if(shot){
   this.player.restoreCameraOcclusion();
   if(this.cameraShot!==shot.id||!this.cameraBlendPosition||!this.cameraBlendTarget){this.cameraShot=shot.id;this.cameraBlendPosition=this.camera.position.clone();this.cameraBlendTarget=this.camera.getTarget().clone();this.cameraBlendFov=this.camera.fov;}
   const factor=bridge.sensory==='off'||this.reduceCameraMotion?1:1-Math.exp(-Math.min(.15,paused?0:dt)*9);
   Vector3.LerpToRef(this.cameraBlendPosition,shot.position,factor,this.cameraBlendPosition);Vector3.LerpToRef(this.cameraBlendTarget,shot.target,factor,this.cameraBlendTarget);
   this.camera.position.copyFrom(this.cameraBlendPosition);this.camera.setTarget(this.cameraBlendTarget);
   this.cameraBlendFov=(this.cameraBlendFov??this.camera.fov)+(shot.fov-(this.cameraBlendFov??this.camera.fov))*factor;this.camera.fov=this.cameraBlendFov;
  }else if(this.cameraBlendPosition&&this.cameraBlendTarget){
   // The follow camera has already been computed by the scene. Ease back to it.
   const followPosition=this.camera.position.clone(),followTarget=this.camera.getTarget().clone();
   const factor=bridge.sensory==='off'||this.reduceCameraMotion?1:1-Math.exp(-Math.min(.15,paused?0:dt)*9);
   Vector3.LerpToRef(this.cameraBlendPosition,followPosition,factor,this.cameraBlendPosition);Vector3.LerpToRef(this.cameraBlendTarget,followTarget,factor,this.cameraBlendTarget);
   this.camera.position.copyFrom(this.cameraBlendPosition);this.camera.setTarget(this.cameraBlendTarget);
   this.cameraBlendFov=(this.cameraBlendFov??this.camera.fov)+(this.baseFov-(this.cameraBlendFov??this.camera.fov))*factor;this.camera.fov=this.cameraBlendFov;
   if(Vector3.DistanceSquared(this.cameraBlendPosition,followPosition)<.0025){this.cameraShot=undefined;this.cameraBlendPosition=undefined;this.cameraBlendTarget=undefined;this.cameraBlendFov=undefined;this.camera.fov=this.baseFov;}
  }
  this.player.setActorPresentation(bridge.photo||scenicOwnsCamera?false:shot?.showActor??true);
  const showHands=!bridge.photo&&!scenicOwnsCamera&&bridge.state.mode!=='hub';
  this.player.setFirstPersonHands(showHands&&twoHands,showHands&&(hands||held!=='none'));
  if(this.player.firstPerson)(this.firstPersonGaze??=new FirstPersonGaze()).remember(this.camera.getForwardRay(1).direction);
 }
 private frameFirstPersonGaze(action:TravelRequest|undefined,contact:Vector3|undefined,seated:boolean,dt:number){
  // Approach and sitting move the body after the scene's initial camera pass.
  this.player.frameFirstPerson(this.baseFov);
  const radians=Math.PI/180,eye=this.camera.position.clone();
  const explore=new Vector3(Math.sin(this.player.yaw)*Math.cos(this.player.pitch),-Math.sin(this.player.pitch),-Math.cos(this.player.yaw)*Math.cos(this.player.pitch));
  const driven=!!action&&['pick','place','card','sit','stand','drink','eat','open','clothe'].includes(action.kind);
  const controller=this.firstPersonGaze??=new FirstPersonGaze(this.camera.getForwardRay(1).direction);
  let desired=explore.clone(),pitch:number|undefined,min=-90,max=90;
  const phase=action?contactPhase(this.actionTime,this.alignTime,action.seconds):0,id=motionId(action?.id);
  const facing=new Vector3(-Math.sin(this.player.root.rotation.y),0,-Math.cos(this.player.root.rotation.y));
  if(driven){
   let want:Vector3|undefined=contact??this.player.position.add(facing.scale(.62)).add(new Vector3(0,seated?.93:1.08,0));
   if(action.kind==='pick'&&phase>=.5)want=id.startsWith('coffee')?this.cup.position:id.startsWith('umbrella')?this.umbrella.getAbsolutePosition():id==='snack_pick'?this.snack.position:contact;
   if(action.kind==='pick'||action.kind==='place'){min=seated?-36:-34;max=seated?-26:-22;}
   if(action.kind==='card'){want=this.paymentTerminal(id);min=-32;max=-18;}
   if(action.kind==='sit'){min=-36;max=-10;}
   if(action.kind==='drink'){
    if(phase<.20){pitch=-30;min=-36;max=-26;}
    else {pitch=phase<.40?-30+18*smoothStep((phase-.20)/.20):phase<.50?-12:phase<.62?-12+4*smoothStep((phase-.50)/.12):phase<.80?-8:-8-7*smoothStep((phase-.80)/.20);min=-18;max=-6;}
   }
   if(action.kind==='eat'){pitch=phase<.40?-12:phase<.55?-12+4*smoothStep((phase-.40)/.15):phase<.70?-8:-8-6*smoothStep((phase-.70)/.30);min=-18;max=-6;}
   if(action.kind==='open'){
    const t=Math.min(1,this.umbrellaTime(this.bridge!)/UMBRELLA_OPEN_SECONDS);
    pitch=t<.30?-14:t<.60?-14+34*smoothStep((t-.30)/.15):20-22*smoothStep((t-.60)/.40);
   }
   if(action.kind==='clothe'){
    const coat=id==='coat';min=coat?-30:-26;max=-14;
    pitch=coat?(phase<.70?-26:phase<.90?-26+8*smoothStep((phase-.70)/.20):undefined):-20;
    // With no hands to watch, dressing leaves the view where the traveller was looking.
    if(!this.player.firstPersonHandsShown||coat&&phase>=.90||!coat&&phase>=.75){desired=explore;want=undefined;pitch=undefined;min=-90;max=90;}
   }
   if(action.kind!=='stand'&&(want||pitch!==undefined)){
    desired=pitch===undefined?want!.subtract(eye).normalize():facing;
    const angle=Math.max(min,Math.min(max,pitch??Math.asin(Math.max(-1,Math.min(1,desired.y)))/radians))*radians;
    const horizontal=new Vector3(desired.x,0,desired.z).normalize();desired=horizontal.scale(Math.cos(angle)).add(new Vector3(0,Math.sin(angle),0));
   }
  }
  const dir=controller.update({nonce:action?.nonce,driven,desired,eye,dt});
  if(dir)this.player.frameFirstPerson(this.baseFov,eye.add(dir),undefined,dt,true);
 }
 private paymentTerminal(id:string):Vector3 {
  if(this.place==='sg_kampong'){const mesh=this.scene.getMeshByName('Singapore card terminal');mesh?.computeWorldMatrix(true);return mesh?.getBoundingInfo().boundingBox.centerWorld.clone()??Vector3.FromArray([...sgFurniture.terminal]);}
  if(id==='coffee_pay')return new Vector3(1.80,1.06,2.0);
  const mesh=this.scene.getMeshByName(this.place==='convenience'?'Travel checkout terminal':'Travel truck card terminal');
  return mesh?.getBoundingInfo().boundingBox.centerWorld.clone()??new Vector3(-51.7,1.265,-20);
 }
 private firstPersonMouthPoint(phase:number,carry:Vector3,start:Vector3,food:boolean,straw=false):Vector3 {
  const eye=this.camera.position,forward=this.firstPersonGaze?.lastForward??this.camera.getForwardRay(1).direction;
  const right=Vector3.TransformNormal(Vector3.Right(),Matrix.RotationY(this.player.root.rotation.y));
  // The prop roots sit below their visible centres (cup/straw and fish pastry).
  const singapore=this.place==='sg_kampong';
  const visibleOffset=singapore&&food?Vector3.TransformNormal(this.singaporeSnackVisibleOffset??Vector3.Zero(),Matrix.RotationY(this.player.root.rotation.y)):Vector3.Zero();
  // At the game lens, .34 m projects this GLB to 30.4% of the screen height.
  // .42 m is the nearest measured centimetre that keeps it within 25%.
  const show=singapore?food?eye.add(forward.scale(.42)).add(right.scale(.06)).add(new Vector3(0,-.07,0)).subtract(visibleOffset):eye.add(forward.scale(.50)).add(right.scale(.08)).add(new Vector3(0,-.12,0)):eye.add(forward.scale(food?.32:.34)).add(right.scale(food?.05:.07)).add(new Vector3(0,food?-.17:-.10,0));
  const offset=Vector3.TransformNormal(new Vector3(straw?.0284:0,straw?.265:food?(this.place==='sg_kampong'?.09:.14):.152,0),Matrix.RotationY(this.player.root.rotation.y));
  const mouth=this.player.mouthPosition().subtract(offset),lower=food?carry:show.add(new Vector3(0,-.08,0));
  if(straw)mouth.copyFrom(eye.add(forward.scale(.20)).add(new Vector3(0,-.07,0)).subtract(offset));
  if(singapore&&food)mouth.y=Math.min(mouth.y,eye.y-.10+forward.y*.12-visibleOffset.y);
  if(food){if(phase<.25)return liftPath(carry,show,phase/.25,0);if(phase<.40)return show;if(phase<.55)return liftPath(show,mouth,(phase-.40)/.15,0);if(phase<.70)return mouth;return liftPath(mouth,lower,(phase-.70)/.30,0);}
  if(phase<.20)return start.clone();if(phase<.40){const point=liftPath(start,show,(phase-.20)/.20,0);if(singapore){const centerOffset=new Vector3(0,.075,0),fromEye=point.add(centerOffset).subtract(eye),distance=fromEye.length();if(distance<.30)point.copyFrom(eye.add((distance>1e-6?fromEye:forward).normalize().scale(.30)).subtract(centerOffset));}return point;}if(phase<.50)return show;if(phase<.62)return liftPath(show,mouth,(phase-.50)/.12,0);if(phase<.80)return mouth;return liftPath(mouth,lower,(phase-.80)/.20,0);
 }
 private blockedAt?:{player:Vector3;anchor:Vector3;blocked:boolean;at:number};
 /** Reused ray and filter for the line-of-sight check (made on first use). */
 private sightScratch?:{origin:Vector3;direction:Vector3;ray:Ray;predicate:(mesh:AbstractMesh)=>boolean};
 async prewarmSight():Promise<void>{
  if(!perfFlag('sightGrid')||this.place==='observatory')return;
  const regions=this.sightRegions();if(!regions.length)return;
  return this.sightBuild??=SightGrid.build(this.worldMeshes,{exclude:mesh=>mesh.name.startsWith('GEN_SignatureFar'),isDead:()=>this.dead,regions}).then(sight=>{
   if(this.dead){sight?.dispose();return;}
   this.sight=sight;
   // Loading-time picks elsewhere may have filled Babylon's per-vertex caches as well.
   if(perfFlag('pickPointsRelease'))releasePickPoints(this.worldMeshes);
   if(sight)return this.warmSight(sight);
  });
 }
 /** 3-13: ask the grid the questions play will ask (chest height around each step toward its
  * spot) while loading still covers the scene, so the first approach runs compiled code. A cold
  * first query ran in the interpreter: one 96 ms frame on entering the book's radius. */
 private async warmSight(sight:SightGrid):Promise<void>{
  const origin=new Vector3(),target=new Vector3(),direction=new Vector3();
  const steps=[...hubSteps,...Object.values(countryDefinitions).flatMap(country=>country.steps)].filter(step=>step.place===this.place);
  let deadline=performance.now()+6;
  for(const step of steps){
   const x=step.at[0],z=step.at[1],y=groundHeight(this.world,z,x),radius=stepInteractionRadius(step);
   for(let i=0;i<48;i++){
    const angle=i*Math.PI/24,r=radius*(i%3===0?.35:i%3===1?.7:1);
    origin.set(x+Math.cos(angle)*r,y+1.2,z+Math.sin(angle)*r);target.set(x,y+.9,z);
    const length=target.subtractToRef(origin,direction).length();
    if(length>.6&&sight.covers(origin,target))sight.blocked(origin,direction.scaleInPlace(1/length),length-.45);
    if(performance.now()>deadline){await new Promise(resolve=>setTimeout(resolve,0));if(this.dead)return;deadline=performance.now()+6;}
   }
  }
 }
 /** Ground boxes around this place's interaction steps, 3 m wider than each step's radius. The
  * check runs only while the player is inside a step's radius and the target stands next to it;
  * a segment that leaves the boxes falls back to Babylon picking. Without the boxes the library
  * would index its 475k-triangle exterior shell (tens of MB) for rays that never reach it. */
 private sightRegions():SightRegion[]{
  const steps=[...hubSteps,...Object.values(countryDefinitions).flatMap(country=>country.steps)].filter(step=>step.place===this.place);
  return steps.map(step=>{const r=stepInteractionRadius(step)+3;return {minX:step.at[0]-r,maxX:step.at[0]+r,minZ:step.at[1]-r,maxZ:step.at[1]+r};});
 }
 private interactionBlocked(anchor:Vector3):boolean {
  if(this.place==='observatory')return false;
  // The answer only depends on the player and anchor positions over static world meshes, so
  // a player standing at a step does not re-pick every frame (it cost up to 46 ms per pick
  // with ~1 MB of garbage in the library, where shelves and books are dense triangle meshes).
  // Half a second bounds staleness if a world mesh is shown or hidden while standing still.
  const cached=this.blockedAt,position=this.player.position;
  const now=performance.now();
  if(cached&&perfFlag('pickCache')&&now-cached.at<500&&Vector3.DistanceSquared(cached.player,position)<4e-4&&Vector3.DistanceSquared(cached.anchor,anchor)<4e-4)return cached.blocked;
  const scratch=this.sightScratch??=(()=>{const origin=new Vector3(),direction=new Vector3();return {origin,direction,ray:new Ray(origin,direction),
   predicate:(mesh:AbstractMesh)=>this.worldMeshSet.has(mesh)&&mesh.isVisible&&mesh.isEnabled()&&!mesh.name.startsWith('GEN_SignatureFar')};})();
  const origin=scratch.origin.copyFromFloats(position.x,position.y+1.2,position.z),offset=anchor.subtractToRef(origin,scratch.direction),length=offset.length();
  const maxDistance=Math.max(0,length-.45);
  let blocked=false;
  if(length>.01&&maxDistance>.01){
   // Any hit within the ray length blocks; the ray's length bounds every triangle test, so
   // stopping at the first hit (fastCheck) gives the same answer as finding the closest one.
   offset.normalize();
   if(this.sight?.covers(origin,anchor))blocked=this.sight.blocked(origin,offset,maxDistance);
   else{
    scratch.ray.length=maxDistance;
    const pick=this.scene.pickWithRay(scratch.ray,scratch.predicate,perfFlag('pickCache'));
    blocked=Boolean(pick?.hit&&Number.isFinite(pick.distance)&&pick.distance<=maxDistance);
   }
  }
  if(cached){cached.player.copyFrom(position);cached.anchor.copyFrom(anchor);cached.blocked=blocked;cached.at=now;}
  else this.blockedAt={player:position.clone(),anchor:anchor.clone(),blocked,at:now};
  return blocked;
 }
 /** Wait (bounded) for the hub's small archive models, so they load and compile under the
  * loading screen instead of in the first second after the reveal. Load errors are already handled. */
 async settleArchiveAssets(timeoutMs=6000):Promise<void>{
  if(!this.archiveAssets.length)return;let timer=0;
  await Promise.race([Promise.all(this.archiveAssets),new Promise<void>(resolve=>{timer=window.setTimeout(resolve,timeoutMs);})]);window.clearTimeout(timer);
 }
 /** Compile the focus outline under the loading screen. Its first use mid-walk compiled a
  * shader and imported the shader code in the same frame (library walk: 100–240 ms hitch). */
 async prewarmOutline(timeoutMs=4000):Promise<void>{
  const outline=this.scene.getOutlineRenderer(),meshes=new Set<AbstractMesh>();
  for(const root of [this.book,this.cup,this.umbrella,this.snack])for(const mesh of root?.getChildMeshes()??[])meshes.add(mesh);
  // nearestInteractionMesh() picks among small world meshes.
  for(const mesh of this.worldMeshes)if(mesh.getTotalVertices()&&mesh.getBoundingInfo().boundingBox.extendSizeWorld.lengthSquared()<4)meshes.add(mesh);
  const subs=[...meshes].flatMap(mesh=>mesh.subMeshes??[]).filter(sub=>sub.getMaterial());
  const deadline=performance.now()+timeoutMs;
  for(;;){
   let ready=true;
   for(const sub of subs){
    ready=outline.isReady(sub,false)&&ready;
    const owner=sub.getMesh() as Mesh;if(owner.hasInstances||sub.getRenderingMesh().hasThinInstances)ready=outline.isReady(sub,true)&&ready;
   }
   if(ready||this.dead||performance.now()>deadline)return;
   await new Promise(resolve=>setTimeout(resolve,16));
  }
 }
 private nearestInteractionMesh(anchor:Vector3):AbstractMesh|undefined {
  let nearest:AbstractMesh|undefined,distanceSquared=4;
  for(const mesh of this.worldMeshes){
   if(!mesh.isEnabled()||!mesh.isVisible||!mesh.getTotalVertices())continue;
   const bounds=mesh.getBoundingInfo().boundingBox;
   if(bounds.extendSizeWorld.lengthSquared()>=4)continue;
   const candidate=Vector3.DistanceSquared(bounds.centerWorld,anchor);
   if(candidate<distanceSquared){nearest=mesh;distanceSquared=candidate;}
  }
  return nearest;
 }
 private objectActionAnchor(id:string):Vector3|undefined {
  id=motionId(id);
  if(id==='snack_pay'&&this.place==='gangnam')return this.paymentTerminal(id);
  if(this.place==='sg_kampong'){const at=id==='coffee_pay'?sgFurniture.terminal:id==='order'?sgFurniture.counter:id==='coffee_pick'?sgFurniture.pickup:['coffee_table','coffee_sit','coffee_down','coffee_collect','coffee_drink','snack_clean'].includes(id)?sgFurniture.table:id==='snack_pick'?sgFurniture.snack:undefined;if(at)return Vector3.FromArray([...at]);}

  if(['umbrella_counter','umbrella_collect'].includes(id))return Vector3.FromArray(SHOP_COUNTER_UMBRELLA);
  if(id==='snack_clean'&&this.place==='gangnam')return new Vector3(-45.46,.96,-16);
  if(id==='coffee_pay'||id==='order')return new Vector3(1.80,1.0805,2.0);
  return id==='book'?this.anchors.book:['book_table'].includes(id)?this.anchors.bookTable:
   id==='coffee_pick'?this.anchors.coffeePickup:['coffee_table','coffee_down','coffee_collect'].includes(id)?this.anchors.coffeeTable:id==='coffee_return'?this.anchors.coffeeReturn:undefined;
 }
 private objectContacts(b:TravelSceneBridge):ContactTargets|undefined {
  if(this.place==='library'&&(b.state.mode!=='hub'||b.state.hubIndex!==1&&!this.request))return;
  const state=b.state,r=activeProgress(state),held=handItem(state),req=this.approach.length?undefined:this.request,seated=state.mode!=='hub'&&r.seated;
  if(req?.kind==='clothe'){
   this.player.root.computeWorldMatrix(true);const matrix=this.player.root.getWorldMatrix(),phase=Math.min(1,this.actionTime/Math.max(.1,req.seconds)),lift=Math.sin(phase*Math.PI);
   const local=(x:number,y:number,z:number)=>Vector3.TransformCoordinates(new Vector3(x,y,z),matrix);
   if(this.player.firstPerson){
    if(motionId(req.id)==='coat'){
     const lift=smoothStep(phase/.15),sleeve=smoothStep((phase-.15)/.55),close=smoothStep((phase-.70)/.20),lower=smoothStep((phase-.90)/.10);
     const spread=.16*(1-close)+.045*close,height=1.02+.38*lift+.12*close-.04*lower;
     const reach=.24+.31*lift+.02*Math.sin(sleeve*Math.PI);
     return {right:local(spread,height,-reach),left:local(-spread,height,-reach)};
    }
    const lift=smoothStep(phase/.20),leftTug=smoothStep((phase-.20)/.275)*(1-smoothStep((phase-.43)/.045)),rightTug=smoothStep((phase-.475)/.275)*(1-smoothStep((phase-.705)/.045));
    const flex=phase>=.75?Math.sin((phase-.75)/.25*Math.PI*2)*.02:0;
    return {right:local(.12-.20*leftTug,1.02+.40*lift+flex,-.50+.04*leftTug),left:local(-.12+.20*rightTug,1.02+.40*lift-flex,-.50+.04*rightTug)};
   }
   if(motionId(req.id)==='coat')return {right:local(.13,1.02+.30*lift,-.20),left:local(-.13,1.02+.30*lift,-.20)};
   return {right:local(.10,1.00+.12*lift,-.27),left:local(.035,1.00+.11*lift,-.25)};
  }

  if(this.place==='sg_kampong'&&req?.id==='sg_tidy'){
   const phase=contactPhase(this.actionTime,0,req.seconds),actor=this.player.root.computeWorldMatrix(true),local=(x:number,y:number,z:number)=>Vector3.TransformCoordinates(new Vector3(x,y,z),actor);
   const snackStart=local(.18,.72,-.27),snackEnd=Vector3.FromArray([...sgFurniture.snack]);
   const snackAt=placePath(snackStart,snackEnd,Math.min(1,phase/.5));this.snack.position.copyFrom(snackAt);
   this.cup.setEnabled(true);this.cup.rotation.set(0,this.player.root.rotation.y,0);
   const cupPhase=Math.max(0,(phase-.32)/.68),cupAt=liftPath(this.anchors.coffeeTable,this.anchors.coffeeReturn,Math.max(0,(cupPhase-.28)/.55),.055);this.cup.position.copyFrom(cupAt);
   const rightGrip=Vector3.TransformNormal(new Vector3(.045,.045,0),Matrix.RotationY(this.player.root.rotation.y));
   const leftGrip=Vector3.TransformNormal(new Vector3(-.032,.075,0),Matrix.RotationY(this.player.root.rotation.y));
   const right=Vector3.Lerp(snackAt.add(rightGrip),local(.16,.65,-.23),smoothStep((phase-.40)/.30));
   const contact=smoothStep(cupPhase/.28)*(1-smoothStep((cupPhase-.83)/.17));
   return {right,left:Vector3.Lerp(local(-.16,.65,-.23),cupAt.add(leftGrip),contact)};
  }

  const accessory=req?.travelAction?.startsWith('hotDrink')||held==='hotDrink'?'hotDrink':req?.water||held==='water'?'water':req?.kind==='card'?'card':held==='snack'||motionId(req?.id)==='snack_pick'?'snack':(held==='umbrella'||motionId(req?.id)==='umbrella_pick'||motionId(req?.id)==='umbrella_collect')&&((this.place==='convenience'&&this.player.firstPerson)||!this.player.umbrellaHand||!!req&&['pick','place'].includes(req.kind))?'umbrella':null;
  if(accessory){
   this.player.root.computeWorldMatrix(true);const matrix=this.player.root.getWorldMatrix(),phase=req?contactPhase(this.actionTime,this.alignTime,req.seconds):0;
   const local=(x:number,y:number,z:number)=>Vector3.TransformCoordinates(new Vector3(x,y,z),matrix);
   const item=accessory==='hotDrink'?this.hotDrink:accessory==='water'?this.water:accessory==='card'?this.card:accessory==='snack'?this.snack:this.umbrella;
   const folded=accessory==='umbrella'&&this.place==='convenience'&&this.player.firstPerson;
   const carry=folded?local(.32,.99,-.27):this.player.firstPerson&&!seated?local(.21,1.22,-.39):local(.18,seated?(this.place==='sg_kampong'?.72:1.04):1.07,-.27),station=accessory==='hotDrink'?new Vector3(-51.45,1.25,-19.85):accessory==='water'?new Vector3(-2.82,.835,3.2):accessory==='snack'?(this.place==='sg_kampong'?Vector3.FromArray([...sgFurniture.snack]):new Vector3(-51.7,1.25,-20)):r.umbrella.placement==='table'?Vector3.FromArray(SHOP_COUNTER_UMBRELLA):new Vector3(-2.72,.52,2.72);
   let point=carry.clone(),left:Vector3|undefined,tilt=0,yaw=this.player.root.rotation.y;
   item.parent=null;item.rotationQuaternion=null;item.rotation.set(0,this.player.root.rotation.y,0);item.scaling.setAll(1);item.setEnabled(true);
   if(req?.kind==='pick')point=pickPath(station,carry,phase);
   if(req?.kind==='place'){
    const end=accessory==='hotDrink'?station:accessory==='water'?station:accessory==='snack'?(this.place==='sg_kampong'?Vector3.FromArray([...sgFurniture.table]):new Vector3(-45.46,.96,-16)):req.returnUmbrella?new Vector3(-2.72,.52,2.72):Vector3.FromArray(SHOP_COUNTER_UMBRELLA);
    point=placePath(accessory==='water'&&r.water==='tray'?station:carry,end,phase);
    // The hanging handle would clip the counter edge on a straight line; the umbrella is lifted over it.
    if(accessory==='umbrella'&&!req.returnUmbrella)point.y+=Math.sin(Math.PI*smoothStep((phase-.10)/.62))*.06;
   }
   if(accessory==='water'&&req?.water==='fill'){
    point=phase<.72?station.clone():pickPath(station,carry,(phase-.72)/.28);
    this.waterLiquid.setEnabled(true);this.waterLiquid.scaling.y=Math.min(1,phase/.70);this.waterLiquid.position.y=.01+.055*Math.min(1,phase/.70);
    if(phase<.72){item.position.copyFrom(point);return {right:new Vector3(-2.79,1.13,3.16),left:point.add(new Vector3(.035,.075,0))};}
   }
   if(req&&(req.kind==='drink'||req.kind==='eat')){
    const lift=phase<.25?smoothStep(phase/.25):phase>.78?1-smoothStep((phase-.78)/.22):1;
    tilt=accessory==='water'||accessory==='hotDrink'?-.65*lift:0;const rotation=Matrix.RotationYawPitchRoll(this.player.root.rotation.y,0,tilt);
    const rim=Vector3.TransformNormal(new Vector3(0,(accessory==='water'||accessory==='hotDrink') ? .152 : this.place==='sg_kampong'?.09:.14,0),rotation);
    point=Vector3.Lerp(carry,this.player.mouthPosition().subtract(rim),lift);item.rotation.z=tilt;
    if(this.player.firstPerson){point=this.firstPersonMouthPoint(phase,carry,carry,req.kind==='eat');tilt=accessory==='water'||accessory==='hotDrink'?(phase<.50?0:phase<.62?-.65*smoothStep((phase-.50)/.12):phase<.80?-.65:-.65*(1-smoothStep((phase-.80)/.20))):0;item.rotation.z=tilt;}
   }
   if(accessory==='card'){
    const terminal=this.place==='sg_kampong'?Vector3.FromArray([...sgFurniture.terminal]):motionId(req?.id)==='coffee_pay'?new Vector3(1.80,1.0805,2.0):motionId(req?.id)==='umbrella_pay'?new Vector3(2.10,SHOP_COUNTER_TOP+.0545,3.42):new Vector3(-51.7,1.265,-20);
    const pocket=local(.18,.88,-.12);point=phase<.55?liftPath(pocket,terminal,phase/.55,.045):phase<.70?terminal:liftPath(terminal,pocket,(phase-.70)/.30,.04);
    if(this.player.firstPerson){const reader=this.paymentTerminal(motionId(req?.id)).add(new Vector3(0,this.place==='convenience'?.0525:.0475,0));point=phase<.50?liftPath(pocket,reader,(phase-.15)/.35,.045):phase<.65?reader:liftPath(reader,pocket,(phase-.65)/.20,.04);item.setEnabled(phase>=.15&&phase<=.85);}
   }
   if(accessory==='umbrella'){
    const tableWeight=req?.kind==='place'&&!req.returnUmbrella?smoothStep((phase-.10)/.62):req?.kind==='pick'&&r.umbrella.placement==='table'?1-smoothStep((phase-.42)/.48):0;
    const carrying=req?.kind==='pick'?smoothStep((phase-.42)/.58):req?.kind==='place'?1-smoothStep(phase/.62):1;
    tilt=Math.PI/2*tableWeight-(folded ? .48*carrying : 0);
    yaw+=Math.atan2(Math.sin(Math.PI-yaw),Math.cos(Math.PI-yaw))*tableWeight;
    item.rotation.set(0,yaw,tilt);
   }
   const rotation=Matrix.RotationYawPitchRoll(yaw,0,tilt);
   const grip=accessory==='water'||accessory==='hotDrink'?new Vector3(.032,.075,0):accessory==='card'?new Vector3(.012,.015,0):accessory==='snack'?new Vector3(.045,this.place==='sg_kampong'?.045:.065,0):new Vector3(.014,.07,0);
   if(accessory==='umbrella'&&req?.kind==='open'){
    const t=this.umbrellaTime(b)/UMBRELLA_OPEN_SECONDS,push=t<.3?smoothStep(t/.3):t<.72?1:1-smoothStep((t-.72)/.28);
    left=Vector3.Lerp(local(-.18,1.06,-.22),point.add(new Vector3(-.025,.12+.32*Math.min(1,t/.72),0)),push);
   }
   item.position.copyFrom(point);item.computeWorldMatrix(true);
   let palm=point.add(Vector3.TransformNormal(grip,rotation));
   const restPalm=carry.add(Vector3.TransformNormal(grip,rotation));
   if(req?.kind==='pick')palm=Vector3.Lerp(restPalm,palm,smoothStep(phase/.42));
   if(req?.kind==='place')palm=Vector3.Lerp(palm,restPalm,smoothStep((phase-.72)/.28));
   return {right:palm,left,crouch:req?.kind==='pick'&&accessory==='umbrella'?.10:0,lean:this.place==='sg_kampong'&&req?.kind==='card'?.18*smoothStep(phase/.45)*(1-smoothStep((phase-.72)/.28)):this.player.firstPerson&&req?.kind==='card'?.30*smoothStep((phase-.15)/.30)*(1-smoothStep((phase-.65)/.20)):req&&['pick','place'].includes(req.kind)?bookReachLean(req.kind as 'pick'|'place',phase):0};
  }
  const book=state.mode==='hub',isBookAction=book&&!!req&&['book','book_table'].includes(motionId(req.id));
  const isCupAction=!!req&&(req.extraSip||['coffee_pick','coffee_table','coffee_down','coffee_collect','coffee_return','coffee_drink'].includes(motionId(req.id)));
  const root=book?this.book:this.cup;
  if(book?held!=='book'&&!isBookAction:held!=='coffee'&&!isCupAction)return;
  const phase=req?contactPhase(this.actionTime,this.alignTime,req.seconds):0;
  this.player.root.computeWorldMatrix(true);const actor=this.player.root.getWorldMatrix();
  const local=(x:number,y:number,z:number)=>Vector3.TransformCoordinates(new Vector3(x,y,z),actor);
  const carry=this.player.firstPerson&&!seated?local(book?0:.19,1.21,-.42):book?local(0,1.10,-.26):local(.17,seated?(this.place==='sg_kampong'?.73:1.04):1.10,-.25);
  const source=book?this.anchors.book:r.coffee.placement==='table'?this.anchors.coffeeTable:this.anchors.coffeePickup;
  const isPick=req&&(req.kind==='pick'||motionId(req.id)==='coffee_drink'&&r.coffee.placement==='table');
  const isPlace=req&&req.kind==='place';
  let point=carry.clone(),contact=1;
  const bookStartYaw=this.player.root.rotation.y;
  const bookYaw=isPlace?bookStartYaw+Math.atan2(Math.sin(-Math.PI/2-bookStartYaw),Math.cos(-Math.PI/2-bookStartYaw))*smoothStep((phase-.10)/.62):bookStartYaw;
  root.rotationQuaternion=null;root.rotation.set(0,book?bookYaw:this.player.root.rotation.y,0);root.scaling.setAll(1);root.setEnabled(true);
  if(isPick){point=pickPath(source,carry,phase);contact=smoothStep(phase/.42);if(book)root.rotation.y=this.player.root.rotation.y*smoothStep((phase-.42)/.48);}
  if(isPlace){const dest=book?this.anchors.bookTable:motionId(req.id)==='coffee_return'?this.anchors.coffeeReturn:this.anchors.coffeeTable;point=placePath(carry,dest,phase);contact=1-smoothStep((phase-.72)/.28);}
  if(req?.kind==='drink'){
   // The cup remains upright; the actual straw tip reaches the avatar mouth.
   const strawOffset=Vector3.TransformNormal(new Vector3(.0284,.265,0),Matrix.RotationY(this.player.root.rotation.y));
   const sip=this.player.mouthPosition().subtract(strawOffset),start=r.coffee.placement==='table'?this.anchors.coffeeTable:carry;
   if(phase<.22){point=start.clone();contact=smoothStep(phase/.22);}
   else if(phase<.48)point=liftPath(start,sip,(phase-.22)/.26,.03);
   else if(phase<.72)point=sip;
   else point=liftPath(sip,carry,(phase-.72)/.28,.02);
   if(this.player.firstPerson){point=this.firstPersonMouthPoint(phase,carry,start,false,true);contact=smoothStep(phase/.20);}
  }
  const onBook=(p:Vector3)=>point.add(Vector3.TransformNormal(p,Matrix.RotationY(root.rotation.y)));
  let left:Vector3|undefined,right:Vector3;
  if(book){
   this.bookHinge.rotation.z=0;
   right=onBook(new Vector3(.10,-.022,0));left=onBook(new Vector3(-.10,-.022,0));
   right=Vector3.Lerp(local(.10,1.078,-.26),right,contact);left=Vector3.Lerp(local(-.10,1.078,-.26),left,contact);
  }else {
   const grip=Vector3.TransformNormal(new Vector3(.032,.075,0),Matrix.RotationY(this.player.root.rotation.y));
   right=Vector3.Lerp(carry.add(grip),point.add(grip),contact);
  }
  root.position.copyFrom(point);root.computeWorldMatrix(true);
  const crouch=book?0:!seated&&req?Math.min(.12,Math.max(0,1.15-Math.min(right.y,left?.y??right.y))):0;
  const lean=req&&(isPick||isPlace)?bookReachLean(isPick?'pick':'place',phase):0;
  return {right,left,crouch,lean};
 }
 private umbrellaTime(b:TravelSceneBridge):number {
  if(this.request?.umbrellaToggle)return this.request.umbrellaToggle==='close'?Math.max(0,UMBRELLA_OPEN_SECONDS-this.actionTime):this.actionTime;
  return motionId(this.request?.id)==='umbrella_open'?Math.max(0,this.actionTime-this.alignTime):activeProgress(b.state).umbrella.open?UMBRELLA_OPEN_SECONDS:0;
 }
 /** A book on the shelf or table needs no hand transform or per-frame pose reset. */
 private restingBook?:number;
 private placeLibraryBook(b:TravelSceneBridge){
  const s=b.state;
  if(s.mode!=='hub'){this.book.setEnabled(false);this.restingBook=undefined;return;}
  if(s.hubIndex===1||this.request?.kind==='pick'||this.request?.kind==='place'){
   this.restingBook=undefined;
   this.objectContacts(b);
   if(s.hubIndex===1&&(this.player.firstPerson?b.photo||this.scenicCamera.active:!this.player.meshes.some(mesh=>mesh.isVisible)))this.book.setEnabled(false);
   return;
  }
  if(this.restingBook===s.hubIndex)return;
  this.restingBook=s.hubIndex;
  this.book.setEnabled(true);
  this.book.position.copyFrom(s.hubIndex===0?this.anchors.book:this.anchors.bookTable);
  this.book.rotation.set(0,s.hubIndex>=2?-Math.PI/2:0,0);
  this.bookHinge.rotation.z=0;
 }
 private placeItems(b:TravelSceneBridge){
  const s=b.state,r=activeProgress(s),st=currentStep(s),held=handItem(s),hand=this.player.handPosition();
  const position=(n:TransformNode,at:number[],on:boolean)=>{n.setEnabled(on);if(on){n.position.copyFromFloats(at[0],at[1],at[2]);n.rotation.set(0,0,0);}};
  const inHand=(n:TransformNode,on:boolean)=>{position(n,hand.asArray(),on);if(on)n.rotation.y=this.player.root.rotation.y;};
  this.book.setEnabled(false);
  position(this.cup,(r.coffee.placement==='table'?this.anchors.coffeeTable:r.coffee.placement==='returned'?this.anchors.coffeeReturn:this.anchors.coffeePickup).asArray(),(this.place==='cafe'||this.place==='sg_kampong')&&r.coffee.paid&&(r.coffee.readySeconds>=8||r.coffee.placement!=='shelf'));
  if(held==='coffee'){inHand(this.cup,true);this.cup.position.y-=.08;}this.coffeeLiquid.setEnabled(r.coffee.remaining>0);this.coffeeLiquid.scaling.y=r.coffee.remaining/3;this.coffeeLiquid.position.y=.01+.055*r.coffee.remaining/3;
  position(this.water,[-2.82,.835,3.2],this.place==='cafe');if(held==='water'){inHand(this.water,true);this.water.position.y-=.075;}this.waterLiquid.setEnabled(r.water==='full_hand'||r.water==='drunk_hand');this.waterLiquid.scaling.y=r.water==='drunk_hand'?.3:1;
  position(this.hotDrink,[-51.45,1.25,-19.85],this.place==='gangnam'&&motionId(st.id)==='return_library'&&r.hotDrink.placement!=='returned');if(held==='hotDrink'){inHand(this.hotDrink,true);this.hotDrink.position.y-=.075;}
  this.umbrella.parent=null;this.umbrella.rotationQuaternion=null;this.umbrella.scaling.setAll(1);
  position(this.umbrella,r.umbrella.placement==='table'?[...SHOP_COUNTER_UMBRELLA]:[-2.72,.52,2.72],this.place==='convenience'&&r.umbrella.placement!=='returned');
  if(held==='umbrella')inHand(this.umbrella,true);if(r.umbrella.placement==='table')this.umbrella.rotation.set(0,Math.PI,Math.PI/2);
  if(held==='umbrella'&&!(this.place==='convenience'&&this.player.firstPerson)&&this.player.umbrellaHand&&(!this.request||!['pick','place','card'].includes(this.request.kind))){
   const attach=umbrellaMotion.attachment;this.umbrella.parent=this.player.umbrellaHand;
   this.umbrella.position.copyFromFloats(attach.position[0],attach.position[1],attach.position[2]);
   this.umbrella.rotationQuaternion=Quaternion.FromArray(attach.rotation);
   this.umbrella.scaling.copyFromFloats(attach.scale[0],attach.scale[1],attach.scale[2]);
  }
  if(this.player.firstPerson&&!b.photo&&motionId(this.request?.id)==='umbrella_open'){
   const t=this.umbrellaTime(b)/UMBRELLA_OPEN_SECONDS;
   const weight=t<.30?1:1-smoothStep((t-.30)/.15);
   if(weight>0){
    const offset=this.camera.getDirection(new Vector3(.12,-.08,0)).scaleInPlace(weight);
    const parent=this.umbrella.parent;
    if(parent)Vector3.TransformNormalToRef(offset,parent.computeWorldMatrix(true).clone().invert(),offset);
    this.umbrella.position.addInPlace(offset);
   }
  }
  this.umbrellaModel.update(this.umbrellaTime(b));
  const color={sage:'#70836a',navy:'#34485a',sand:'#b8a078'}[r.umbrella.color];const cloth=this.mats.find(m=>m.name==='Travel umbrella fabric');cloth?.diffuseColor.copyFrom(Color3.FromHexString(color));
  position(this.snack,this.place==='sg_kampong'?[...sgFurniture.snack]:[-51.7,1.25,-20],(this.place==='gangnam'||this.place==='sg_kampong')&&r.snack.paid&&(r.snack.placement!=='returned'||this.place==='sg_kampong'));if(held==='snack')inHand(this.snack,true);this.bite.scaling.z=r.snack.bites>.0?.09:.15;const eating=motionId(this.request?.id)==='snack_eat',eatPhase=eating?Math.min(1,this.actionTime/Math.max(.1,this.request!.seconds)):0;
  const bitePhase=this.player.firstPerson?.60:.4;
  this.detailedSnack?.setEnabled(r.snack.bites===0&&(!eating||eatPhase<bitePhase));this.bittenPastry.setEnabled(!this.bittenSnack&&(r.snack.bites>0||eating&&eatPhase>=bitePhase));
this.bittenSnack?.setEnabled(r.snack.bites>0||eating&&eatPhase>=bitePhase);if(r.snack.bites>0)this.bite.setEnabled(false);
  inHand(this.card,this.request?.kind==='card');
  this.waterStream.setEnabled(this.place==='cafe'&&this.request?.water==='fill'&&this.actionTime<2.0);
  const req=this.approach.length?undefined:this.request,phase=req?Math.min(1,this.actionTime/Math.max(.01,req.seconds)):0;
  if(req?.kind==='pick'&&phase>.42){const item=req.travelAction==='hotDrinkPick'?this.hotDrink:req.water?this.water:motionId(st.id)==='book'?this.book:motionId(st.id).startsWith('coffee')?this.cup:motionId(st.id).startsWith('umbrella')?this.umbrella:motionId(st.id)==='snack_pick'?this.snack:undefined;if(item)inHand(item,true);}
  if(req?.kind==='drink'&&motionId(st.id)==='coffee_drink'&&phase>.25){inHand(this.cup,true);this.cup.position.y-=.08;}

  this.bookHinge.rotation.z=0;
  if(this.request?.kind==='drink'&&(held==='water'||held==='hotDrink'))(held==='hotDrink'?this.hotDrink:this.water).rotation.z=-.75*Math.sin(Math.PI*Math.min(1,this.actionTime/this.request.seconds));
  this.objectContacts(b);
  // The follow camera hides the avatar when squeezed against a wall. Keep held
  // props with that visibility decision instead of leaving a floating close-up.
  const hideHeld = this.player.firstPerson ? !!b.photo || this.scenicCamera.active : !this.player.meshes.some(mesh=>mesh.isVisible);
  if(hideHeld){
    const heldRoot=held==='book'?this.book:held==='coffee'?this.cup:held==='water'?this.water:held==='hotDrink'?this.hotDrink:held==='umbrella'?this.umbrella:held==='snack'?this.snack:undefined;
    heldRoot?.setEnabled(false);if(held==='snack')for(const puff of this.steam)puff.setEnabled(false);
  }
  void this.paused;
 }
 get busy(){return !!this.request||this.place==='apartment'&&!!this.bridge&&isInHomeBed(this.bridge.state);}
 get trafficStop(){return !!this.bridge&&crossingTrafficStop(currentStep(this.bridge.state).id,activeProgress(this.bridge.state).signalSeconds,activeProgress(this.bridge.state).crossingStarted);}
 /** The shop's four ceiling lamps add up to plain white on the umbrella and mat lying flat on the counter; they take one soft light instead. */
 private softenShopProps(){
  if(this.shopPropLight||this.place!=='convenience')return;
  const lamps=this.scene.lights.filter(light=>light.name==='Warm downlight');if(!lamps.length)return;
  const props=[...this.umbrella.getChildMeshes(),...this.shopProps];
  for(const lamp of lamps)lamp.excludedMeshes.push(...props);
  const fill=new HemisphericLight('Travel shop prop light',Vector3.Up(),this.scene);fill.intensity=.9;fill.groundColor.set(.35,.35,.35);fill.specular.set(0,0,0);fill.includedOnlyMeshes=props;this.shopPropLight=fill;
 }
 dispose(){this.shopPropLight?.dispose();this.signal?.dispose();this.dead=true;this.sight?.dispose();this.sight=undefined;this.serviceLight?.dispose();this.actors?.dispose();this.player.setContactProvider(undefined);this.player.setTravelUmbrella(undefined);this.player.setTravelPose(undefined,false);this.player.setBedPose(0);for(const puff of [...this.steam,...this.breath])puff.dispose();if(this.focused)this.focused.renderOutline=false;for(const r of this.roots)r.dispose();for(const c of this.containers)c.dispose();for(const m of this.mats)m.dispose(true,true);this.marker.dispose();for(const s of this.signs)s.root.dispose();}
}

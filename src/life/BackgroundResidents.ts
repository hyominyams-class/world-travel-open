import {castModelUrl,plazaModel,PlazaMotion} from './seoulCast';
import {blocksClothingView} from './actionViewClearance';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import {type AssetContainer,InstantiatedEntries} from '@babylonjs/core/assetContainer';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {GraphicsQuality} from './graphicsQuality';
import {findRoute,groundHeight,type NavWorld} from './navigation';
import {routeLengths,sampleCrowdRoute} from './crowdRoutes';
import {backgroundActivity,nearestBackgroundBlocker,strollPhase} from './backgroundActivity';
import type {Place} from './state';
import {ResidentWalkQuery} from './ResidentWalkQuery';
import {crowdModelUrl,crowdWardrobe,isVisitor,selectBackgroundResidents,type BackgroundResidentSpec,type CrowdWardrobe} from './climateWardrobe';
import {applyRigidSkin,buildRigidSkinTemplate,capLightLimit,warmRigidSkin,type RigidSkin,type RigidSkinTemplate} from './rigidCrowdSkin';
import {perfFlag} from './perfFlags';

type Person={pooled:boolean;motion?:PlazaMotion;spec:BackgroundResidentSpec;root:TransformNode;entries:InstantiatedEntries;nodes:Map<string,TransformNode>;meshes:AbstractMesh[];route:number[][];lengths:number[];distance:number;phase:number;age:number;visible:boolean;casting:boolean;offset:{x:number;z:number};sidestepping:boolean;umbrella?:TransformNode;rainHeld:boolean;phone?:AbstractMesh;activity:BackgroundResidentSpec['behavior'];moving:boolean;seed:number;skin?:RigidSkin;stroll?:{x:number;z:number;length:number};strollClock:number;along:number;strollBack?:boolean};
/** Decorative adult visitors and residents. Stable authored groups are independent
 * of quest/save state; no high-resolution Meshy pedestrian source is loaded. */
export class BackgroundResidents{
 private sources:AssetContainer[]=[];private wardrobe:CrowdWardrobe;private nextWardrobe?:CrowdWardrobe;private reloadGeneration=0;private phone?:PBRMaterial;private people:Person[]=[];private disposed=false;
 private propMaterials:PBRMaterial[]=[];
 /** 3-1 (`residentSkin`): one skinned mesh per person instead of ~26 part primitives. */
 private templates=new Map<AssetContainer,RigidSkinTemplate>();
 private prepareMaterial?:(material:PBRMaterial)=>void;private failedWardrobes=new Set<CrowdWardrobe>();
 private walkQuery:ResidentWalkQuery;
 private constructor(private world:NavWorld,private place:Place,private quality:GraphicsQuality,private shadow:ShadowGenerator,season:'summer'|'autumn'|'winter'){this.wardrobe=crowdWardrobe(place,season);this.walkQuery=new ResidentWalkQuery(world);}
 static async create(scene:Scene,place:Place,world:NavWorld,shadow:ShadowGenerator,isDead:()=>boolean,specs:BackgroundResidentSpec[]=[],quality:GraphicsQuality='standard',season:'summer'|'autumn'|'winter'='summer',plaza=false,rain=false,pooled=false){
  const residents=new BackgroundResidents(world,place,quality,shadow,season);scene.onDisposeObservable.addOnce(()=>residents.dispose());
  if(!specs.length)return residents;
  residents.plaza=plaza&&place==='cityhall';
  if(residents.plaza&&rain)residents.wardrobe='seoul-rain';
  // Replace one unique walking slot per Seoul route, without loading a seventh model.
  const slot=place==='cityhall'?0:place==='myeongdong'||place==='namsan'?5:undefined;
  const candidates=specs.filter(p=>p.model===slot);
  if(candidates.length===1&&candidates[0].behavior==='walk')residents.commuterSlot=slot;
  try{
   const assets=new Map<number,AssetContainer>();
   for(const model of new Set(specs.filter(p=>!pooled||!isVisitor(p)).map(p=>p.model))){
    const container=await residents.loadModel(residents.wardrobe,model,scene);
    if(residents.disposed||isDead()){container.dispose();residents.dispose();return residents;}
    residents.sources.push(container);assets.set(model,container);for(const mesh of container.meshes)mesh.receiveShadows=true;
    residents.template(container,model);
   }
   const phone=new PBRMaterial('EG visitor shared phone',scene);phone.albedoColor=Color3.FromHexString('#27343b');phone.roughness=.5;residents.propMaterials.push(phone);residents.phone=phone;
   for(const spec of specs){
    const delegated=pooled&&isVisitor(spec);
    const source=delegated?undefined:assets.get(spec.model);
    const entries=source?source.instantiateModelsToScene(n=>`EG resident ${spec.id} ${n}`,false,{doNotInstantiate:false}):new InstantiatedEntries();
    const root=new TransformNode(`EG resident ${spec.id}`,scene);
    for(const node of entries.rootNodes)node.parent=root;
    const skin=source?residents.skin(source,entries,`EG resident ${spec.id}`):undefined;
    const nodes=new Map<string,TransformNode>();
    for(const node of root.getChildTransformNodes())for(const name of ['Hips','Head','ArmLeft','ArmRight','ForearmLeft','ForearmRight','LegLeft','LegRight','ShinLeft','ShinRight'])if(node.name.endsWith(' '+name))nodes.set(name,node);
    const meshes=root.getChildMeshes();for(const mesh of meshes){mesh.isPickable=false;}
    let route:number[][]=[];
    if(spec.behavior==='walk'&&spec.route?.length){
     const anchors=spec.route;
     for(let i=0;i<anchors.length-1;i++){
      const a=anchors[i],b=anchors[i+1],part=findRoute(world,[a[0],0,a[1]],[b[0],0,b[1]]);
      if(part.length<2){route=[];break;}route.push(...(i?part.slice(1):part));
     }
     if(route.length>1)route.push(...route.slice(0,-1).reverse());
    }
    const p:Person={pooled:delegated,spec,root,entries,nodes,meshes,route,lengths:routeLengths(route),distance:0,phase:place==='eg_giza'&&!delegated?0:residents.people.length*1.37,age:1,visible:false,casting:false,offset:{x:0,z:0},sidestepping:false,rainHeld:false,activity:spec.behavior,moving:false,seed:residents.people.length,skin,stroll:residents.strollTarget(spec,specs,residents.people.length),strollClock:0,along:0};
    if(!delegated)residents.attachPhone(p);
    residents.people.push(p);root.setEnabled(false);residents.pose(p,0);
   }
  }catch(error){residents.dispose();throw error;}
  return residents;
 }
 private commuterSlot?:number;
 /** A short, clear walk away from the authored standing point (outdoor visitors only). */
 private strollTarget(spec:BackgroundResidentSpec,specs:readonly BackgroundResidentSpec[],seed:number){
  if(spec.behavior!=='look'&&spec.behavior!=='photo')return undefined;
  if(['observatory','cafe','library','convenience'].includes(this.place))return undefined;
  const [x0,z0]=spec.at;
  for(const radius of [3.2,2.5,1.8])for(let k=0;k<8;k++){
   const a=spec.yaw+Math.PI/2+(k+seed%3)*Math.PI/4,dx=Math.sin(a)*radius,dz=Math.cos(a)*radius;
   let clear=true;
   for(let i=1;i<=8&&clear;i++){
    const x=x0+dx*i/8,z=z0+dz*i/8;
    if(!this.walkQuery.valid(x,z))clear=false;
    for(const other of specs)if(other!==spec&&Math.hypot(other.at[0]-x,other.at[1]-z)<1.3)clear=false;
   }
   if(clear)return {x:dx,z:dz,length:radius};
  }
  return undefined;
 }
 private plaza=false;
 private async loadModel(wardrobe:CrowdWardrobe,model:number,scene:Scene){
  const id=this.plaza&&plazaModel(wardrobe,model);
  if(id){
   try{
    const asset=await LoadAssetContainerAsync(castModelUrl(id),scene);
    if(asset.meshes.some(m=>m.name.endsWith('SeoulLOD0'))&&asset.animationGroups.length>=2)return asset;
    asset.dispose();
   }catch(error){if(this.disposed)throw error;console.warn('Plaza model unavailable',id,error);}
   if(wardrobe==='seoul-rain')wardrobe='seoul-summer';
  }
  if(model===this.commuterSlot&&wardrobe.startsWith('seoul-')){
   try{
    const asset=await LoadAssetContainerAsync('/assets/characters/climate-crowd-v1/seoul-commuter-v1.glb',scene);
    for(const material of asset.materials)if(material instanceof PBRMaterial)capLightLimit(material,4);
    return asset;
   }catch(error){
    if(this.disposed)throw error;
    console.warn('Seoul commuter unavailable',error);
   }
  }
  return LoadAssetContainerAsync(crowdModelUrl(wardrobe,model),scene);
 }
 private castShadows=true;
 setShadowCasting(enabled:boolean){this.castShadows=enabled;}
 setQuality(quality:GraphicsQuality,shadow:ShadowGenerator){for(const p of this.people){for(const mesh of p.meshes)this.shadow.removeShadowCaster(mesh,false);p.casting=false;}this.quality=quality;this.shadow=shadow;}
 configureMaterials(prepare:(material:PBRMaterial)=>void){this.prepareMaterial=prepare;for(const source of this.sources)for(const material of source.materials)if(material instanceof PBRMaterial)prepare(material);for(const t of this.templates.values())this.prepareTemplate(t);}
 /** Template materials take the crowd setup, then keep its light limit (see capLightLimit). */
 private prepareTemplate(template:RigidSkinTemplate){this.prepareMaterial?.(template.material);capLightLimit(template.material);}
 /** Compile each skinned resident program (colour and shadow depth) under the loading screen. */
 async warm(){
  const seen=new Set<RigidSkinTemplate['material']>();
  for(const p of this.people){const mesh=p.skin?.mesh,material=mesh?.material as RigidSkinTemplate['material']|undefined;if(!mesh||!material||seen.has(material))continue;seen.add(material);await warmRigidSkin(mesh,this.castShadows?this.shadow:undefined);if(this.disposed)return;}
 }
 private template(container:AssetContainer,model:number,into=this.templates){
  if(!perfFlag('residentSkin'))return;
  const template=buildRigidSkinTemplate(container,`Crowd skin ${this.place} ${model}`);if(template)into.set(container,template);
 }
 private skin(source:AssetContainer,entries:InstantiatedEntries,prefix:string,templates=this.templates):RigidSkin|undefined{
  // Native glTF skin and its mesh are both owned by InstantiatedEntries.
  if(source.skeletons?.length){
   for(const root of entries.rootNodes)for(const mesh of root.getChildMeshes()){
    if(mesh instanceof Mesh&&mesh.skeleton)return {mesh,skeleton:mesh.skeleton,dispose(){}};
   }
  }
  const template=templates.get(source);if(!template)return undefined;
  const nodes=new Map<string,TransformNode>(),meshes:AbstractMesh[]=[];
  for(const root of entries.rootNodes)for(const node of [root,...root.getDescendants(false)])if(node instanceof TransformNode){if(node.name.startsWith(prefix+' '))nodes.set(node.name.slice(prefix.length+1),node);if('getTotalVertices' in node)meshes.push(node as AbstractMesh);}
  return applyRigidSkin(template,name=>nodes.get(name),prefix+' skin',meshes);
 }
 /** Only art changes on a seasonal switch. Routes, phase, pause and main scene
  * survive; a later request invalidates an unfinished asset load. */
 async setWardrobe(next:CrowdWardrobe,scene:Scene){
  if(this.disposed||next===this.nextWardrobe||this.people.some(p=>p.pooled))return;
  if(next===this.wardrobe||this.failedWardrobes.has(next)){
   if(this.nextWardrobe!==undefined){this.reloadGeneration++;this.nextWardrobe=undefined;}
   return;
  }
  this.nextWardrobe=next;
  const generation=++this.reloadGeneration;
  const loaded=new Map<number,AssetContainer>();
  const replacements:InstantiatedEntries[]=[];
  const nextTemplates=new Map<AssetContainer,RigidSkinTemplate>(),skins:(RigidSkin|undefined)[]=[];
  let prepared=false;
  try{
   for(const model of new Set(this.people.map(p=>p.spec.model))){
    const source=await this.loadModel(next,model,scene);
    loaded.set(model,source);
    if(this.disposed||generation!==this.reloadGeneration)return;
    for(const mesh of source.meshes)mesh.receiveShadows=true;
    // Built before the material hook so the clone carries no environment plugin.
    this.template(source,model,nextTemplates);
    for(const material of source.materials)if(material instanceof PBRMaterial)this.prepareMaterial?.(material);
    const template=nextTemplates.get(source);if(template)this.prepareTemplate(template);
   }
   for(const p of this.people){
    const source=loaded.get(p.spec.model)!;
    const entries=source.instantiateModelsToScene(n=>`EG resident ${p.spec.id} ${n}`,false,{doNotInstantiate:false});
    replacements.push(entries);skins.push(this.skin(source,entries,`EG resident ${p.spec.id}`,nextTemplates));
   }
   prepared=true;
  }catch(error){
   if(!this.disposed&&generation===this.reloadGeneration){
    this.failedWardrobes.add(next);
    console.warn('Seasonal background wardrobe unavailable',error);
   }
   return;
  }finally{
   if(generation===this.reloadGeneration)this.nextWardrobe=undefined;
   if(!prepared){
    for(const skin of skins)skin?.dispose();
    for(const entries of replacements)entries.dispose();
    for(const template of nextTemplates.values())template.dispose();
    for(const source of loaded.values())source.dispose();
   }
  }
  for(const [index,p] of this.people.entries()){
   for(const mesh of p.meshes)if(p.casting)this.shadow.removeShadowCaster(mesh,false);
   p.skin?.dispose();p.entries.dispose();p.entries=replacements[index];p.skin=skins[index];
   for(const node of p.entries.rootNodes)node.parent=p.root;
   p.nodes.clear();for(const node of p.root.getChildTransformNodes())for(const name of ['Hips','Head','ArmLeft','ArmRight','ForearmLeft','ForearmRight','LegLeft','LegRight','ShinLeft','ShinRight'])if(node.name.endsWith(' '+name))p.nodes.set(name,node);
   p.meshes=p.root.getChildMeshes();for(const mesh of p.meshes)mesh.isPickable=false;
   p.umbrella?.dispose();p.umbrella=undefined;p.rainHeld=false;p.phone=undefined;this.attachPhone(p);
   p.casting=false;this.pose(p,0);
  }
  const previous=this.sources;
  this.sources=[...loaded.values()];this.wardrobe=next;
  for(const template of this.templates.values())template.dispose();this.templates=nextTemplates;
  for(const source of previous)source.dispose();
 }
 private attachPhone(p:Person){
  p.motion=this.plaza&&p.meshes.some(m=>m.name.endsWith('SeoulLOD0'))?new PlazaMotion(p.entries,p.meshes):undefined;
  if(p.motion)return;
  if(!this.phone||!(p.spec.behavior==='photo'||this.place==='eg_giza'&&['walk','look'].includes(p.spec.behavior)))return;
  const hand=p.nodes.get('ForearmRight');if(!hand)return;
  const phone=MeshBuilder.CreateBox('Visitor camera phone',{width:.07,height:.12,depth:.012},p.root.getScene());phone.parent=hand;phone.position.set(0,-.23,.065);phone.material=this.phone;phone.isPickable=false;p.meshes.push(phone);p.phone=phone;
 }
 private pose(p:Person,dt:number){
  const spec=p.spec,onRoute=spec.behavior==='walk'&&p.route.length>1,walking=p.activity==='walk'&&p.moving;
  const point=onRoute?sampleCrowdRoute(p.route,p.lengths,p.distance):{x:spec.at[0],z:spec.at[1],yaw:spec.yaw};
  if(onRoute&&p.activity!=='walk'&&this.place==='eg_giza')point.yaw=Math.atan2(-90.0125-point.x,-308.4615-point.z);
  const seatedHip=(spec.seatHeight??.54)+.10;
  const sx=p.stroll?p.stroll.x*p.along:0,sz=p.stroll?p.stroll.z*p.along:0;
  if(p.stroll&&p.moving&&!onRoute)point.yaw=Math.atan2(p.stroll.x,p.stroll.z)+(p.activity==='walk'&&p.strollBack?Math.PI:0);
  const x=point.x+(onRoute?0:p.offset.x+sx),z=point.z+(onRoute?0:p.offset.z+sz);
  p.root.position.set(x,groundHeight(this.world,z,x)+(spec.behavior==='sit'?seatedHip-.91:0),z);
  const turn=Math.atan2(Math.sin(point.yaw-p.root.rotation.y),Math.cos(point.yaw-p.root.rotation.y));p.root.rotation.y+=dt>0?turn*Math.min(1,dt*5):turn;
  if(p.pooled)return;
  if(p.motion){p.motion.pose(walking,p.phase,p.distance);return;}
  const set=(name:string,x=0,z=0)=>{const node=p.nodes.get(name);if(node){node.rotationQuaternion=null;node.rotation.set(x,0,z);}};
  const stride=walking?Math.sin(p.distance*5)*.28:p.sidestepping?Math.sin(p.phase*7)*.20:0;
  set('LegLeft',stride);set('LegRight',-stride);set('ShinLeft',Math.max(0,-stride)*.6);set('ShinRight',Math.max(0,stride)*.6);
  set('ArmLeft',-stride,-.045);set('ArmRight',stride,.045);set('ForearmLeft',-.10);set('ForearmRight',-.10);
  const waiting=!walking&&!p.sidestepping&&p.activity!=='photo';
  const breath=Math.sin(p.phase*(1.3+.06*(p.seed%5)));
  const glance=waiting ? .14*Math.pow(Math.sin(p.phase*.54),5) : 0;
  set('Head',Math.sin(p.phase*.35)*.035+(waiting ? .018*breath : 0),waiting ? .018*Math.sin(p.phase*.71) : 0);
  const head=p.nodes.get('Head');if(head)head.rotation.y=p.activity==='look'&&this.place==='eg_giza'?Math.sin(p.phase*.5+p.seed)*.24:glance;
  p.phone?.setEnabled(p.activity==='photo'&&!p.sidestepping&&!p.rainHeld);
  if(spec.behavior==='sit'){set('LegLeft',-Math.PI/2);set('LegRight',-Math.PI/2);set('ShinLeft',Math.PI/2);set('ShinRight',Math.PI/2);for(const name of ['ShinLeft','ShinRight'])p.nodes.get(name)?.scaling.set(1,(seatedHip-.005)/.5125,1);set('ArmLeft',-.25);set('ArmRight',-.25);set('ForearmLeft',-.9);set('ForearmRight',-.9);}
  if(p.activity==='photo'&&!p.sidestepping){set('ArmLeft',-1.05,-.08);set('ArmRight',-1.15,.08);set('ForearmLeft',-.5);set('ForearmRight',-.5);}
  if(p.rainHeld){set('ArmRight',-.05);set('ForearmRight',-1.35);}
  if(spec.behavior==='work'||spec.behavior==='serve'){set('ArmRight',-.65+Math.sin(p.phase*.8)*.12);set('ForearmRight',-.8);set('ArmLeft',-.25);}
 }
 private rainUmbrella(p:Person){
  const scene=p.root.getScene(),root=new TransformNode('Background rain umbrella',scene);root.parent=p.root;root.position.set(.246,1.015,.259);
  const fabric=new PBRMaterial('Background umbrella fabric',scene);fabric.albedoColor=Color3.FromHexString(p.spec.model%2?'#6e655d':'#3d5968');fabric.roughness=.86;fabric.backFaceCulling=false;
  this.propMaterials.push(fabric);const pole=MeshBuilder.CreateCylinder('Background umbrella shaft',{height:1.00,diameter:.018,tessellation:8},scene);pole.parent=root;pole.position.y=.49;pole.material=this.phone??null;
  const positions:number[]=[],indices:number[]=[],n=16;
  for(const [radius,y]of [[0,1.15],[.36,1.06],[.60,.94]])for(let k=0;k<n;k++){const a=k*Math.PI*2/n;positions.push(Math.cos(a)*radius,y,Math.sin(a)*radius);}
  for(let ring=0;ring<2;ring++)for(let k=0;k<n;k++){const a=ring*n+k,b=ring*n+(k+1)%n;indices.push(a,b,b+n,a,b+n,a+n);}
  const canopy=new Mesh('Background rain canopy',scene),data=new VertexData();data.positions=positions;data.indices=indices;const normals:number[]=[];VertexData.ComputeNormals(positions,indices,normals);data.normals=normals;data.applyToMesh(canopy);canopy.parent=root;canopy.material=fabric;
  for(const mesh of root.getChildMeshes()){mesh.isPickable=false;p.meshes.push(mesh);}p.umbrella=root;
 }
 update(dt:number,viewer:Vector3,paused:boolean,player?:Vector3,mounted=false,raining=false,peers:readonly Vector3[]=[],clothingView=false){
  if(this.disposed)return;
  this.walkQuery.beginUpdate();
  const selected=new Set(selectBackgroundResidents(this.people.map(p=>({id:p.spec.id,distance:Vector3.Distance(viewer,p.root.position),visible:p.visible})),this.place,this.quality));
  const step=paused?0:Math.min(Math.max(dt,0),.1);
  let casters=0;
  for(const p of this.people){
   const rainHeld=!p.pooled&&!p.motion&&raining&&['walk','look','photo'].includes(p.spec.behavior);
   if(rainHeld&&!p.umbrella)this.rainUmbrella(p);
   if(rainHeld!==p.rainHeld){p.rainHeld=rainHeld;p.umbrella?.setEnabled(rainHeld);for(const mesh of p.meshes)if(mesh.name.includes('camera phone'))mesh.setEnabled(!rainHeld);this.pose(p,0);}
   const visible=selected.has(p.spec.id)&&!(clothingView&&player&&blocksClothingView(p.root.position,viewer,player)),distance=Vector3.Distance(viewer,p.root.position);
   if(visible)p.motion?.detail(distance);
   if(visible!==p.visible)p.root.setEnabled(visible);p.visible=visible;
   const casting=!p.pooled&&this.castShadows&&visible&&distance<22&&casters<(this.quality==='high'?4:2);if(casting)casters++;
   if(casting!==p.casting){for(const mesh of p.meshes)if(casting)this.shadow.addShadowCaster(mesh,false);else this.shadow.removeShadowCaster(mesh,false);p.casting=casting;}
   if(paused)continue;
   p.activity=backgroundActivity(p.spec.behavior,p.phase,p.seed,this.place==='eg_giza');p.moving=false;
   const blocker=nearestBackgroundBlocker(p.root.position,player,peers);
   const blocked=blocker&&Math.hypot(blocker.x-p.root.position.x,blocker.z-p.root.position.z)<(mounted&&blocker===player?2.8:1.3);
   p.sidestepping=false;
   if(p.spec.behavior!=='walk'&&p.spec.behavior!=='sit'&&p.spec.behavior!=='serve'){
    let x=0,z=0;
    if(blocker&&blocked){const dx=p.root.position.x-blocker.x,dz=p.root.position.z-blocker.z,len=Math.max(.01,Math.hypot(dx,dz)),gap=mounted&&blocker===player?1.55:.75;x=Math.max(-gap,Math.min(gap,p.offset.x+dx/len*.25));z=Math.max(-gap,Math.min(gap,p.offset.z+dz/len*.25));}
    const targetX=p.spec.at[0]+x+(p.stroll?p.stroll.x*p.along:0),targetZ=p.spec.at[1]+z+(p.stroll?p.stroll.z*p.along:0);
    // No displacement means the offset and sidestep flag cannot change, even
    // when the authored standing point is blocked. Avoid a full map query.
    if((x!==p.offset.x||z!==p.offset.z)&&this.walkQuery.valid(targetX,targetZ)){const amount=Math.min(1,step*3),oldX=p.offset.x,oldZ=p.offset.z;p.offset.x+=(x-oldX)*amount;p.offset.z+=(z-oldZ)*amount;p.sidestepping=Math.hypot(p.offset.x-oldX,p.offset.z-oldZ)>.002;}
   }
   if(p.route.length>1&&!blocked&&p.activity==='walk'){
    const gap=this.people.some(other=>other!==p&&other.spec.behavior==='walk'&&other.distance>p.distance&&Math.hypot(other.root.position.x-p.root.position.x,other.root.position.z-p.root.position.z)<1.2);
    if(!gap){const half=p.lengths[p.lengths.length-1]/2;
     const along=p.distance%half;
     const turn=Math.min(1,Math.min(along,half-along)/.75);
     p.distance+=step*(.9+p.seed%5*.055)*(.42+.58*turn);
     p.moving=true;}
   }
   if(p.stroll&&!p.sidestepping){
    // Hold the stroll while someone is in the way; resume once the path clears.
    const before=p.along;
    if(!blocked||!strollPhase(p.strollClock,p.seed,p.stroll.length).moving)p.strollClock+=step;
    const next=strollPhase(p.strollClock,p.seed,p.stroll.length);
    p.along=next.along;p.strollBack=next.along<before;
    if(next.moving&&p.along!==before){p.activity='walk';p.moving=true;p.distance+=Math.abs(p.along-before)*p.stroll.length;}
   }
   p.phase+=step;p.age+=step;
   if(p.visible&&p.age>=1/((p.motion||p.pooled)&&distance<12?30:distance<24?20:8)){this.pose(p,p.age);p.age=0;}
   else if(!p.visible&&p.age>.5&&p.route.length>1){
    // Update route coordinates for re-entry without posing a distant skeleton.
    const at=sampleCrowdRoute(p.route,p.lengths,p.distance);
    p.root.position.set(at.x,groundHeight(this.world,at.z,at.x),at.z);p.age=0;
   }
  }
 }
 get visibleAnchors(){return this.people.filter(p=>p.visible&&p.pooled);}
 get stats(){return{total:this.people.length,visible:this.people.filter(p=>p.visible).length,skinned:this.people.filter(p=>p.skin).length,modelLoads:this.sources.length,source:this.people.some(p=>p.motion)?'Seoul 24':'Blender tailored climate wardrobe',wardrobe:this.wardrobe,behaviors:Object.fromEntries(['walk','look','photo','sit','work','serve'].map(kind=>[kind,this.people.filter(p=>p.spec.behavior===kind).length])),activeBehaviors:Object.fromEntries(['walk','look','photo','sit','work','serve'].map(kind=>[kind,this.people.filter(p=>p.visible&&p.activity===kind).length]))};}
 dispose(){if(this.disposed)return;this.disposed=true;for(const p of this.people){for(const mesh of p.meshes)if(p.casting)this.shadow.removeShadowCaster(mesh,false);p.skin?.dispose();p.entries.dispose();p.root.dispose();}this.people=[];for(const template of this.templates.values())template.dispose();this.templates.clear();for(const source of this.sources)source.dispose();for(const m of this.propMaterials)m.dispose();this.sources=[];}
}

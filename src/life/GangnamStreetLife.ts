import {blocksClothingView} from './actionViewClearance';
import {SceneryMeshLods,type SceneryLodFamily} from './SceneryMeshLods';
import trafficLods from './trafficLods.generated.json';
import { applyRigidSkin, buildRigidSkinTemplate, capLightLimit, warmRigidSkin, type RigidSkin, type RigidSkinTemplate } from './rigidCrowdSkin';
import { perfFlag } from './perfFlags';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import { mustYieldAtCrossing, vehicleOnCrossing } from '../travel/crossing';
import type {GraphicsQuality} from './graphicsQuality';
import {crowdModelUrl} from './climateWardrobe';
import type { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {residentRange} from './climateWardrobe';
import { streetLengths, streetPose, playerInVehiclePath, advanceTraffic, reflectWalker, trafficEntryClear, type StreetPath } from './streetMotion';

type Route=StreetPath & {lengths:number[];total:number};
type Actor={travelled?:number;moving?:boolean;root:TransformNode;route:Route;distance:number;speed:number;vehicle:boolean;length:number;phase:number;limbs:TransformNode[];visible:boolean;poseClock:number;active:boolean;model:string;peers:Actor[];walkDirection:1|-1;walkLane:number};
const cars=[{id:'audi',length:4.6},{id:'coupe',length:4.55},{id:'jeep',length:4.5}];
/** Shared Blender models; background traffic and pedestrians never own quest state. */
export class GangnamStreetLife {
 geometryLods?:SceneryMeshLods;
 private containers:AssetContainer[]=[];
 private actors:Actor[]=[];
 private emissions:{material:PBRMaterial;color:ReturnType<PBRMaterial['emissiveColor']['clone']>}[]=[];
 private seconds=0;private quality:GraphicsQuality='standard';
 private extraMaterials:PBRMaterial[]=[];
 private scarfSources:Mesh[]=[];
 /** 3-1 (`walkerSkin`): one rigidly skinned mesh per walker model, and per walker. */
 private skinTemplates=new Map<AssetContainer,RigidSkinTemplate>();private skins:RigidSkin[]=[];
 private headlights:SpotLight[]=[];
 private night=0;
 static async create(scene:Scene,cancelled:()=>boolean,quality:GraphicsQuality='standard') {
  const life=new GangnamStreetLife();life.quality=quality;life.geometryLods=new SceneryMeshLods(scene,{inheritSourceLights:true,deferLoading:true});
  try {
   const base='/assets/life/gangnam-street-v4';
   const response=await fetch(`${base}/routes.json`);if(!response.ok)throw Error('Street routes unavailable');
   const data: {traffic:StreetPath[];walk:StreetPath[]}=await response.json();
   const roads=scene.meshes.filter(m=>/asphalt|paving|road|stone/i.test(m.material?.name??''));
   for(let i=0;i<4;i++){const light=new SpotLight('Traffic dipped headlight '+i,Vector3.Zero(),new Vector3(0,-.16,1),Math.PI/4,2,scene);light.diffuse=new Color3(.88,.94,1);light.intensity=0;light.range=18;light.renderPriority=3;light.includedOnlyMeshes=roads;life.headlights.push(light);}
   for(const kind of ['facades','walker',...cars.map(c=>c.id),'bus']){
    const car=cars.find(c=>c.id===kind),carIndex=cars.findIndex(c=>c.id===kind);
    const url=car?`/assets/life/traffic-meshy-v1/${kind}.glb`:kind==='facades'?'/assets/life/gangnam-facade-v5/upper-signs.glb':`${base}/${kind}.glb`;
    const variants:AssetContainer[]=[];
    if(kind==='walker'){for(let model=0;model<6;model++){const source=await LoadAssetContainerAsync(crowdModelUrl('seoul-winter',model),scene);variants.push(source);life.containers.push(source);for(const mesh of source.meshes)mesh.receiveShadows=false;
     if(perfFlag('walkerSkin')){const template=buildRigidSkinTemplate(source,`Street walker skin ${model}`);if(template){capLightLimit(template.material,4);life.skinTemplates.set(source,template);}}}}
    const asset=kind==='walker'?variants[0]:await LoadAssetContainerAsync(url,scene);if(kind!=='walker')life.containers.push(asset);
    if(cancelled()){life.dispose();return life;}
    for(const m of asset.materials)if(m instanceof PBRMaterial){m.maxSimultaneousLights=4;life.emissions.push({material:m,color:m.emissiveColor.clone()});}
    if(kind==='facades'){asset.addAllToScene();const counts=new Map<string,number>();for(const m of asset.meshes){m.isPickable=false;if(!m.name.startsWith('Commercial sign '))continue;const key=m.name.replace(/\.\d+$/,'');const count=counts.get(key)??0;counts.set(key,count+1);if(count>=2)m.setEnabled(false);}continue;}
    const paths=kind==='walker'?data.walk:data.traffic,renderInstances:AbstractMesh[]=[];
    paths.forEach((path,index)=>{
     const lengths=streetLengths(path.points),route={...path,lengths,total:lengths.at(-1)!};
     const count=kind==='walker'?14:car?20:3;
     for(let i=0;i<count;i++){
      // Keep the original traffic density; distribute models across shared slots.
      // Jeep's dense source retains more geometry; use one per corridor.
      if(car&&(i===(3+index*4)%20?2:(i+index)%2)!==carIndex)continue;
      const source=kind==='walker'?variants[(i+index)%variants.length]:asset;
      const instance=source.instantiateModelsToScene(n=>`Street ${kind} ${index}-${i} ${n}`,false,{doNotInstantiate:false});
      const root=new TransformNode(`Street actor ${kind} ${index}-${i}`,scene);
      for(const n of instance.rootNodes)n.parent=root;
      const template=kind==='walker'?life.skinTemplates.get(source):undefined;
      if(template){
       const prefix=`Street ${kind} ${index}-${i} `,nodes=new Map<string,TransformNode>();
       for(const n of root.getDescendants(false))if(n instanceof TransformNode&&n.name.startsWith(prefix))nodes.set(n.name.slice(prefix.length),n);
       const skin=applyRigidSkin(template,name=>nodes.get(name),`Street walker ${index}-${i} skin`,root.getChildMeshes());if(skin)life.skins.push(skin);
      }
      for(const m of root.getChildMeshes()){m.isPickable=false;renderInstances.push(m);}
      const vehicle=kind!=='walker';

      const a:Actor={root,route,distance:route.total*(kind==='bus'?(i+.35)/count:(i+.7)/count),speed:vehicle?7.2:1.05+index*.08,vehicle,length:kind==='bus'?10:car?.length??1,phase:i*1.9,limbs:root.getChildTransformNodes().filter(n=>/ArmLeft|ArmRight|LegLeft|LegRight/.test(n.name)),visible:true,poseClock:0,active:true,model:kind,peers:[],walkDirection:i%2===0?1:-1,walkLane:i%2===0?.18:-.18};
      life.actors.push(a);life.place(a,0);
     }
    });
    const family=(trafficLods.families as Record<string,SceneryLodFamily|undefined>)[kind];
    if(family)life.geometryLods.register(family,asset,renderInstances);
   }
   for(const a of life.actors)a.peers=life.actors.filter(other=>other!==a&&other.vehicle===a.vehicle&&other.route.sourceWays[0]===a.route.sourceWays[0]);
   return life;
  }catch(error){life.dispose();throw error;}
 }
 private place(a:Actor,dt:number){
  const p=streetPose(a.route.points,a.route.lengths,a.distance);
  if(a.vehicle){a.root.position.set(p.x,p.y,p.z);a.root.rotation.y=p.yaw;}
  else{
   a.root.position.set(p.x+Math.cos(p.yaw)*a.walkLane,p.y,p.z-Math.sin(p.yaw)*a.walkLane);
   const target=p.yaw+(a.walkDirection===-1?Math.PI:0);
   const turn=Math.atan2(Math.sin(target-a.root.rotation.y),Math.cos(target-a.root.rotation.y));
   a.root.rotation.y+=dt>0?turn*Math.min(1,dt*7):turn;
  }
  if(!a.vehicle){
   a.poseClock+=dt;
   // Lower animation update rate at distance, without translucent ghost people.
   if(a.poseClock>=1/15||dt===0){
    const stride=Math.sin(a.distance*5.2+a.phase)*.32;
    for(const limb of a.limbs){const left=/Left/.test(limb.name),arm=/Arm/.test(limb.name);limb.rotationQuaternion=null;limb.rotation.x=stride*(left?1:-1)*(arm?-1:1);}
    a.poseClock=0;
   }
  }
 }
 update(dt:number,camera:Vector3,player:Vector3,paused:boolean,signalStop=false,clothingView=false){
  const step=paused?0:Math.min(.15,Math.max(0,dt));this.seconds+=step;
  const nearbyWalkers=new Set(this.actors.filter(a=>!a.vehicle).sort((a,b)=>Vector3.DistanceSquared(a.root.position,camera)-Vector3.DistanceSquared(b.root.position,camera)).slice(0,this.quality==='high'?10:7));
  for(const a of this.actors){
   const p=streetPose(a.route.points,a.route.lengths,a.distance),radius=a.vehicle?180:65;
   let speed=a.speed;
   if(a.vehicle){
    if(signalStop&&mustYieldAtCrossing(p,a.length)||playerInVehiclePath(p,player))speed=0;
    // Same one-way corridor: preserve room for a lead bus or a vehicle yielding.
    for(const other of a.peers)if(other.active){
     const gap=other.distance-a.distance;if(gap>0&&gap<(a.length+other.length)/2+5)speed=0;
    }
   }
   if(a.vehicle){
    const others=a.peers;
    const canEnter=trafficEntryClear(a.route.points,camera,radius,a.length,others);
    const next=advanceTraffic(a.distance,a.route.total,a.active,step,speed,canEnter);
    a.distance=next.distance;a.active=next.active;
   }else{
    const walkingSpeed=!clothingView&&Math.hypot(p.x-player.x,p.z-player.z)<.85?0:speed;
    const next=reflectWalker(a.distance,a.route.total,step,walkingSpeed,a.walkDirection);
    if(step>0){
     a.moving=walkingSpeed>0;
     a.travelled=(a.travelled??a.distance)+walkingSpeed*step;
    }
    a.distance=next.distance;a.walkDirection=next.direction;
   }
   const moved=streetPose(a.route.points,a.route.lengths,a.distance);
   const distance=Math.hypot(moved.x-camera.x,moved.z-camera.z);a.visible=a.active&&(a.vehicle||nearbyWalkers.has(a))&&distance<(a.vehicle?radius+(a.visible?8:0):residentRange(this.quality,a.visible))&&!(clothingView&&!a.vehicle&&blocksClothingView(moved,camera,player));if(a.root.isEnabled()!==a.visible)a.root.setEnabled(a.visible);
   if(a.visible||clothingView&&!a.vehicle)this.place(a,step);
  }
  const nearby=this.actors.filter(a=>a.vehicle&&a.visible).sort((a,b)=>Vector3.DistanceSquared(a.root.position,camera)-Vector3.DistanceSquared(b.root.position,camera)).slice(0,2);
  for(let i=0;i<this.headlights.length;i++){const lamp=this.headlights[i],a=nearby[Math.floor(i/2)];lamp.intensity=a?this.night*7:0;if(!a)continue;const yaw=a.root.rotation.y,side=i%2===0?-.65:.65,front=a.length*.45;lamp.position.set(a.root.position.x+Math.sin(yaw)*front+Math.cos(yaw)*side,a.root.position.y+.65,a.root.position.z+Math.cos(yaw)*front-Math.sin(yaw)*side);lamp.direction.set(Math.sin(yaw),-.15,Math.cos(yaw)).normalize();}
 }
 setQuality(quality:GraphicsQuality){this.quality=quality;}
 get visibleAnchors(){
  return this.actors.filter(a=>!a.vehicle&&a.visible).map(a=>({root:a.root,distance:a.travelled??a.distance,phase:a.phase+this.seconds,moving:a.moving??true}));
 }
 get walkingPositions(){return this.actors.filter(a=>!a.vehicle&&a.visible).map(a=>a.root.position);}
 setNight(night:number){this.night=night;for(const {material,color} of this.emissions)material.emissiveColor=color.scale(.08+night*1.18);}
 get crossingClear(){return !this.actors.some(a=>a.vehicle&&a.active&&vehicleOnCrossing(streetPose(a.route.points,a.route.lengths,a.distance),a.length));}
 get stats(){return {total:this.actors.length,visible:this.actors.filter(a=>a.visible).length,vehicles:this.actors.filter(a=>a.vehicle).length,walkers:this.actors.filter(a=>!a.vehicle).length,waitingAtEntry:this.actors.filter(a=>!a.active).length,models:Object.fromEntries([...new Set(this.actors.map(a=>a.model))].map(model=>[model,this.actors.filter(a=>a.model===model).length])),seconds:this.seconds,visiblePositions:this.actors.filter(a=>a.visible).map(a=>({model:a.model,vehicle:a.vehicle,position:a.root.position.asArray(),distance:a.distance}))};}
 /** Compile the skinned walker programs while the loading screen covers the scene. */
 async warm(){for(const template of this.skinTemplates.values()){const mesh=this.skins.find(s=>s.mesh.material===template.material)?.mesh;if(mesh)await warmRigidSkin(mesh,undefined);}}
 dispose(){for(const skin of this.skins)skin.dispose();this.skins=[];for(const template of this.skinTemplates.values())template.dispose();this.skinTemplates.clear();this.geometryLods?.dispose();for(const light of this.headlights)light.dispose();for(const a of this.actors)a.root.dispose();this.actors=[];for(const m of this.scarfSources)m.dispose();for(const c of this.containers)c.dispose();for(const m of this.extraMaterials)m.dispose();this.containers=[];this.emissions=[];}
}

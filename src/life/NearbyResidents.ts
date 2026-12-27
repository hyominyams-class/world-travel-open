import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {AssetContainer,InstantiatedEntries} from '@babylonjs/core/assetContainer';
import type {BackgroundResidentSpec,CrowdWardrobe} from './climateWardrobe';
import {PlazaMotion,castModelUrl,plazaLooks} from './seoulCast';

export type ResidentAnchor={
 root:TransformNode;
 distance:number;
 phase:number;
 spec?:BackgroundResidentSpec;
 moving:boolean;
};
type Slot={
 entries:InstantiatedEntries;
 model:TransformNode;
 motion:PlazaMotion;
 owner?:TransformNode;
 hidden:Map<AbstractMesh,boolean>;
 age:number;
};
type Look={id:string;asset:AssetContainer;slots:Slot[]};
function release(slot:Slot){
 for(const [mesh,visible] of slot.hidden)if(!mesh.isDisposed())mesh.isVisible=visible;
 slot.hidden.clear();
 slot.motion.reset();
 slot.owner=undefined;
 slot.model.setEnabled(false);
}
function discard(looks:Look[]){
 for(const look of looks){
  for(const slot of look.slots){
   release(slot);
   slot.entries.dispose();
   slot.model.dispose();
  }
  look.asset.dispose();
 }
}

/** The route actor owns its look for life. Only the render instance can be recycled. */
export class NearbyResidents{
 private generation=0;
 private wanted?:CrowdWardrobe;
 private looks:Look[]=[];
 private readonly identity=new WeakMap<TransformNode,number>();
 private readonly active=new Map<TransformNode,Slot>();
 private disposed=false;
 constructor(private scene:Scene,private readonly slots:readonly number[]=[0,1,2,3,4,5]){
  scene.onDisposeObservable.addOnce(()=>this.dispose());
 }
 async select(wardrobe:CrowdWardrobe){
  if(this.disposed||wardrobe===this.wanted||!Object.hasOwn(plazaLooks,wardrobe))return;
  this.wanted=wardrobe;
  const token=++this.generation;
  const next:Look[]=[];
  try{
   for(const index of this.slots){
    const id=plazaLooks[wardrobe as keyof typeof plazaLooks][index];
    const asset=await LoadAssetContainerAsync(castModelUrl(id),this.scene);
    if(this.generation!==token){asset.dispose();return;}
    const look:Look={id,asset,slots:[]};
    next.push(look);
    this.createSlot(look);
   }
   this.active.clear();
   discard(this.looks);
   this.looks=next;
  }catch(error){
   if(token===this.generation)console.warn('Resident wardrobe unavailable',error);
  }finally{if(next!==this.looks)discard(next);}
 }
 private createSlot(look:Look){
  const model=new TransformNode('Near resident '+look.id,this.scene);
  model.setEnabled(false);
  let entries:InstantiatedEntries|undefined;
  try{
   entries=look.asset.instantiateModelsToScene(name=>look.id+' '+name,false,{doNotInstantiate:false});
   for(const node of entries.rootNodes)node.parent=model;
   const meshes=model.getChildMeshes();
   for(const mesh of meshes){mesh.isPickable=false;mesh.receiveShadows=true;}
   const slot:Slot={entries,model,motion:new PlazaMotion(entries,meshes),hidden:new Map(),age:1};
   look.slots.push(slot);
   return slot;
  }catch(error){
   entries?.dispose();model.dispose();throw error;
  }
 }
 get ready(){return this.looks.length>0;}
 private choose({root,spec}:ResidentAnchor){
  const remembered=this.identity.get(root);
  if(remembered!==undefined)return remembered;
  // The camera slot is stable even if its holder changes to an umbrella in rain.
  const camera=this.slots.indexOf(5);
  if(spec?.behavior==='photo'&&camera>=0){
   const occupied=this.looks[camera].slots.some(s=>s.owner&&Vector3.DistanceSquared(root.position,s.owner.position)<18*18);
   if(!occupied||this.looks.length===1){
    this.identity.set(root,camera);
    return camera;
   }
  }
  // Spread repeats apart when more than six actors share the street.
  let best=0,gap=-1;
  for(const [i,look] of this.looks.entries()){
   if(spec&&i===camera)continue;
   let nearest=Infinity;
   for(const s of look.slots)if(s.owner)nearest=Math.min(nearest,Vector3.DistanceSquared(root.position,s.owner.position));
   if(nearest>gap){gap=nearest;best=i;}
  }
  this.identity.set(root,best);
  return best;
 }
 update(dt:number,viewer:Vector3,anchors:ResidentAnchor[]){
  if(!this.looks.length)return;
  const visible=anchors.filter(a=>a.root.isEnabled());
  // Spend the full mesh budget on the closest two actors.
  let first=Infinity,second=Infinity;
  let nearest:ResidentAnchor|undefined,runnerUp:ResidentAnchor|undefined;
  for(const a of visible){
   const distance=Vector3.DistanceSquared(viewer,a.root.position);
   if(distance<first){runnerUp=nearest;second=first;first=distance;nearest=a;}
   else if(distance<second){second=distance;runnerUp=a;}
  }
  const selected=new Set(visible.map(a=>a.root));
  for(const [root,slot] of this.active)if(!selected.has(root)){
   release(slot);
   this.active.delete(root);
  }
  for(const a of visible){
   let slot=this.active.get(a.root);
   if(!slot){
    const look=this.looks[this.choose(a)];
    slot=look.slots.find(s=>!s.owner)??this.createSlot(look);
    slot.owner=a.root;
    slot.motion.bindActor(a.root.name);
    slot.age=1;
    slot.model.setEnabled(true);
    this.active.set(a.root,slot);
   }
   // Legacy rain props may be attached after the actor first becomes visible.
   if(!a.spec)for(const mesh of a.root.getChildMeshes()){
    if(!slot.hidden.has(mesh))slot.hidden.set(mesh,mesh.isVisible);
    mesh.isVisible=false;
   }
   const d=Vector3.Distance(viewer,a.root.position);
   slot.model.position.copyFrom(a.root.position);
   slot.model.rotation.copyFrom(a.root.rotation);
   slot.motion.detail(a===nearest||a===runnerUp?d:Math.max(9,d));
   slot.age+=dt;
   if(slot.age>=(d<12?1/30:d<25?1/18:1/8)){
    slot.motion.pose(a.moving,a.phase,a.distance);
    slot.age=0;
   }
  }
 }
 get count(){return this.active.size;}
 dispose(){
  this.disposed=true;this.generation++;
  this.active.clear();discard(this.looks);this.looks=[];
 }
}

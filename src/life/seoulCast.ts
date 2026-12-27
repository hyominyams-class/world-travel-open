import {ResidentIdle} from './ResidentIdle';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {InstantiatedEntries} from '@babylonjs/core/assetContainer';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {AnimationGroup} from '@babylonjs/core/Animations/animationGroup';
import type {CrowdWardrobe} from './climateWardrobe';

// Stable body and face order across weather: MA, FB, MB, FA, FA, MA.
// Slots 0–3 walk in the plaza, 4 observes and 5 takes photos when equipped.
export const plazaLooks={
 'seoul-summer':['M11','F02','M02','F01','F03','M01'],
 'seoul-autumn':['M05','F04','M04','F11','F05','M03'],
 'seoul-rain':['M06','F12','M08','F06','F07','M07'],
 'seoul-winter':['M09','F09','M12','F08','F10','M10'],
 // Egypt: a galabeya and turban, two hijab wearers and a bucket-hat traveller with two summer tourists.
 'egypt-visitor':['EGM1','EGF1','M02','EGF2','F03','EGM2'],
} as const;
export function castModelUrl(id:string){
 return (id.startsWith('EG')?'/assets/characters/egypt-cast/':'/assets/characters/seoul24/')+id+'.glb';
}
export function plazaModel(wardrobe:CrowdWardrobe,index:number){
 return Object.hasOwn(plazaLooks,wardrobe)?plazaLooks[wardrobe as keyof typeof plazaLooks][index]:undefined;
}
export function plazaDetail(distance:number,previous=-1){
 // A planted step or moving camera can cross the same boundary several frames in a row.
 if(distance<8||(previous===0&&distance<8.75))return 0;
 if(distance<25||(previous===1&&distance<26.5))return 1;
 return 2;
}

export class PlazaMotion{
 private active?:AnimationGroup;
 private readonly idle:ResidentIdle;
 bindActor(id:string){this.idle.bind(id);}
 private readonly stride:number;
 private transition?:{start:number;nodes:{node:TransformNode;position:Vector3;rotation:Quaternion}[]};
 private lastWalk=-Infinity;
 reset(){
  this.active?.stop();
  this.active=undefined;
  this.transition=undefined;
  this.lastWalk=-Infinity;
 }
 private level=-1;
 private readonly walk:AnimationGroup;
 private readonly photoRest?:AnimationGroup;
 private readonly action:AnimationGroup;
 private readonly levels:AbstractMesh[];
 constructor(entries:InstantiatedEntries,meshes:AbstractMesh[]){
  this.levels=[0,1,2].map(i=>meshes.find(m=>m.name.endsWith('SeoulLOD'+i))!);
  // Average backward sole travel per full cycle, normalized by the rig's forward scale.
  const rig=entries.rootNodes.flatMap(n=>[n,...n.getDescendants(false)]).find(n=>n.name.endsWith('Seoul')||n.name.endsWith('Sora'));
  if(!(rig instanceof TransformNode))throw Error('Missing resident rig');
  this.idle=new ResidentIdle(rig);
  this.stride=Math.abs(rig.scaling.z)*(rig.name.endsWith('Sora') ? .605 : .613);
  const groups=entries.animationGroups;
  this.walk=groups.find(g=>g.name.endsWith('Walk')&&!g.name.endsWith('RainWalk'))!;
  this.action=groups.find(g=>g!==this.walk&&!g.name.endsWith('Idle'))!;
  if(!this.walk||!this.action||this.levels.some(m=>!m))throw Error('Incomplete plaza model');
  if(this.action.name.endsWith('Photo'))this.photoRest=groups.find(g=>g.name.endsWith('Idle'));
  this.detail(0);
 }
 detail(distance:number){
  const level=plazaDetail(distance,this.level);
  if(level===this.level)return;
  this.level=level;
  this.levels.forEach((m,i)=>m.setEnabled(i===level));
 }
 pose(walking:boolean,phase:number,distance:number){
  if(walking)this.lastWalk=phase;
  // A brief obstruction should hold the planted step, not start a prop action.
  const stepping=walking||phase-this.lastWalk<.32;
  // Run the shutter once, lower the camera, then rest before the next shot.
  const photoClock=phase%10.8;
  const resting=this.photoRest&&(photoClock<.8||photoClock>=5.35);
  const clip=stepping?this.walk:resting?this.photoRest!:this.action;
  if(clip!==this.active){
   if(this.active){
    const targets=new Set(clip.targetedAnimations.map(t=>t.target));
    const nodes=[];
    for(const node of targets)if(node instanceof TransformNode&&node.rotationQuaternion){
     nodes.push({node,position:node.position.clone(),rotation:node.rotationQuaternion.clone()});
    }
    this.transition={start:phase,nodes};
    this.active.stop();
   }
   clip.start(true);clip.pause();this.active=clip;
  }
  const span=clip.to-clip.from;
  const fps=clip.targetedAnimations[0].animation.framePerSecond;
  // The long prop clips start and end in locomotion. Sample just their stationary section.
  const cycle=stepping?distance/this.stride:phase*fps/span;
  const t=cycle-Math.floor(cycle);
  // Stay inside source frames 109–226, including at the turnaround.
  let u=(!stepping && span/fps>8) ? (167-57*Math.cos(2*Math.PI*t))*fps/(30*span) : t;
  if(clip===this.action&&this.photoRest){
   // Frames 109–226 of the 30 Hz camera take have both feet planted.
   const frame=photoClock<2.35?109+42*(photoClock-.8)/1.55:
    photoClock<3.65?151+25*(photoClock-2.35)/1.30:176+50*(photoClock-3.65)/1.70;
   u=frame*fps/(30*span);
  }
  clip.goToFrame(clip.from+span*u);
  if(!stepping)this.idle.apply(phase,clip.name);
  if(this.transition){
   const t=Math.min(1,Math.max(0,(phase-this.transition.start)/.24));
   const weight=t*t*(3-2*t);
   for(const {node,position,rotation} of this.transition.nodes){
    Vector3.LerpToRef(position,node.position,weight,node.position);
    if(node.rotationQuaternion)Quaternion.SlerpToRef(rotation,node.rotationQuaternion,weight,node.rotationQuaternion);
   }
   if(t>=1)this.transition=undefined;
  }
 }
}

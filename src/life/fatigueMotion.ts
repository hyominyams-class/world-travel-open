import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {Footfall} from './footfallSync';
import data from './animations/womanFatigue.generated.json';

export const womanFatigueMotion=data;
type Clip=keyof typeof data.clips;
type Pose={position:Vector3;rotation:Quaternion};
export interface FatigueFrame {
 dt:number;speed:number;running:boolean;strength:number;paused:boolean;
 blocked?:boolean;contact?:boolean;legContact?:boolean;leftHand?:boolean;rightHand?:boolean;
}
const clamp=(v:number)=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
export function fatigueFrameSample(clip:Clip,seconds:number){
 const c=data.clips[clip],t=Math.max(0,Number.isFinite(seconds)?seconds:0);
 const frame=(c.loop?t%c.duration:Math.min(c.duration,t))*data.fps;
 const from=Math.floor(frame),to=Math.min(Math.round(c.duration*data.fps),from+1);
 return {from,to,mix:frame-from};
}
/** Original node-space samples. Rest compatibility is checked before touching the rig. */
export class WomanFatigueMotion {
 private base=new Map<string,Pose>();
 private previous=new Map<string,Pose>();
 private transition=new Map<string,Pose>();
 private state:Clip='idle';private stateTime=0;private breath=0;private gait=0;
 private weight=0;private recoveryWeight=0;private active=false;private moving=false;
 private blend=1;private lastGait?:number;private pending:Footfall[]=[];private contactLegs=false;
 private readonly names=Object.keys(data.rest) as (keyof typeof data.rest)[];
 readonly compatible:boolean;
 constructor(private nodes:ReadonlyMap<string,TransformNode>){
  this.compatible=this.names.every(name=>{
   const n=nodes.get(name),r=data.rest[name];
   return !!n?.rotationQuaternion&&Vector3.Distance(n.position,Vector3.FromArray(r.position))<.01&&Math.abs(Quaternion.Dot(n.rotationQuaternion,Quaternion.FromArray(r.rotation)))>.9999;
  });
 }
 /** Restore last animation result before Babylon evaluates again, including paused idle. */
 restore(){for(const [name,p]of this.base){const n=this.nodes.get(name)!;n.position.copyFrom(p.position);n.rotationQuaternion!.copyFrom(p.rotation);}this.base.clear();}
 syncBreath(){this.breath=0;}
 get debug(){return {compatible:this.compatible,state:this.state,weight:this.weight,gait:this.gait,breath:this.breath,moving:this.moving};}
 takeFootfalls(){return this.pending.splice(0);}
 get ownsFootfalls(){return this.compatible&&this.moving&&this.weight>.5&&!this.contactLegs;}
 apply(frame:FatigueFrame){
  if(!this.compatible)return;
  const dt=frame.paused?0:Math.min(.15,Math.max(0,frame.dt)),target=clamp(frame.strength);
  const moving=frame.speed>.05&&!frame.running;
  this.contactLegs=!!frame.legContact;
  if(frame.blocked){this.weight=0;this.active=false;this.previous.clear();this.transition.clear();this.lastGait=undefined;this.moving=false;this.pending=[];return;}
  if(!frame.paused){
   this.breath+=dt;this.stateTime+=dt;this.blend=Math.min(1,this.blend+dt/.35);
   const start=target>0&&!this.active,exit=target===0&&this.active;
   if(start){this.active=true;this.switchState(moving?'walk':'enter');}
   else if(exit){this.active=false;this.recoveryWeight=this.weight;this.switchState('recover');}
   else if(this.active&&moving!==this.moving)this.switchState(moving?'walk':'idle');
   if(!this.active&&moving!==this.moving){this.transition=new Map(this.previous);this.blend=0;}
   if(this.state==='enter'&&this.stateTime>=data.clips.enter.duration)this.switchState('idle');
   if(this.active)this.weight+=(target-this.weight)*(1-Math.exp(-dt*10));
   else if(this.state==='recover'){
    const t=clamp(this.stateTime/data.clips.recover.duration);
    this.weight=t>=1?0:this.recoveryWeight*(moving?1-t*t*(3-2*t):1);
   }
   if(moving){const old=this.gait;this.gait+=dt*frame.speed/data.walkSpeed;
    if(this.weight>.5&&this.lastGait!==undefined){
     const hits=data.clips.walk.contacts.filter(([at])=>Math.floor((old-Number(at))/1.6)<Math.floor((this.gait-Number(at))/1.6));
     if(hits.length===1)this.pending.push({foot:hits[0][1] as 'left'|'right',frame:Number(hits[0][0])*data.fps,motion:'walk'});
    }
    this.lastGait=this.gait;
   }else this.lastGait=undefined;
   this.moving=moving;
  }
  if(this.weight<.0001){this.previous.clear();return;}
  const clip=this.state==='recover'&&moving?'walk':this.state,seconds=clip==='walk'?this.gait:clip==='idle'?this.breath:this.stateTime;
  const {from,to,mix}=fatigueFrameSample(clip,seconds);
  for(const name of this.names){
   const n=this.nodes.get(name)!;const base={position:n.position.clone(),rotation:n.rotationQuaternion!.clone()};this.base.set(name,base);
   let w=this.weight;
   const legs=name==='Hips'||/^(Left|Right)(UpLeg|Leg|Foot|ToeBase)$/.test(name);
   if(frame.running&&legs)w=0;
   if(frame.legContact&&legs)w=0;
   if(frame.contact&&/Spine|Neck|Head|headfront/.test(name))w*=.3;
   if(frame.leftHand&&/^Left(Shoulder|Arm|ForeArm|Hand)$/.test(name))w=0;
   if(frame.rightHand&&/^Right(Shoulder|Arm|ForeArm|Hand)$/.test(name))w=0;
   const track=data.clips[clip].tracks[name];
   const pos=Vector3.Lerp(Vector3.FromArray(track.position[from]),Vector3.FromArray(track.position[to]),mix);
   const rot=Quaternion.Slerp(Quaternion.FromArray(track.rotation[from]),Quaternion.FromArray(track.rotation[to]),mix);
   // Breathing has its own clock: foot cadence must not speed up the panting.
   if(clip==='walk'&&['Spine','Spine1','Spine2','Neck'].includes(name)){
    const b=fatigueFrameSample('idle',this.breath),idle=data.clips.idle.tracks[name];
    const breath=Quaternion.Slerp(Quaternion.FromArray(idle.rotation[b.from]),Quaternion.FromArray(idle.rotation[b.to]),b.mix);
    const delta=Quaternion.FromArray(idle.rotation[0]).conjugate().multiply(breath);
    rot.multiplyInPlace(delta);
   }
   let out:Pose={position:Vector3.Lerp(base.position,pos,w),rotation:Quaternion.Slerp(base.rotation,rot,w)};
   const previous=this.transition.get(name);
   if(previous&&this.blend<1&&w>0)out={position:Vector3.Lerp(previous.position,out.position,this.blend),rotation:Quaternion.Slerp(previous.rotation,out.rotation,this.blend)};
   n.position.copyFrom(out.position);n.rotationQuaternion!.copyFrom(out.rotation);this.previous.set(name,out);
  }
 }
 private switchState(state:Clip){this.state=state;this.stateTime=0;this.transition=new Map(this.previous);this.blend=0;}
}

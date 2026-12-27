/** Counter staff between reactions: who they look at and what they do while waiting. Pure, so it can be tested. */
export type ServiceIdleClip='look'|'work'|'nod';
export type ServiceClipKey='idle'|'greet'|'scan'|'serve'|ServiceIdleClip;

/** Where each counter's staff member stands: x, floor height, z. */
export const SERVICE_STANDS={cafe:[3.05,.005,-.5],convenience:[3.2,.012,4.1],gangnam:[-52.76,.14,-20.25],sg_kampong:[-12.05,.08,10]} as const;
export type ServicePlace=keyof typeof SERVICE_STANDS;

/** Within this range, and in front, the customer holds the staff member's attention. */
export const ENGAGE_RANGE=4;
/** Walking up this close earns a nod, once per approach, and keeps the staff member off their chore. */
export const GREET_RANGE=2.6;
/**
 * Counters whose order spot stands farther back: the cafe's (3.2 m), the Kampong Glam stall's (2.9 m) and the
 * shop's, where the customer is lined up with the umbrella (2.6 m). The range reaches past them with room to spare.
 */
const GREET_RANGES:Partial<Record<ServicePlace,number>>={cafe:3.6,sg_kampong:3.3,convenience:2.95};
export function greetRange(place:string){return GREET_RANGES[place as ServicePlace]??GREET_RANGE;}
const LEAVE_RANGE=5;
const FRONT=Math.cos(105*Math.PI/180);

export interface Viewer {distance:number;/** cos of the angle between the staff member's facing and the customer. */facing:number;}

/** Head turn toward a point, relative to the body: yaw (+ = toward +X when facing +Z) and pitch (+ = up), clamped. */
export function lookAngles(head:{x:number;y:number;z:number},facingYaw:number,target:{x:number;y:number;z:number}){
 const dx=target.x-head.x,dz=target.z-head.z,flat=Math.hypot(dx,dz);
 let yaw=Math.atan2(dx,dz)-facingYaw;
 yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
 const pitch=Math.atan2(target.y-head.y,Math.max(flat,.3));
 return {yaw:Math.max(-1.1,Math.min(1.1,yaw)),pitch:Math.max(-.35,Math.min(.3,pitch)),behind:Math.abs(yaw)>1.75};
}

/** How much a clip lets the head follow the customer. Chores and looking around keep their own gaze. */
export function lookWeight(clip:ServiceClipKey){
 return clip==='work'||clip==='look'?0:clip==='scan'?.3:clip==='serve'?.8:1;
}

function rng(seed:string){
 let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);
 return ()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);h^=h>>>16;return (h>>>0)/4294967296;};
}

export class ServiceIdleSchedule {
 private random:()=>number;private wait:number;private waited=0;private nodded=false;private last?:'look'|'work';
 constructor(seed:string,readonly greet=GREET_RANGE){this.random=rng(seed);this.wait=this.nextWait(4);}
 private nextWait(base=7){return base+this.random()*5;}
 engaged(viewer:Viewer|undefined){return !!viewer&&viewer.distance<ENGAGE_RANGE&&viewer.facing>FRONT;}
 /**
  * Advance one frame. idle: the idle loop is playing (no reaction or idle clip running).
  * Returns a clip to play once, if any.
  */
 tick(dt:number,idle:boolean,viewer:Viewer|undefined,has:Record<ServiceIdleClip,boolean>):ServiceIdleClip|undefined{
  if(!viewer||viewer.distance>LEAVE_RANGE)this.nodded=false;
  const engaged=this.engaged(viewer);
  // Serving someone at the counter counts as greeting them; a chore while they browse does not.
  if(!idle){this.waited=0;if(engaged&&viewer!.distance<this.greet)this.nodded=true;return;}
  if(engaged){
   if(viewer!.distance<this.greet){
    this.waited=0;
    if(!this.nodded){this.nodded=true;if(has.nod)return 'nod';}
    return;
   }
   // Someone browsing nearby: watch them, and now and then get on with the chore (never look away around the room).
   this.waited+=dt;if(this.waited<this.wait*1.6)return;
   this.waited=0;this.wait=this.nextWait();
   if(!has.work)return;
   this.last='work';return 'work';
  }
  this.waited+=dt;if(this.waited<this.wait)return;
  this.waited=0;this.wait=this.nextWait();
  // Alternate, starting either way.
  const next=this.last==='look'?'work':this.last==='work'?'look':this.random()<.5?'look':'work';
  const clip=has[next]?next:has.look?'look':has.work?'work':undefined;
  if(clip==='look'||clip==='work')this.last=clip;
  return clip;
 }
}

import type {LifeReadout} from '../life/LifeScene';

/** 1-2 (`hudBatch`): the scene reports 5 times a second. Commit a report to the
 * page only when something the HUD shows or a quest check reads has changed by
 * more than these steps; standing still then re-renders nothing. */
export const READOUT_STEPS={positionM:.02,distanceM:.05,yawRad:Math.PI/180,anchor:.002,meterPx:1} as const;

const far=(a:readonly number[]|undefined,b:readonly number[]|undefined,step:number)=>{
 if(!a||!b)return a!==b;
 if(a.length!==b.length)return true;
 let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;
 return !(Math.sqrt(sum)<step);
};
const sameRoute=(a:number[][],b:number[][])=>a===b||a.length===0&&b.length===0;
const turned=(a:number,b:number)=>{const d=Math.abs(((a-b)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);return !(d<READOUT_STEPS.yawRad);};

export function readoutChanged(previous:LifeReadout,next:LifeReadout):boolean{
 if(previous.ready!==next.ready||previous.near!==next.near||previous.settled!==next.settled||previous.stage!==next.stage||
  previous.map!==next.map||previous.crossingClear!==next.crossingClear||!sameRoute(previous.route,next.route))return true;
 if(!(Math.abs(previous.distance-next.distance)<READOUT_STEPS.distanceM))return true;
 if(far(previous.position,next.position,READOUT_STEPS.positionM)||turned(previous.yaw,next.yaw))return true;
 if(far(previous.meterAnchor,next.meterAnchor,READOUT_STEPS.meterPx))return true;
 const a=previous.destinationAnchor,b=next.destinationAnchor;
 if(!a||!b)return a!==b;
 return a.id!==b.id||a.front!==b.front||!(Math.abs(a.x-b.x)<READOUT_STEPS.anchor&&Math.abs(a.y-b.y)<READOUT_STEPS.anchor);
}

/** The library objective shows whole metres. Keep the moving pin separate
 * from the page, but never defer entering or leaving an interaction area. */
export function libraryPageChanged(a:LifeReadout,b:LifeReadout):boolean{
 return a.ready!==b.ready||a.settled!==b.settled||a.stage!==b.stage||a.map!==b.map||
  a.near!==b.near||a.destinationAnchor?.id!==b.destinationAnchor?.id||
  Math.round(a.distance)!==Math.round(b.distance);
}

export function createWaypointFeed(){
 let current:LifeReadout|undefined;
 const listeners=new Set<()=>void>();
 return {
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  snapshot:()=>current,
  update(next:LifeReadout|undefined){
   if(current===next||current&&next&&!readoutChanged(current,next))return;
   current=next;
   for(const notify of listeners)notify();
  },
 };
}

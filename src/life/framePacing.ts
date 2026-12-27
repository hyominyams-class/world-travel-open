/** Keep the requested average rate without missing a display tick at the deadline. */
type PacingTick={timestamp:number;accepted:boolean};
export class FramePacer {
 private deadline=0;private rate=0;private previous?:number;private interval=0;
 private trace?:PacingTick[];
 get fps():number{return this.interval>0?1000/this.interval:this.rate;}
 get lastTraceIndex():number|undefined{return this.trace?.length?this.trace.length-1:undefined;}
 startTrace(){this.trace=[];}
 stopTrace(){const trace=this.trace;this.trace=undefined;return trace??[];}
 accept(now:number,fps:number):boolean {
  const period=1000/fps;
  if(this.rate!==fps||now-this.deadline>period*3){this.rate=fps;this.deadline=now;this.previous=undefined;this.interval=period;}
  // rAF delivery varies slightly around its timestamp, particularly on 120 Hz
  // displays. Carry the absolute deadline; this allowance never accumulates.
  if(now+2<this.deadline){this.trace?.push({timestamp:now,accepted:false});return false;}
  this.deadline+=period;if(this.deadline<=now)this.deadline=now+period;
  if(this.previous!==undefined)this.interval+=(now-this.previous-this.interval)*.1;
  this.previous=now;this.trace?.push({timestamp:now,accepted:true});return true;
 }
}

/** Pace the engine's frame requester, so engine delta time and animations still
 * see the interval between presented frames rather than skipped display ticks.
 * `skipped` runs on display ticks that render nothing (1-4: small deferred work). */
export function pacedFrameRequester(pacer:FramePacer,rate:()=>number,request:(callback:FrameRequestCallback)=>number,cancel:(handle:number)=>void,skipped?:(time:number)=>void){
 let serial=0;const pending=new Map<number,number>();
 return {
  requestAnimationFrame(callback:FrameRequestCallback):number {
   const id=++serial;
   const tick=(time:number)=>{
    if(!pending.has(id))return;
    if(pacer.accept(time,rate())){pending.delete(id);callback(time);}
    else{pending.set(id,request(tick));skipped?.(time);}
   };
   pending.set(id,request(tick));return id;
  },
  cancelAnimationFrame(id:number){const handle=pending.get(id);if(handle!==undefined)cancel(handle);pending.delete(id);},
 };
}

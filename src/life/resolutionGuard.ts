/** Performance tier only (plan decision 4): each time 30fps cannot be held for
 * three seconds and the scene's own CPU time is not the cause, lower the render
 * resolution one step. The tier draws at 0.85×; the steps bring that to 0.77×
 * and then to the 0.70× floor (2026-12-09). A CPU-bound scene keeps its
 * resolution, since fewer pixels would only blur it. Steps never reverse within a scene.
 * Averages are used because the pacer follows a missed tick with a short one. */
export const RESOLUTION_GUARD={steps:[.77/.85,.70/.85],slowIntervalMs:37,holdMs:3000,cpuShare:.6,smoothing:.1} as const;

export class ResolutionGuard{
 private slowSince?:number;
 private interval?:number;private cpu=0;
 private step=0;
 get scale():number{return this.step?RESOLUTION_GUARD.steps[this.step-1]:1;}
 /** One presented frame. Returns true on each frame that lowers resolution. */
 update(now:number,interval:number,cpuMs:number,active:boolean):boolean{
  if(this.step>=RESOLUTION_GUARD.steps.length)return false;
  if(!active){this.slowSince=undefined;this.interval=undefined;return false;}
  const k=RESOLUTION_GUARD.smoothing;
  if(this.interval===undefined){this.interval=interval;this.cpu=cpuMs;}
  else{this.interval+=(interval-this.interval)*k;this.cpu+=(cpuMs-this.cpu)*k;}
  const slow=this.interval>RESOLUTION_GUARD.slowIntervalMs&&this.cpu<this.interval*RESOLUTION_GUARD.cpuShare;
  if(!slow){this.slowSince=undefined;return false;}
  this.slowSince??=now;
  if(now-this.slowSince<RESOLUTION_GUARD.holdMs)return false;
  // The next step is judged only on frames drawn at the new resolution.
  this.step++;this.slowSince=undefined;this.interval=undefined;return true;
 }
 reset(){this.slowSince=undefined;this.interval=undefined;this.cpu=0;this.step=0;}
}

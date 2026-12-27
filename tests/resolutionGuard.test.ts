import {expect,it} from 'vitest';
import {ResolutionGuard,RESOLUTION_GUARD} from '../src/life/resolutionGuard';

const run=(guard:ResolutionGuard,ms:number,interval:number,cpu:number,active=true,start=0)=>{
 let lowered=0;for(let t=start;t<start+ms;t+=interval)if(guard.update(t,interval,cpu,active))lowered++;
 return lowered;
};

it('lowers resolution one step at a time, down to 70% of full size, while 30fps stays out of reach',()=>{
 const guard=new ResolutionGuard(),[first,floor]=RESOLUTION_GUARD.steps;
 expect(.85*first).toBeCloseTo(.77);expect(.85*floor).toBeCloseTo(.70);
 expect(run(guard,RESOLUTION_GUARD.holdMs-200,50,6)).toBe(0);expect(guard.scale).toBe(1);
 expect(run(guard,1000,50,6,true,RESOLUTION_GUARD.holdMs-200)).toBe(1);expect(guard.scale).toBe(first);
 // The window restarts at the step: three more slow seconds are needed for the next one.
 expect(run(guard,2000,50,6,true,3800)).toBe(0);expect(guard.scale).toBe(first);
 expect(run(guard,1000,50,6,true,5800)).toBe(1);expect(guard.scale).toBe(floor);
 expect(run(guard,20000,50,6,true,10000)).toBe(0);expect(guard.scale).toBe(floor);
 guard.reset();expect(guard.scale).toBe(1);
});

it('stops at the first step when that is enough to hold 30fps',()=>{
 const guard=new ResolutionGuard();
 expect(run(guard,4000,50,6)).toBe(1);
 expect(run(guard,20000,33.3,6,true,4000)).toBe(0);expect(guard.scale).toBe(RESOLUTION_GUARD.steps[0]);
});

it('keeps full resolution while 30fps holds, when the scene CPU is the cause, and while inactive',()=>{
 const smooth=new ResolutionGuard();expect(run(smooth,20000,33.3,20)).toBe(0);expect(smooth.scale).toBe(1);
 const cpuBound=new ResolutionGuard();expect(run(cpuBound,20000,50,40)).toBe(0);expect(cpuBound.scale).toBe(1);
 const paused=new ResolutionGuard();expect(run(paused,20000,66,2,false)).toBe(0);expect(paused.scale).toBe(1);
});

it('tolerates the pacer pattern of a missed tick followed by a short one',()=>{
 const guard=new ResolutionGuard();let lowered=0;
 for(let t=0;t<20000;){for(const interval of [50,16.7]){t+=interval;if(guard.update(t,interval,5,true))lowered++;}}
 expect(lowered).toBe(0);expect(guard.scale).toBe(1);
});

it('restarts the three-second window after a pause or a recovered stretch',()=>{
 const guard=new ResolutionGuard();
 run(guard,2500,50,6);guard.update(2600,50,6,false);
 expect(run(guard,1500,50,6,true,2700)).toBe(0);
 expect(run(guard,2000,33.3,6,true,4200)).toBe(0);
 expect(run(guard,2500,50,6,true,6200)).toBe(0);expect(guard.scale).toBe(1);
});

import {expect,it} from 'vitest';
import {strollPhase} from '../src/life/backgroundActivity';

it('takes standing visitors out and back along their stroll, with pauses at both ends',()=>{
 for(const seed of [0,1,5,11]){
  const samples=Array.from({length:600},(_,i)=>strollPhase(i*.1,seed,3));
  expect(samples.some(s=>s.moving)).toBe(true);
  expect(samples.some(s=>!s.moving&&s.along===0)).toBe(true);
  expect(samples.some(s=>!s.moving&&s.along===1)).toBe(true);
  for(const s of samples)expect(s.along).toBeGreaterThanOrEqual(0),expect(s.along).toBeLessThanOrEqual(1);
  // No jumps: at 0.8 m/s a 0.1 s step covers well under a tenth of a 3 m stroll.
  for(let i=1;i<samples.length;i++)expect(Math.abs(samples[i].along-samples[i-1].along)).toBeLessThan(.1);
 }
 expect(strollPhase(10,0,0)).toEqual({along:0,moving:false});
 // Different visitors do not set off together.
 expect(new Set([0,1,2,3].map(seed=>strollPhase(9,seed,3).moving+':'+strollPhase(9,seed,3).along.toFixed(2))).size).toBeGreaterThan(1);
});

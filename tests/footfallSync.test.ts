import {describe,it,expect} from 'vitest';
import {FootfallSync} from '../src/life/footfallSync';
describe('animation-driven foot contact audio',()=>{
 it('fires once on each landing, independent of how many render frames span the step',()=>{
  const clock=new FootfallSync();const steps=[];
  for(const f of [0,2,7,19,20,20,22,37,50,52,64,0,17,21])steps.push(...clock.sample('woman','walk',f,65,true));
  expect(steps.map(s=>s.foot)).toEqual(['left','right','left']);
 });
 it('keeps all three strides in the longer male walking clip',()=>{
  const clock=new FootfallSync();const steps=[];for(let f=0;f<254;f++)steps.push(...clock.sample('man','walk',f,254,true));
  expect(steps.map(s=>s.foot)).toEqual(['left','right','left','right','left','right']);
 });
 it('does not play footsteps while paused, in a seat, or when a different motion starts',()=>{
  const clock=new FootfallSync();clock.sample('woman','walk',19,65,true);expect(clock.sample('woman','walk',22,65,false)).toEqual([]);
  expect(clock.sample('woman','walk',40,65,true)).toEqual([]);expect(clock.sample('woman','run',35,42.5,true)).toEqual([]);
 });
 it('drops missed contacts after a long frame instead of replaying a burst',()=>{
  const clock=new FootfallSync();clock.sample('man','walk',0,254,true);expect(clock.sample('man','walk',160,254,true)).toEqual([]);
 });
});

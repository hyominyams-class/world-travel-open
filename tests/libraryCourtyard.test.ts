import {describe,expect,it} from 'vitest';
import {sceneryLayout} from '../src/life/sceneryLayout';

describe('travel library courtyard',()=>{
 it('uses the authored three-depth garden set without adding walk collisions',()=>{
  const courtyard=sceneryLayout('library').filter(p=>p.asset!=='wall-clock');
  const count=(asset:string)=>courtyard.filter(p=>p.asset===asset).length;
  expect(count('park-bench')).toBe(1);
  expect(count('multi-stem-tree')).toBe(2);
  expect(count('evergreen-shrub')).toBe(4);
  expect(count('ornamental-grass')).toBe(3);
  expect(count('granite-rocks')).toBe(2);
  expect(courtyard.every(p=>!p.collider)).toBe(true);
  expect(courtyard.some(p=>p.x<-5.15)).toBe(true);
  expect(courtyard.some(p=>p.z>4.25)).toBe(true);
 });
});

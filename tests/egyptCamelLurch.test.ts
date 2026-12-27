import {describe,it,expect} from 'vitest';
import {camelLurch} from '../src/travel/egypt/CamelController';

describe('two-stage camel rise and kneel',()=>{
 it.each(['rise','kneel'] as const)('%s starts and finishes level and clamps the clip',kind=>{
  for(const u of[-1,0,1,2])expect(Math.abs(camelLurch(kind,u))).toBeLessThanOrEqual(1e-9);
 });
 it('rises rear legs first, pitches forward, then settles from a small backward lean',()=>{
  const samples=Array.from({length:1001},(_,i)=>({u:i/1000,pitch:camelLurch('rise',i/1000)}));
  const max=samples.reduce((a,b)=>a.pitch>=b.pitch?a:b),min=samples.reduce((a,b)=>a.pitch<=b.pitch?a:b);
  expect(max.pitch).toBeCloseTo(.26,3);expect(max.u).toBeGreaterThanOrEqual(.42);expect(max.u).toBeLessThanOrEqual(.52);
  expect(min.pitch).toBeCloseTo(-.04,3);expect(min.u).toBeCloseTo(.88,2);
 });
 it('kneels front legs first and returns to level',()=>{
  const samples=Array.from({length:1001},(_,i)=>camelLurch('kneel',i/1000));
  expect(Math.max(...samples)).toBeCloseTo(.22,3);expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
 });
});

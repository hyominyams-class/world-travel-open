import {describe,it,expect} from 'vitest';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {foodMotion} from '../src/travel/egypt/foodMotion';

describe('Egypt food contact and handoff',()=>{
 const source=new Vector3(31,.82,-112),carry=new Vector3(31,1.1,-111.7),mouth=new Vector3(31,1.5,-111.8);
 it('keeps the food on its surface until the hand has reached it',()=>{
  for(const phase of [0,.05,.10,.17]){
   const pose=foodMotion(phase,source,carry,mouth);
   expect(pose.point.equals(source)).toBe(true);expect(pose.held).toBe(false);
  }
  expect(foodMotion(.18,source,carry,mouth).reach).toBe(1);
 });
 it('has no jumps at pickup, mouth contact or utensil return',()=>{
  for(const consumed of [false,true])for(const phase of [.18,.34,.54,.64,.80,.94]){
   const a=foodMotion(phase-1e-5,source,carry,mouth,consumed),b=foodMotion(phase+1e-5,source,carry,mouth,consumed);
   expect(Vector3.Distance(a.point,b.point)).toBeLessThan(.001);
  }
 });
 it('returns a utensil to its home before the hand releases it',()=>{
  const pose=foodMotion(1,source,carry,mouth);
  expect(Vector3.Distance(pose.point,source)).toBeLessThan(1e-8);expect(pose.held).toBe(false);expect(pose.reach).toBe(0);
 });
 it('removes a consumed bite at the mouth without returning it to the plate',()=>{
  expect(foodMotion(.60,source,carry,mouth,true).visible).toBe(true);
  expect(foodMotion(.65,source,carry,mouth,true).visible).toBe(false);
  expect(foodMotion(1,source,carry,mouth,true).point.equals(carry)).toBe(true);
 });
});

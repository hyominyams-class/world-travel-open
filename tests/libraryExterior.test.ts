import { describe,it,expect } from 'vitest';
import { libraryRainSample } from '../src/life/libraryWeather';
import { surfaceRainAmount } from '../src/life/surfaceWeather';
import { sampleScenicShot } from '../src/life/cinematics';

describe('library exterior weather',()=>{
 it('keeps rain outside the room and above the matching outdoor floor in both shots',()=>{
  for(const exterior of [false,true])for(const time of [0,1.3,59,10000])for(let i=0;i<160;i++){
   const p=libraryRainSample(i,time,exterior);
   expect(p.x < -3.6 || p.z > 3.5).toBe(true);
   expect(p.y).toBeGreaterThanOrEqual(p.floor);
   expect(p.y).toBeLessThan(p.floor+13);
  }
 });
 it('wets the plaza and threshold without wetting indoor floors or vertical stone',()=>{
  expect(surfaceRainAmount('library',-10,-2.98,0,1,.8)).toBe(.8);
  expect(surfaceRainAmount('library',0,0,5,1,.8)).toBe(.8);
  expect(surfaceRainAmount('library',0,0,0,1,.8)).toBe(0);
  expect(surfaceRainAmount('library',-10,2,0,1,.8)).toBe(0);
  expect(surfaceRainAmount('library',-10,-2.98,0,0,.8)).toBe(0);
  expect(surfaceRainAmount('library',-10,-2.98,0,1,0)).toBe(0);
 });
 it('looks out through the side window before cutting to the exterior, including reduced motion',()=>{
  for(const reduced of [false,true]){
   const window=sampleScenicShot('rain_arrival',0,reduced),exterior=sampleScenicShot('rain_arrival',5,reduced);
   expect(window.position[0]).toBeGreaterThan(-3.4);expect(window.target[0]).toBeLessThan(-3.4);
   expect(exterior.position[0]).toBeLessThan(-4);expect(exterior.target[0]).toBeGreaterThan(exterior.position[0]);
  }
 });
});

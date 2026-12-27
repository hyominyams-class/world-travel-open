import {describe,it,expect} from 'vitest';
import {kigaliBreeze} from '../src/travel/newMaps/kigaliBreeze';
import {ambienceLevels} from '../src/life/LifeSoundscape';
import {rwandaWeather} from '../src/travel/newMaps/weather';
import {freshRwanda} from '../src/travel/newMaps/progress';

describe('Kigali viewpoint breeze',()=>{
 it('makes the open viewpoint audible without adding rain or changing the climate reading',()=>{
  const base={outdoors:true,raining:false,umbrella:false,muted:false};
  const entry=ambienceLevels({...base,gustStrength:kigaliBreeze(0,72)});
  const view=ambienceLevels({...base,gustStrength:kigaliBreeze(16,8)});
  expect(view.wind).toBeGreaterThan(entry.wind);
  expect(view.wind).toBeLessThan(.08);
  expect(view.rain).toBe(0);
  expect(ambienceLevels({...base,muted:true,gustStrength:kigaliBreeze(16,8)}).wind).toBe(0);
  const weather=rwandaWeather(freshRwanda());
  expect(weather.temperatureC).toBe(24);expect(weather.windSpeedMps).toBe(2);expect(weather.rainIntensity).toBe(0);
 });
 it('has no abrupt sound boundary on the approach',()=>{
  let last=kigaliBreeze(16,80);
  for(let z=79.9;z>=8;z-=.1){const next=kigaliBreeze(16,z);expect(Math.abs(next-last)).toBeLessThan(.001);last=next;}
 });
});

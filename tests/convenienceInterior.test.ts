import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {thirdPersonWorld,resolvePlayerSpawn,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {previewWeatherFrame} from '../src/life/weather';

it('keeps the central aisle, cold food, umbrella and checkout approaches reachable',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/convenience.json','utf8'));
 const world=thirdPersonWorld('convenience',meta);
 const start=resolvePlayerSpawn(world,[0,1.46,1.6],[0,1.46,2.8]);
 for(const target of [[0,0,-3.1],[-3,0,0],[2.6,0,0],[-2,0,2.8],[1.5,0,2.6],[0,0,4.0]]){
  expect(validPlayerPoint(world,target[0],target[2])).toBe(true);
  expect(findRoute(world,start,target).length).toBeGreaterThan(1);
 }
 expect(validPlayerPoint(world,1.35,0)).toBe(false);
 expect(validPlayerPoint(world,-1.35,0)).toBe(false);
 for(const v of meta.views)expect(()=>resolvePlayerSpawn(world,v.position,start)).not.toThrow();
});

it('keeps authored studio weather coherent across season, hour and rain changes',()=>{
 const winter=previewWeatherFrame('winter',0,false),summer=previewWeatherFrame('summer',14,false),rain=previewWeatherFrame('summer',14,true);
 expect(winter.temperatureC).toBeLessThan(0);expect(winter.season).toBe('winter');expect(winter.minute).toBe(0);
 expect(summer.temperatureC).toBeGreaterThan(25);expect(rain.temperatureC).toBeLessThan(summer.temperatureC);
 expect(rain.rainIntensity).toBeGreaterThan(0);expect(rain.humidityPct).toBeGreaterThan(summer.humidityPct);
 expect(previewWeatherFrame('winter',14,true).temperatureC).toBeGreaterThan(0);
});

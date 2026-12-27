import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import {rwandaSteps} from '../src/travel/rwanda/story';
import {russiaSteps} from '../src/travel/russia/story';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute,groundHeight} from '../src/life/navigation';
import {validHeightField} from '../src/life/heightField';
import {solarPosition} from '../src/travel/newMaps/solar';
import {visitProfiles} from '../src/travel/newMaps/weather';
import {photoSubjects,photoMissionInReach} from '../src/travel/photo';
import {atStep} from '../src/travel/state';

describe('new map delivered navigation geometry',()=>{
 it('starts each arrival at the authored entry and keeps the compressed journey within its distance budget',()=>{
  for(const steps of [rwandaSteps,russiaSteps])for(const place of new Set(steps.map(s=>s.place))){
   const country=place.startsWith('rw_')?'rwanda':'russia',meta=JSON.parse(fs.readFileSync(`public/assets/${country}/${place.slice(3)}.json`,'utf8'));
   const local=steps.filter(s=>s.place===place),spawn=[meta.spawn[0],meta.spawn[2]];
   expect(local[0].at).toEqual(spawn);expect(atStep(local[0],meta.spawn)).toBe(true);
   expect([meta.views[0].position[0],meta.views[0].position[2]]).toEqual(spawn);expect(meta.views[0].target).toEqual(meta.lookAt);
   let from=spawn,total=0;
   for(const step of local){const distance=Math.hypot(step.at[0]-from[0],step.at[1]-from[1]);expect(distance,step.id).toBeLessThanOrEqual(35);total+=distance;from=step.at;}
   expect(total,place).toBeLessThanOrEqual(['rw_musanze','ru_tiksi_town'].includes(place)?120:100);
  }
 });
 for(const steps of [rwandaSteps,russiaSteps])for(const place of new Set(steps.map(s=>s.place)))it(`${place}: all authored interaction anchors are reachable on the loaded surface`,()=>{
  const country=place.startsWith('rw_')?'rwanda':'russia',meta=JSON.parse(fs.readFileSync(`public/assets/${country}/${place.slice(3)}.json`,'utf8')),world=thirdPersonWorld(place,meta);
  expect(fs.existsSync('public'+meta.glb)).toBe(true);expect(validHeightField(meta.heightField)).toBe(true);
  let from=meta.spawn;
  for(const step of steps.filter(s=>s.place===place)){
   const target=[step.at[0],groundHeight(world,step.at[1],step.at[0]),step.at[1]];
   expect(validPlayerPoint(world,target[0],target[2]),step.id+' is not inside furniture').toBe(true);
   const distance=Math.hypot(target[0]-from[0],target[2]-from[2]);
   if(distance>.1){const path=findRoute(world,from,target);expect(path.length,step.id+' navigation path').toBeGreaterThan(1);for(const p of path)expect(Number.isFinite(p[1])).toBe(true);}
   from=target;
  }
 });
 it('uses the same three-metre boundary for every new photo and its step',()=>{
  for(const [mission,stepId] of [['rw_hills','rw_city_photo'],['rw_volcanoes','rw_volcano_photo'],['ru_winter_coast','ru_winter_photo'],['ru_summer_tundra','ru_summer_photo']] as const){
   const step=[...rwandaSteps,...russiaSteps].find(s=>s.id===stepId)!,photo=photoSubjects[mission];
   for(const radius of [0,2.99,3,3.01]){const position=[photo.at[0]+radius,0,photo.at[1]];expect(atStep(step,position)).toBe(photoMissionInReach(mission,position));}
  }
 });
 it('keeps the winter Sun below the horizon and summer late-evening Sun above it',()=>{
  const winter=visitProfiles.ru_winter_twilight,summer=visitProfiles.ru_summer_light;
  expect(solarPosition(winter.dateTime,winter.latitude,winter.longitude).elevationDeg).toBeLessThan(0);
  expect(solarPosition(summer.dateTime,summer.latitude,summer.longitude).elevationDeg).toBeGreaterThan(0);
  const utc=solarPosition('2025-07-15T13:00:00Z',summer.latitude,summer.longitude);
  expect(solarPosition(summer.dateTime,summer.latitude,summer.longitude)).toEqual(utc);
 });
});

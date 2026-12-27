import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import {newTravel,reduceTravel,migrateTravel,currentStep,validTravel} from '../src/travel/state';
import {egyptSteps} from '../src/travel/egypt/story';
import {koreaSteps} from '../src/travel/story';
import {namsanRest,polishedPlaces} from '../src/travel/worldPolishLayout';
import {thirdPersonWorld,resolvePlayerSpawn,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {countryDefinitions} from '../src/travel/countries';
import {travelColliders} from '../src/travel/layout';
import {arrivalMedia} from '../src/travel/arrivalMedia';
import potteryDisplays from '../src/travel/egypt/potteryDisplays.generated.json';

describe('world polish compatibility',()=>{
 it('keeps the player and old saves out of the rendered Kampong display shelves',()=>{
  const meta=JSON.parse(fs.readFileSync('public/assets/singapore/kampong.json','utf8')),world=thirdPersonWorld('sg_kampong',meta),old=[-9.012,.08,-10.419];
  expect(validPlayerPoint(world,old[0],old[2])).toBe(false);
  const safe=resolvePlayerSpawn(world,old,meta.spawn);expect(validPlayerPoint(world,safe[0],safe[2])).toBe(true);expect(Math.hypot(safe[0]-old[0],safe[2]-old[2])).toBeLessThan(1);
 });
 it('restores a Cairo save inside any pottery display to nearby walkable ground',()=>{
  const meta=JSON.parse(fs.readFileSync('public/assets/egypt/cairo.json','utf8')),world=thirdPersonWorld('eg_cairo',meta);
  for(const {x,z} of potteryDisplays){const old=[x,1.45,z];expect(validPlayerPoint(world,x,z)).toBe(false);const safe=resolvePlayerSpawn(world,old,meta.spawn);expect(validPlayerPoint(world,safe[0],safe[2])).toBe(true);expect(Math.hypot(safe[0]-x,safe[2]-z)).toBeLessThan(1.2);}
 });
 it('preserves an Egypt riding checkpoint and freezes time through its film',()=>{
  let s=newTravel();s.hubIndex=3;s.eg.index=6;s.eg.completed=egyptSteps.slice(0,6).map(v=>v.id);
  s.eg.egypt!.mount.mode='riding';const before=structuredClone(s.eg);
  const film=reduceTravel(s,{type:'selectDestination',countryId:'eg'});
  expect(currentStep(film).id).toBe('cinematic');expect(film.eg).toEqual(before);
  const ticked=reduceTravel(film,{type:'tick',seconds:1,position:[0,0,0]});expect(ticked.eg).toEqual(before);
  expect(reduceTravel(film,{type:'cinematicFinished',countryId:'kr',runId:film.eg.runId})).toBe(film);
  const entered=reduceTravel(film,{type:'cinematicFinished',countryId:'eg',runId:film.eg.runId});
  expect(entered.mode).toBe('country');expect(entered.eg).toEqual(before);expect(entered.kr).toBe(s.kr);
  expect(reduceTravel(entered,{type:'cinematicFinished',countryId:'eg',runId:film.eg.runId})).toBe(entered);
  expect(arrivalMedia.eg.durationSeconds).toBe(15);
 });
 it('revisits completed Egypt after the film and restarts only its chosen run',()=>{
  const s=newTravel();s.hubIndex=3;s.eg.index=23;s.eg.completed=egyptSteps.map(v=>v.id);s.eg.complete=true;
  for(const id of Object.keys(s.eg.activities))s.eg.activities[id as keyof typeof s.eg.activities]={status:'legacy'};
  s.eg.photos=[{id:'retained',place:'eg_giza',minute:660}];
  const film=reduceTravel(s,{type:'selectDestination',countryId:'eg'});expect(film.mode).toBe('hub');
  const end=reduceTravel(film,{type:'cinematicFinished',countryId:'eg',runId:film.eg.runId});expect(end.mode).toBe('free');expect(end.freePlace).toBe('eg_giza');expect(end.eg).toBe(s.eg);
  const fresh=reduceTravel(s,{type:'selectDestination',countryId:'eg',newJourney:true});expect(fresh.eg.index).toBe(0);expect(fresh.eg.runId).not.toBe(s.eg.runId);expect(fresh.eg.photos).toEqual(s.eg.photos);expect(fresh.kr).toBe(s.kr);expect(fresh.sg).toBe(s.sg);
 });
 it('maps old seated Namsan saves once, preserving progress and other countries',()=>{
  const s=newTravel();delete s.kr.layoutVersion;s.mode='country';s.kr.index=koreaSteps.findIndex(v=>v.id==='autumn_stand');s.kr.completed=koreaSteps.slice(0,s.kr.index).map(v=>v.id);s.kr.seated=true;
  s.kr.poses.namsan={position:[14,42.9,153.65],target:[14,43,152]};
  const next=migrateTravel(s)!;expect(validTravel(next)).toBe(true);expect(next.kr.poses.namsan!.position[0]).toBe(namsanRest.seat[0]);expect(next.kr.poses.namsan!.position[2]).toBe(namsanRest.seat[1]);
  expect(next.kr.completed).toEqual(s.kr.completed);expect(next.sg).toEqual(s.sg);expect(next.eg).toEqual(s.eg);expect(migrateTravel(next)).toEqual(next);
 });
 it('retains every mandatory route with the new furniture footprints',()=>{
  for(const place of polishedPlaces){
   const path=place.startsWith('eg_')?'egypt/'+place.slice(3):place.startsWith('sg_')?'singapore/'+place.slice(3):'life/'+place;
   const meta=JSON.parse(fs.readFileSync('public/assets/'+path+'.json','utf8'));const world=thirdPersonWorld(place,meta);world.colliders.push(...travelColliders(place));
   const def=countryDefinitions[place.startsWith('eg_')?'eg':place.startsWith('sg_')?'sg':'kr'];const steps=def.steps.filter(v=>v.place===place);
   let from=resolvePlayerSpawn(world,meta.spawn??[steps[0].at[0],0,steps[0].at[1]],[steps[0].at[0],0,steps[0].at[1]]);
   for(const step of steps){
    const to=resolvePlayerSpawn(world,[step.at[0],0,step.at[1]],from);expect(validPlayerPoint(world,to[0],to[2]),step.id).toBe(true);
    expect(findRoute(world,from,to).length,step.id).toBeGreaterThan(0);from=to;
   }
  }
 });
});

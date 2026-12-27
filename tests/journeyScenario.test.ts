import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { describe,expect,it } from 'vitest';
import { newTrip,reduceTrip,validTrip,saveTrip,loadTrip,stagePlace,type LifeState } from '../src/life/state';
import { nextThirdPerson } from '../src/life/thirdPersonProgress';
import { lifeWeather } from '../src/life/weather';
import { currentHudQuest } from '../src/life/questHudPresentation';
import { translate } from '../src/i18n';
import { sampleScenicShot,scenicSequences,scenicDuration,duskMinute } from '../src/life/cinematics';
import { joystickVector } from '../src/life/TouchMovement';
import { findRoute,getDestination } from '../src/life/navigation';
import { resolvePlayerSpawn,thirdPersonWorld } from '../src/life/thirdPersonWorld';
import { routeRibbon,RouteGuide } from '../src/life/RouteGuide';
import { readFileSync } from 'node:fs';
const clearFilm=(s:LifeState)=>s.cinematic?reduceTrip(s,{type:'cinematicDone',id:s.cinematic}):s;

describe('continuous Korean journey',()=>{
 it('walks through summer before rain, travels through sunset and reaches snowy winter',()=>{
  let s=newTrip('korea_journey');
  s=nextThirdPerson(s);s=reduceTrip(s,{type:'book',book:3});s=nextThirdPerson(s);s=nextThirdPerson(s);
  expect(s.stage).toBe('library_exit_rain');expect(s.borrowedBook).toBe(3);
  for(let i=0;i<100;i++)s=reduceTrip(s,{type:'clock',seconds:2});
  expect(lifeWeather(s).rainIntensity).toBe(0);expect(currentHudQuest(s).waiting).toBe(false);
  s=nextThirdPerson(s);expect(s.stage).toBe('summer_walk');
  for(let i=0;i<100;i++)s=reduceTrip(s,{type:'clock',seconds:2});
  expect(lifeWeather(s).rainIntensity).toBe(0);
  s=nextThirdPerson(s);expect(s.stage).toBe('return_point');
  expect(reduceTrip(s,{type:'enter'})).toBe(s);
  for(let i=0;i<10;i++)s=reduceTrip(s,{type:'clock',seconds:1});
  expect(lifeWeather(s).rainIntensity).toBeGreaterThan(0);expect(lifeWeather(s).rainIntensity).toBeLessThan(.8);
  for(let i=0;i<4;i++)s=reduceTrip(s,{type:'clock',seconds:1});
  expect(s.cinematic).toBeUndefined();expect(validTrip(s,s.scenario)).toBe(true);
  s=reduceTrip(s,{type:'enter'});expect(s.stage).toBe('myeongdong_walk');
  s=reduceTrip(s,{type:'enter'});s=nextThirdPerson(s);s=nextThirdPerson(s);
  expect(s.cinematic).toBe('rain_overlook');expect(nextThirdPerson(s)).toBe(s);
  s=clearFilm(s);expect(s.stage).toBe('cafe_return');expect(lifeWeather(s).rainIntensity).toBe(.8);
  s=nextThirdPerson(s);expect(s.minute).toBe(960);expect(s.stage).toBe('namsan_walk');
  s=clearFilm(s);
  for(let i=0;i<100;i++)s=reduceTrip(s,{type:'clock',seconds:2});
  expect(s.minute).toBe(960);
  s=reduceTrip(s,{type:'enter'});s=nextThirdPerson(s);
  expect(s.journey?.complete).toBe(false);expect(s.cinematic).toBe('autumn_dusk');
  expect(nextThirdPerson(s)).toBe(s);s=clearFilm(s);
  expect(s.minute).toBe(1140);expect(s.journey?.nightReady).toBe(true);expect(currentHudQuest(s).action).toBe('journey.kr.toWinter');
  s=nextThirdPerson(s);expect(stagePlace[s.stage]).toBe('gangnam');expect(s.minute).toBe(1440);expect(s.journey?.complete).toBe(false);
  expect(lifeWeather(s).rainIntensity).toBe(0);expect(lifeWeather(s).snowIntensity).toBeGreaterThan(0);
  for(let i=0;i<100;i++)s=reduceTrip(s,{type:'clock',seconds:2});
  expect(s.minute).toBe(1440);expect(validTrip(s,s.scenario)).toBe(true);
  s=reduceTrip(s,{type:'photo',id:'winter-photo',place:'gangnam'});s=nextThirdPerson(s);
  expect(s.journey?.complete).toBe(true);expect(s.borrowedBook).toBe(3);expect(s.photos).toHaveLength(1);expect(nextThirdPerson(s)).toBe(s);
 });
 it('restores pending cinematic and locale-independent progress without duplicate completion',()=>{
  const s:LifeState={...newTrip('korea_journey'),stage:'cafe_return',cinematic:'rain_overlook',journey:{chapter:'rain',complete:false},weather:{contentVersion:1,profileId:'korea_journey',started:true,elapsedSeconds:40,phase:'monsoon'}};
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
  expect(saveTrip(s,storage)).toBe(true);expect(loadTrip(s.scenario,storage)).toEqual(s);
  const ended=clearFilm(s);expect(clearFilm(ended)).toBe(ended);expect(ended.watchedCinematics).toEqual(['rain_overlook']);
  for(const locale of ['ko','en','es'] as const){const q=currentHudQuest(ended);for(const key of [q.title,q.dialogue,q.action])expect(translate(locale,key)).not.toBe(key);}
 });
 it('preserves older autumn completion and resumes pending sunset or winter in all languages',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
  let s:LifeState={...newTrip('korea_journey'),stage:'observatory',borrowedBook:4,journey:{chapter:'autumn',complete:true},weather:{contentVersion:1,profileId:'korea_journey',phase:'cool',elapsedSeconds:0,started:false}};
  expect(saveTrip(s,storage)).toBe(true);s=loadTrip(s.scenario,storage);expect(s.journey?.nightReady).toBe(true);expect(s.borrowedBook).toBe(4);
  s=nextThirdPerson(s);expect(s.stage).toBe('winter_walk');expect(saveTrip(s,storage)).toBe(true);expect(loadTrip(s.scenario,storage)).toEqual(s);
  for(const locale of ['ko','en','es'] as const){const q=currentHudQuest(s);for(const key of [q.title,q.dialogue,q.action])expect(translate(locale,key)).not.toBe(key);}
  const pending=nextThirdPerson({...s,stage:'observatory',minute:960,journey:{chapter:'autumn',complete:false},weather:{...s.weather,phase:'cool'}});
  const halfway=reduceTrip(pending,{type:'cinematicProgress',id:'autumn_dusk',seconds:20});
  expect(saveTrip(halfway,storage)).toBe(true);expect(loadTrip(pending.scenario,storage).cinematic).toBe('autumn_dusk');expect(loadTrip(pending.scenario,storage).cinematicTime).toBe(20);
  expect(reduceTrip(halfway,{type:'cinematicProgress',id:'rain_arrival',seconds:25})).toBe(halfway);
  expect(scenicDuration('autumn_dusk')).toBe(40);expect(duskMinute(0)).toBe(960);expect(duskMinute(20)).toBe(1050);expect(duskMinute(40)).toBe(1140);
 });
 it('supports optional photos and observing without a photo',()=>{
  const s:LifeState={...newTrip('korea_journey'),stage:'observatory',journey:{chapter:'autumn',complete:false},weather:{contentVersion:1,profileId:'korea_journey',phase:'cool',elapsedSeconds:0,started:false}};
  expect(reduceTrip(s,{type:'photo',id:'view-1',place:'observatory'}).photos).toHaveLength(1);
  expect(nextThirdPerson(s).cinematic).toBe('autumn_dusk');expect(nextThirdPerson(s).journey?.complete).toBe(false);
 });
});

describe('touch, scenic cameras and path guides',()=>{
 it('keeps the route above raised paving between distant waypoints and respects map clearance',()=>{
  const world={floorY:0,routeLift:.3,walkBounds:{minX:-10,maxX:10,minZ:-10,maxZ:10},colliders:[],collisionPolygons:[],surfaceLevels:[{id:'paving',minX:-1,maxX:1,minZ:2,maxZ:3,height:.4}]};
  const ribbon=routeRibbon([[0,0,0],[0,0,5]],.24,world);
  let raisedVertices=0;
  for(let i=0;i<ribbon.positions.length;i+=3){
   const y=ribbon.positions[i+1],z=ribbon.positions[i+2];
   expect(y).toBeGreaterThanOrEqual(.3);
   if(z>=2&&z<=3){expect(y).toBeGreaterThanOrEqual(.7);raisedVertices++;}
  }
  expect(raisedVertices).toBeGreaterThan(0);
 });
 it('disables empty route geometry at the destination',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),guide=new RouteGuide(scene),world={floorY:0,walkBounds:{minX:-10,maxX:10,minZ:-10,maxZ:10},colliders:[],collisionPolygons:[]};
  guide.update([[0,0,0],[0,0,5]],[0,0,0],[0,0,5],world,true);
  expect(scene.getMeshByName('Route cyan ribbon')?.isEnabled()).toBe(true);
  guide.update([[0,0,5],[0,0,5]],[0,0,5],[0,0,5],world,true);
  expect(scene.getMeshByName('Route cyan ribbon')?.isEnabled()).toBe(false);
  scene.dispose();engine.dispose();
 });
 it('clamps diagonal touch input and has a dead zone',()=>{expect(joystickVector(2,3)).toEqual({x:0,y:0});const v=joystickVector(100,-100);expect(Math.hypot(v.x,v.y)).toBeCloseTo(1);expect(v.y).toBeGreaterThan(0);});
 it('uses fixed shots in reduced motion and never generates invalid camera positions',()=>{
  for(const id of Object.keys(scenicSequences) as (keyof typeof scenicSequences)[]){expect(sampleScenicShot(id,0,true).position).toEqual(sampleScenicShot(id,4,true).position);for(const time of [0,2,5,9,10])expect(sampleScenicShot(id,time,false).position.every(Number.isFinite)).toBe(true);}
 });
 it.each(['library_lobby','library_select','library_checkout','library_exit_rain','summer_walk','return_point','myeongdong_walk','cafe_entry','cafe_window','namsan_walk','observatory','winter_walk'] as const)('has a reachable destination and terrain-following ribbon for %s',stage=>{
  const state={...newTrip('korea_journey'),stage},place=stagePlace[stage],meta=JSON.parse(readFileSync(`public/assets/life/${place}.json`,'utf8')),world=thirdPersonWorld(place,meta);
  const initial=place==='namsan'?meta.spawn:meta.views?.[0]?.position??meta.spawn??[0,1.45,0];const spawn=resolvePlayerSpawn(world,initial,initial),dest=getDestination(state,place)!;
  const route=findRoute(world,spawn,dest.position);expect(route.length).toBeGreaterThan(1);
  const ribbon=routeRibbon(route,.12,world);expect(ribbon.indices.length).toBeGreaterThan(0);expect(ribbon.positions.every(Number.isFinite)).toBe(true);expect(Math.max(...ribbon.indices)).toBeLessThan(ribbon.positions.length/3);
 });
});

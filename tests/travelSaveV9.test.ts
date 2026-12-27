import {describe,it,expect} from 'vitest';
import {newTravel,migrateTravel,validTravel,currentStep,canAct} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
import {singaporeSteps} from '../src/travel/singapore/story';
import {egyptSteps} from '../src/travel/egypt/story';
import {pendingActivity} from '../src/travel/activities';

/** The records a version-8 save carried: four Korean, five Singapore (two retired) and five Egypt activities in every country. */
const v8Ids=['eg_climate','eg_pyramids','eg_oasis_water','eg_oasis_farm','eg_daily_food','sg_humidity','sg_weather_climate','sg_bay','sg_squall','sg_forest','humidity','rain_window','autumn_seoul','bungeoppang'];
function v8(country:'kr'|'sg'|'eg',stepId:string,steps:readonly {id:string}[]){
 const old:any=newTravel();old.version=8;old.mode='country';old.activeCountry=country;
 for(const id of ['kr','sg','eg'])old[id].activities=Object.fromEntries(v8Ids.map(v=>[v,{status:['sg_humidity','sg_weather_climate'].includes(v)?'legacy':'pending'}]));
 old.eg.egypt.conversations={};
 const r=old[country];r.index=steps.findIndex(step=>step.id===stepId);r.completed=steps.slice(0,r.index).map(step=>step.id);
 if(country==='kr'){r.lap={segment:6,progress:0};old.onboarding.phase='complete';}
 return old;
}

describe('version 9 guide quizzes for saved journeys',()=>{
 it('reconnects obsolete Seoul shade and winter entry poses without losing the journey or view direction',()=>{
  for(const id of ['street','coat','gloves']){
   const old=newTravel();old.mode='country';old.activeCountry='kr';
   old.kr.index=koreaSteps.findIndex(step=>step.id===id);old.kr.completed=koreaSteps.slice(0,old.kr.index).map(step=>step.id);
   const place=id==='street'?'cityhall':'gangnam',position=id==='street'?[-24,1.67,68]:[-16.585,1.59,-96.581];
   old.kr.poses[place]={position:[...position],target:[position[0]+2,position[1]-.1,position[2]+4]};
   old.kr.coat=id==='gloves';old.kr.coffee.remaining=1;
   const migrated=migrateTravel(old)!;expect(validTravel(migrated)).toBe(true);
   expect(migrated.kr.poses[place]?.position).toEqual(id==='street'?[30,1.67,72]:[-7.93,1.59,-77.11]);
   const pose=migrated.kr.poses[place]!;
   expect(pose.target.map((v,i)=>v-pose.position[i])).toEqual([2,expect.closeTo(-.1,6),4]);
   expect(migrated.kr.index).toBe(old.kr.index);expect(migrated.kr.completed).toEqual(old.kr.completed);
   expect(migrated.kr.coat).toBe(old.kr.coat);expect(migrated.kr.coffee).toEqual(old.kr.coffee);
   expect(migrateTravel(migrated)).toEqual(migrated);
  }
 });
 it('keeps a plaza walk and poses away from the obsolete shade and winter entry untouched',()=>{
  for(const [id,place,position] of [['heat_walk','cityhall',[-25,1.67,68]],['street','cityhall',[0,1.67,40]],['coat','gangnam',[-5,1.59,-70]],['crossing_wait','gangnam',[-16.585,1.59,-96.581]]] as const){
   const old=newTravel();old.kr.index=koreaSteps.findIndex(step=>step.id===id);old.kr.completed=koreaSteps.slice(0,old.kr.index).map(step=>step.id);
   old.kr.poses[place]={position:[...position],target:[1,1.5,-57]};
   expect(migrateTravel(old)?.kr.poses).toEqual(old.kr.poses);
  }
 });
 it('asks a new quiz at the step the player stands on and replays the rewritten talk, keeping every answer given',()=>{
  const old=v8('kr','umbrella_open',koreaSteps);
  old.kr.activities.humidity={status:'complete',answer:'sun',outcome:'explained'};old.kr.activities.rain_window={status:'observed'};
  old.kr.guides=['welcome','heat','cafe','iced','convenience','summerRain'];
  const s=migrateTravel(old)!;expect(s.version).toBe(10);expect(validTravel(s)).toBe(true);
  expect(s.kr.index).toBe(old.kr.index);expect(s.kr.completed).toEqual(old.kr.completed);
  expect(s.kr.activities.humidity).toEqual({status:'complete',answer:'sun',outcome:'explained'});expect(s.kr.activities.rain_window).toEqual({status:'observed'});
  for(const id of ['jangma','leaf_color','winter_wind','autumn_seoul','bungeoppang'] as const)expect(s.kr.activities[id].status,id).toBe('pending');
  expect(s.kr.guides).toEqual(['welcome','heat','cafe','iced','convenience']);
  expect(pendingActivity(s)).toBe('jangma');expect(canAct(s)).toBe(false);
  expect(migrateTravel(s)).toEqual(s);
 });
 it('never asks a quiz the player has already walked past',()=>{
  const old=v8('kr','gloves',koreaSteps);
  old.kr.activities.humidity={status:'pending'};old.kr.activities.rain_window={status:'observed'};old.kr.activities.autumn_seoul={status:'observed'};
  const s=migrateTravel(old)!;expect(validTravel(s)).toBe(true);
  for(const id of ['humidity','jangma','leaf_color','winter_wind'] as const)expect(s.kr.activities[id].status,id).toBe('legacy');
  expect(s.kr.activities.bungeoppang.status).toBe('pending');expect(pendingActivity(s)).toBeNull();expect(currentStep(s).id).toBe('gloves');
 });
 it('keeps a finished journey finished without new gates or replays',()=>{
  const old=v8('kr','snack_clean',koreaSteps);old.mode='hub';old.hubIndex=0;
  old.kr.index=koreaSteps.length-1;old.kr.completed=koreaSteps.slice(0,-1).map(step=>step.id);old.kr.complete=true;old.kr.hotDrink={placement:'returned',sips:1,legacy:false};
  for(const id of ['humidity','bungeoppang'])old.kr.activities[id]={status:'complete',answer:'sweat',outcome:'correct'};
  old.kr.activities.bungeoppang.answer='red_bean';old.kr.activities.rain_window={status:'observed'};old.kr.activities.autumn_seoul={status:'observed'};
  old.kr.guides=['heat','summerRain','winter','complete'];
  const s=migrateTravel(old)!;expect(validTravel(s)).toBe(true);expect(s.kr.complete).toBe(true);expect(s.kr.guides).toEqual(old.kr.guides);
  for(const id of ['jangma','leaf_color','winter_wind'] as const)expect(s.kr.activities[id].status).toBe('legacy');
 });
 it('moves Singapore to its five quizzes, retiring the old ones as history',()=>{
  const old=v8('sg','sg_stall',singaporeSteps);
  old.sg.activities.sg_weather_climate={status:'complete',answer:'current',outcome:'correct'};old.sg.activities.sg_humidity={status:'pending',answer:'colder'};old.sg.activities.sg_bay={status:'observed'};
  old.sg.guides=['sg_arrival','sg_shade','sg_merlion','sg_kampong','sg_arcade'];
  const s=migrateTravel(old)!;expect(validTravel(s)).toBe(true);
  expect(s.sg.activities.sg_weather_climate).toEqual(old.sg.activities.sg_weather_climate);expect(s.sg.activities.sg_humidity).toEqual({status:'legacy',answer:'colder'});
  expect(s.sg.activities.sg_equator.status).toBe('legacy');
  for(const id of ['sg_walkway','sg_food_cultures','sg_squall','sg_buttress'] as const)expect(s.sg.activities[id].status,id).toBe('pending');
  expect(s.sg.guides).toEqual(['sg_arrival','sg_shade','sg_merlion','sg_kampong']);expect(pendingActivity(s)).toBe('sg_walkway');
  expect(s.kr.activities.sg_weather_climate.status).toBe('legacy');
 });
 it('keeps an unfinished spring at its new guide and advances an already-seen unguided Cairo view',()=>{
  for(const [stepId,seen,next] of [['eg_water_source',['eg_well'],'eg_water_source'],['eg_cairo_street',['eg_city_front','eg_city_shade'],'eg_meal_order']] as const){
   const old=v8('eg',stepId,egyptSteps);old.eg.observations=['eg_sphinx','eg_stone','eg_sun','eg_shade',...seen];
   const s=migrateTravel(old)!;expect(validTravel(s),stepId).toBe(true);expect(currentStep(s).id,stepId).toBe(next);if(stepId==='eg_water_source'){expect(s.eg.completed).not.toContain(stepId);expect(currentStep(s).guide).toBe('eg_spring');expect(s.eg.guides).not.toContain('eg_spring');}else expect(s.eg.completed,stepId).toContain(stepId);expect(s.eg.observations).toEqual(old.eg.observations);
  }
  const fresh=v8('eg','eg_water_source',egyptSteps);fresh.eg.observations=['eg_sphinx','eg_stone','eg_sun','eg_shade','eg_channel'];
  const waiting=migrateTravel(fresh)!;expect(currentStep(waiting)).toMatchObject({id:'eg_water_source',observation:'eg_well'});
 });
 it('keeps the palm-weave view and asks the layers question before the walk counts',()=>{
  const old=v8('eg','eg_crop_layers',egyptSteps);old.eg.observations=['eg_palm_canopy','eg_low_crops'];
  let s=migrateTravel(old)!;expect(validTravel(s)).toBe(true);expect(currentStep(s)).toMatchObject({id:'eg_crop_layers',observation:'eg_palm_weave'});
  old.eg.observations=['eg_palm_canopy','eg_low_crops','eg_palm_weave'];s=migrateTravel(old)!;
  expect(currentStep(s)).toMatchObject({id:'eg_crop_layers',guide:'eg_layers'});expect(pendingActivity(s)).toBe('eg_palm_shade');
 });
 it('drops saved Egypt dialogue pages but keeps a chosen answer and retires the old climate question',()=>{
  const old=v8('eg','eg_oasis_lesson',egyptSteps);old.eg.observations=['eg_sphinx','eg_stone','eg_sun','eg_shade','eg_well','eg_channel'];
  old.eg.egypt.conversations={eg_water:{page:-1,question:'eg_oasis_water',answer:'rain',reviewed:false}};
  old.eg.activities.eg_climate={status:'complete',answer:'longTerm',outcome:'correct'};old.eg.activities.eg_pyramids={status:'observed'};old.eg.activities.eg_oasis_water={status:'pending',answer:'rain'};
  old.eg.guides=['eg_arrival','eg_climate','eg_ready','eg_pyramids','eg_dust','eg_water'];
  const s=migrateTravel(old)!;expect(validTravel(s)).toBe(true);expect(s.eg.egypt).not.toHaveProperty('conversations');
  expect(s.eg.activities.eg_climate).toEqual(old.eg.activities.eg_climate);expect(s.eg.activities.eg_oasis_water).toEqual({status:'pending',answer:'rain'});
  for(const id of ['eg_dry_shade','eg_dust_wind'] as const)expect(s.eg.activities[id].status,id).toBe('legacy');
  expect(s.eg.activities.eg_palm_shade.status).toBe('pending');expect(s.eg.guides).toEqual(['eg_arrival','eg_climate','eg_ready','eg_pyramids','eg_dust']);
  expect(pendingActivity(s)).toBe('eg_oasis_water');expect(s.kr).toEqual({...old.kr,activities:s.kr.activities});
 });
});

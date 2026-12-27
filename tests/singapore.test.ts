import {photoSubjects as fieldPhotoSubjects} from '../src/travel/photo';
import fs from 'node:fs';
import {thirdPersonWorld,resolvePlayerSpawn,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {describe,it,expect} from 'vitest';
import {newTravel,reduceTravel,validTravel,migrateTravel,currentStep,currentPlace,activeProgress,canAct,isInHomeBed,TRAVEL_SAVE_KEY,saveTravel,loadTravel,type TravelState} from '../src/travel/state';
import {singaporeSteps,singaporeStepsV7,singaporePoses} from '../src/travel/singapore/story';
import {singaporeWeather,SQUALL_TIMING} from '../src/travel/singapore/weather';
import {pendingActivity,isPhotoMission,quizDefinitions} from '../src/travel/activities';
import {photoSubjects} from '../src/travel/photo';
import {countryDefinitions} from '../src/travel/countries';
import {messages} from '../src/i18n/catalog';
const enter=()=>{let s=newTravel();s=reduceTravel(s,{type:'country',countryId:'sg'});s.hubIndex=3;return reduceTravel(s,{type:'resume'});};
/** Yuna's talk as the dialogue plays it: an open question is answered and acknowledged, then the talk is marked read. */
const talk=(s:TravelState)=>{const activity=pendingActivity(s);if(activity&&!isPhotoMission(activity)){s=reduceTravel(s,{type:'quizAnswer',id:activity,answer:quizDefinitions[activity].correct});s=reduceTravel(s,{type:'quizReview',id:activity});}const guide=currentStep(s).guide;return guide?reduceTravel(s,{type:'guide',id:guide}):s;};
describe('Singapore journey and save v9',()=>{
 it('migrates v5 without changing Korean progress, positions or photographs',()=>{const old:any=newTravel();old.version=5;delete old.sg;delete old.activeCountry;old.kr.photos=[{id:'existing',runId:old.kr.runId,place:'cityhall',minute:780,storage:'saved'}];old.kr.poses.cityhall={position:[2,1.67,25],target:[0,1.4,40]};const restored=migrateTravel(old)!;expect(restored.version).toBe(10);expect(restored.kr).toEqual(old.kr);expect(restored.sg.index).toBe(0);expect(restored.activeCountry).toBe('kr');expect(restored.sg.activities.sg_weather_climate.status).toBe('legacy');expect(validTravel(restored)).toBe(true);});
 it('preserves a completed v6 humidity answer and does not demand the replacement quiz',()=>{const old:any=enter();old.version=6;old.sg.index=2;old.sg.completed=singaporeStepsV7.slice(0,2);delete old.sg.activities.sg_weather_climate;old.sg.activities.sg_humidity={status:'complete',answer:'evaporation',outcome:'correct'};const restored=migrateTravel(old)!;expect(restored.version).toBe(10);expect(restored.sg.activities.sg_humidity).toEqual(old.sg.activities.sg_humidity);expect(restored.sg.activities.sg_weather_climate.status).toBe('legacy');expect(pendingActivity(restored)).toBeNull();expect(restored.kr).toEqual(old.kr);});
 it('retires the weather-or-climate quiz for an unfinished v6 journey and resumes the waterfront walk',()=>{const old:any=enter();old.version=6;delete old.sg.activities.sg_weather_climate;old.sg.index=2;old.sg.completed=singaporeStepsV7.slice(0,2);old.sg.activities.sg_humidity={status:'pending',answer:'colder'};const restored=migrateTravel(old)!;expect(restored.sg.activities.sg_humidity.answer).toBe('colder');expect(restored.sg.activities.sg_weather_climate.status).toBe('legacy');expect(pendingActivity(restored)).toBeNull();expect(currentStep(restored).id).toBe('sg_sun_walk');expect(validTravel(restored)).toBe(true);});
 it('has three places and 27 physically located actions without an umbrella',()=>{expect(singaporeSteps).toHaveLength(27);expect(countryDefinitions.sg.places).toHaveLength(3);expect(new Set(singaporeSteps.map(s=>s.id)).size).toBe(27);expect(singaporeSteps.some(s=>/umbrella|open|leaves/.test(s.id))).toBe(false);expect(countryDefinitions.sg.timezone).toBe('Asia/Singapore');});
 it('completes all actions, real photo receipts and five quizzes inside the talks without touching Korea',()=>{
  let s=enter();const korea=structuredClone(s.kr);
  for(const st of singaporeSteps){
   expect(currentStep(s).id).toBe(st.id);if(st.id==='sg_squall'){expect(pendingActivity(s)).toBeNull();expect(canAct(s)).toBe(false);for(let i=0;i<100;i++)s=reduceTravel(s,{type:'tick',seconds:1});}
   if(st.guide&&!s.sg.guides.includes(st.guide))expect(canAct(s),st.id).toBe(false);
   s=talk(s);const activity=pendingActivity(s);
   if(activity&&isPhotoMission(activity))s=reduceTravel(s,{type:'photoAccepted',id:activity,runId:s.sg.runId,photo:{id:'photo-'+activity,place:st.place,minute:700,mission:activity,subject:photoSubjects[activity].subject,storage:'saved'}});
   if(st.id==='sg_squall')expect(canAct(s)).toBe(true);
   s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],.08,st.at[1]],runId:s.sg.runId});expect(validTravel(s)).toBe(true);
  }
  expect(s.mode).toBe('hub');expect(s.sg.complete).toBe(true);expect(s.sg.photos).toHaveLength(2);expect(s.kr).toEqual(korea);
  for(const id of ['sg_equator','sg_walkway','sg_food_cultures','sg_squall','sg_buttress'] as const)expect(s.sg.activities[id]).toMatchObject({status:'complete',outcome:'correct'});
  s=reduceTravel(s,{type:'country',countryId:'kr'});expect(s.kr).toEqual(korea);expect(s.sg.complete).toBe(true);
  s=reduceTravel(s,{type:'country',countryId:'sg'});s=reduceTravel(s,{type:'free',place:'sg_marina'});expect(currentPlace(s)).toBe('sg_marina');expect(reduceTravel(s,{type:'free',place:'gangnam'})).toBe(s);
 });
 it('rejects stale run actions and preserves the other country on restart',()=>{let s=enter();const original=structuredClone(s.kr),st=currentStep(s);expect(reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[...st.at,0],runId:'stale'})).toBe(s);s=reduceTravel(s,{type:'restart'});expect(s.kr).toEqual(original);expect(s.sg.runId).not.toBe(original.runId);});
 it('restores weather and stamina and isolates a selected country save',()=>{let s=enter();s.sg.rainStarted=true;s.sg.rainSeconds=100;s.sg.wetness=.88;s.sg.vitals.stamina=41;const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>void data.set(k,v)};expect(saveTravel(s,storage)).toBe(true);const next=loadTravel(storage);expect(next.sg.rainSeconds).toBe(100);expect(next.sg.wetness).toBe(.88);expect(activeProgress(next).vitals.stamina).toBe(41);expect(JSON.parse(data.get(TRAVEL_SAVE_KEY)!).version).toBe(10);});
 it('keeps the squall, HUD and wet ground on the same authored clock',()=>{const s=enter();const frame=(t:number)=>singaporeWeather({...s.sg,rainStarted:true,rainSeconds:t,wetness:.9});expect(singaporeWeather(s.sg).phase).toBe('heat');expect(frame(5).phase).toBe('clouding');expect(frame(30).phase).toBe('squall');expect(frame(45).phase).toBe('easing');expect(frame(70).phase).toBe('after_shower');expect(frame(70).rainIntensity).toBe(0);expect(frame(70).wetness).toBe(.9);expect(frame(30).windSpeedMps).toBeGreaterThan(singaporeWeather(s.sg).windSpeedMps);});
 it('registers every step, guide and activity in all three languages',()=>{for(const step of singaporeSteps){for(const key of ['travel.step.'+step.id,...(step.guide?['travel.guide.'+step.guide]:[])]){const copy=messages[key as keyof typeof messages];expect(copy,key).toHaveLength(3);expect(copy.every(value=>typeof value==='string'&&value.trim().length>0),key).toBe(true);}}});
 it('rejects malformed Singapore poses and invalid progression instead of crashing',()=>{const s=enter();s.sg.poses.sg_marina={position:[NaN,0,0],target:[0,0,0]};expect(validTravel(s)).toBe(false);expect(migrateTravel(s)).toBeUndefined();});
});

describe('Singapore heat, shade and squall actions',()=>{
 it('finishes the field journey by observing the forest while all questions stay optional',()=>{
  let s=reduceTravel({...newTravel(),activeCountry:'sg',hubIndex:3},{type:'selectDestination',countryId:'sg',newJourney:true});
  s=reduceTravel(s,{type:'cinematicFinished',countryId:'sg',runId:s.sg.runId});
  for(let n=0;n<singaporeSteps.length;n++){
   const step=currentStep(s);
   if(step.id==='sg_squall')for(let i=0;i<100;i++)s=reduceTravel(s,{type:'tick',seconds:1});
   if(step.guide)s=reduceTravel(s,{type:'guide',id:step.guide});
   const mission=pendingActivity(s);
   if(mission){
    expect(mission).toBe('sg_forest');
    const [x,z]=fieldPhotoSubjects.sg_forest.at;
    expect(reduceTravel(s,{type:'observe',id:'sg_forest',position:[999,0,999]})).toBe(s);
    s=reduceTravel(s,{type:'observe',id:'sg_forest',position:[x,0,z]});
   }
   const next=reduceTravel(s,{type:'completed',id:step.id,place:step.place,position:[step.at[0],.08,step.at[1]],runId:s.sg.runId});
   expect(next,step.id).not.toBe(s);s=next;
  }
  expect(s.sg.complete).toBe(true);expect(s.sg.fieldObservations).toEqual(['sg_forest']);
  expect(s.sg.activities.sg_equator.status).toBe('pending');
  const answered=reduceTravel(s,{type:'fieldQuiz',countryId:'sg',id:'sg_equator',answer:'equator'});
  expect(answered.sg.activities.sg_equator).toEqual({status:'complete',answer:'equator',outcome:'correct'});
  expect(validTravel(answered)).toBe(true);
  const revisit=reduceTravel(answered,{type:'fieldRevisit',countryId:'sg',mission:'sg_bay'});
  expect(revisit).toMatchObject({mode:'free',activeCountry:'sg',freePlace:'sg_marina'});
  expect(revisit.sg).toBe(answered.sg);
 });
 const advanceTo=(id:string)=>{let s=enter();for(let n=0;currentStep(s).id!==id;n++){if(n>60)throw Error('unreachable step '+id);const st=currentStep(s);if(st.id==='sg_squall')for(let i=0;i<100;i++)s=reduceTravel(s,{type:'tick',seconds:1});s=talk(s);const activity=pendingActivity(s);if(activity&&isPhotoMission(activity))s=reduceTravel(s,{type:'observe',id:activity});s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],.08,st.at[1]],runId:s.sg.runId});}return s;};
 it('drains stamina in the sun and restores it on the shaded bench even when the shade ray misses',()=>{
  let s=talk(advanceTo('sg_shade'));s.sg.vitals.stamina=60;
  const sun=reduceTravel(s,{type:'exposure',place:'sg_marina',seconds:1,position:[18,.08,24.3],shade:false,stationary:false,running:false,moving:true});expect(sun.sg.vitals.stamina).toBeLessThan(60);
  const st=currentStep(s);s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],.08,st.at[1]],runId:s.sg.runId});expect(s.sg.seated).toBe(true);expect(currentStep(s).id).toBe('sg_shade_stand');
  const rested=reduceTravel(s,{type:'exposure',place:'sg_marina',seconds:1,position:[18,.08,24.95],shade:false,stationary:true,running:false,moving:false});expect(rested.sg.vitals.stamina).toBeGreaterThan(60);
 });
 it('starts the squall as the player stands up from the stall and never hands over an umbrella',()=>{
  let s=advanceTo('sg_stand');expect(s.sg.rainStarted).toBe(false);const st=currentStep(s);
  s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],.08,st.at[1]],runId:s.sg.runId});expect(s.sg.rainStarted).toBe(true);expect(s.sg.seated).toBe(false);expect(currentStep(s).id).toBe('sg_clouds');
  expect(reduceTravel(s,{type:'umbrellaToggle',open:true})).toBe(s);expect(s.sg.umbrella.paid).toBe(false);
 });
 it('keeps the downpour going until the player is under the shelter, then lets it pass within a minute',()=>{
  let s=advanceTo('sg_clouds');for(let i=0;i<120;i++)s=reduceTravel(s,{type:'tick',seconds:1});
  expect(s.sg.rainSeconds).toBe(SQUALL_TIMING.storm-4);expect(singaporeWeather(s.sg).phase).toBe('squall');
  for(const id of ['sg_clouds','sg_shelter']){s=talk(s);const st=currentStep(s);expect(st.id).toBe(id);s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],.08,st.at[1]],runId:s.sg.runId});}
  // The talk and its question come in the downpour; the 18-second look-out then watches it ease.
  expect(pendingActivity(s)).toBe('sg_squall');s=reduceTravel(s,{type:'quizAnswer',id:'sg_squall',answer:'convection'});s=reduceTravel(s,{type:'quizReview',id:'sg_squall'});expect(canAct(s)).toBe(false);
  s=reduceTravel(s,{type:'guide',id:'sg_squall'});expect(canAct(s)).toBe(true);expect(singaporeWeather(s.sg).phase).toBe('squall');
  expect(SQUALL_TIMING.storm-SQUALL_TIMING.heavy).toBeLessThanOrEqual(16);expect(SQUALL_TIMING.easing).toBeLessThanOrEqual(60);
 });
 it('keeps the shelter and the after-rain walk under the five-foot way roof',()=>{
  const meta=JSON.parse(fs.readFileSync('public/assets/singapore/kampong.json','utf8')),roof=meta.weather.roofs[0];
  for(const id of ['sg_arcade','sg_stall','sg_shelter','sg_squall','sg_wet_walk']){const st=singaporeSteps.find(s=>s.id===id)!;expect(st.at[0],id).toBeGreaterThan(roof.minX);expect(st.at[0],id).toBeLessThan(-5.8);}
  const street=singaporeSteps.find(s=>s.id==='sg_clouds')!;expect(street.at[0]).toBeGreaterThan(-5.55);
 });
});

describe('Singapore v7 saves',()=>{
 const v7=(index:number)=>{const old:any=enter();old.version=7;old.sg.index=index;old.sg.completed=singaporeStepsV7.slice(0,index);old.sg.activities.sg_weather_climate={status:index>2?'complete':'pending',...(index>2?{answer:'current',outcome:'correct'}:{})};return old;};
 it('moves a save holding the old umbrella onto the covered-walkway walk',()=>{
  const old=v7(singaporeStepsV7.indexOf('sg_open'));old.sg.rainStarted=true;old.sg.rainSeconds=104;old.sg.umbrella={...old.sg.umbrella,paid:true,placement:'hand'};old.sg.activities.sg_squall={status:'complete',answer:'gust',outcome:'correct'};old.sg.activities.sg_bay={status:'observed'};
  const restored=migrateTravel(old)!;expect(restored.version).toBe(10);expect(currentStep(restored).id).toBe('sg_wet_walk');expect(restored.sg.umbrella.placement).toBe('shelf');expect(restored.sg.umbrella.paid).toBe(false);
  expect(restored.sg.activities.sg_squall.status).toBe('legacy');expect(restored.sg.rainSeconds).toBe(104);expect(restored.kr).toEqual(old.kr);expect(validTravel(restored)).toBe(true);
 });
 it('asks the new squall question when the old one was never answered',()=>{
  const old=v7(singaporeStepsV7.indexOf('sg_squall'));old.sg.rainStarted=true;old.sg.rainSeconds=30;old.sg.activities.sg_bay={status:'observed'};
  const restored=migrateTravel(old)!;expect(currentStep(restored).id).toBe('sg_squall');expect(restored.sg.activities.sg_squall.status).toBe('pending');expect(pendingActivity(restored)).toBe('sg_squall');expect(validTravel(restored)).toBe(true);
 });
 it('starts the clouds for a save that had just stood up, and replays conversations not yet passed',()=>{
  const old=v7(singaporeStepsV7.indexOf('sg_clouds'));old.sg.activities.sg_bay={status:'observed'};old.sg.guides=['sg_arrival','sg_humidity','sg_arcade','sg_food','sg_clouds'];
  const restored=migrateTravel(old)!;expect(currentStep(restored).id).toBe('sg_clouds');expect(restored.sg.rainStarted).toBe(true);expect(restored.sg.guides).toEqual(['sg_arrival','sg_arcade','sg_food']);expect(validTravel(restored)).toBe(true);
 });
 it('keeps a finished Singapore trip finished',()=>{
  const old=v7(singaporeStepsV7.length-1);old.sg.completed=[...singaporeStepsV7];old.sg.complete=true;for(const id of ['sg_bay','sg_forest'])old.sg.activities[id]={status:'observed'};old.sg.activities.sg_squall={status:'complete',answer:'gust',outcome:'correct'};old.mode='hub';old.hubIndex=0;
  const restored=migrateTravel(old)!;expect(restored.sg.complete).toBe(true);expect(restored.sg.completed).toEqual(singaporeSteps.map(s=>s.id));expect(validTravel(restored)).toBe(true);
 });
});

describe('Singapore navigation metadata',()=>{
 it('keeps the compressed routes within the approved walking budget and the photo at the moved tree',()=>{
  for(const [place,limit] of [['sg_marina',80],['sg_kampong',115],['sg_rainforest',75]] as const){
   let previous=[singaporePoses[place].position[0],singaporePoses[place].position[2]],total=0,max=0;
   for(const step of singaporeSteps.filter(s=>s.place===place)){const distance=Math.hypot(step.at[0]-previous[0],step.at[1]-previous[1]);total+=distance;max=Math.max(max,distance);previous=[...step.at];}
   expect(total,place).toBeLessThanOrEqual(limit);expect(max,place).toBeLessThanOrEqual(26);
  }
  const meta=JSON.parse(fs.readFileSync('public/assets/singapore/rainforest.json','utf8'));
  const tree=meta.heroAssets.find((a:{replace?:string})=>a.replace==='SG Forest Hero -55');
  expect(tree.position).toEqual([-4,.08,-26]);
  expect(meta.heroAssets.filter((a:{slug:string;position:number[]})=>['broadleaf-shrub','fern'].includes(a.slug)&&Math.hypot(a.position[0]+4,a.position[2]+26)<=5)).toEqual([]);
  expect(photoSubjects.sg_forest.at).toEqual([0,-13]);expect(photoSubjects.sg_forest.aim).toEqual([-4,6,-26]);
 });
 for(const place of countryDefinitions.sg.places)it(place+' exposes reachable interaction points',()=>{
  const meta=JSON.parse(fs.readFileSync('public/assets/singapore/'+place.slice(3)+'.json','utf8')),world=thirdPersonWorld(place,meta);
  for(const step of singaporeSteps.filter(s=>s.place===place)){const near=resolvePlayerSpawn(world,[step.at[0],.08,step.at[1]],meta.spawn);expect(Math.hypot(near[0]-step.at[0],near[2]-step.at[1]),step.id).toBeLessThan(.96);expect(findRoute(world,meta.spawn,near).length,step.id).toBeGreaterThan(0);}
 });
});

describe('country isolation edge cases',()=>{
 it('does not inherit a Korean bed visit while exploring Singapore',()=>{const s=enter();s.kr.restVisit={returnPlace:'cityhall',returnPose:{position:[0,1.5,0],target:[0,1.5,5]},stepId:'heat_walk',rested:true,inBed:true};expect(isInHomeBed(s)).toBe(false);expect(currentPlace(s)).toBe('sg_marina');});
 it('rejects a free-visit save pointing into another country',()=>{const s=enter();s.mode='free';s.freePlace='cityhall';expect(validTravel(s)).toBe(false);expect(migrateTravel(s)).toBeUndefined();});
});

it('migrates the local 30-step version-8 save while preserving Egypt, poses and photos',()=>{
 const old:any=newTravel();old.version=8;old.activeCountry='sg';old.mode='country';delete old.sg.singaporeQuestVersion;
 old.sg.index=singaporeStepsV7.indexOf('sg_open');old.sg.completed=singaporeStepsV7.slice(0,old.sg.index);old.sg.rainStarted=true;old.sg.rainSeconds=104;old.sg.observations=['slanting_rain'];
 old.sg.poses.sg_kampong={position:[-8,1.45,-13],target:[0,2,-24]};old.sg.photos=[{id:'local-photo',place:'sg_marina',minute:700}];
 old.sg.activities.sg_bay={status:'observed'};old.sg.activities.sg_squall={status:'complete',answer:'gust',outcome:'correct'};
 const restored=migrateTravel(old)!;expect(validTravel(restored)).toBe(true);expect(currentStep(restored).id).toBe('sg_wet_walk');
 expect(restored.eg).toEqual(old.eg);expect(restored.kr).toEqual(old.kr);expect(restored.sg.poses).toEqual(old.sg.poses);expect(restored.sg.photos).toEqual(old.sg.photos);expect(restored.sg.observations).toEqual(old.sg.observations);
 expect(migrateTravel(restored)).toEqual(restored);
});
it('adds Egypt to a remote-main version-8 save without remapping its current quest or seated position',()=>{
 const old:any=newTravel();old.version=8;delete old.eg;delete old.sg.singaporeQuestVersion;old.activeCountry='sg';old.mode='country';old.sg.index=2;old.sg.completed=singaporeSteps.slice(0,2).map(s=>s.id);old.sg.seated=true;old.sg.poses.sg_marina={position:[18,1.45,24.3],target:[0,2,0]};
 const restored=migrateTravel(old)!;expect(validTravel(restored)).toBe(true);expect(currentStep(restored).id).toBe('sg_shade_stand');expect(restored.sg.seated).toBe(true);expect(restored.sg.poses).toEqual(old.sg.poses);expect(restored.sg.completed).toEqual(old.sg.completed);expect(restored.eg.index).toBe(0);
 expect(migrateTravel(restored)).toEqual(restored);
});

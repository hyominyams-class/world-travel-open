import {describe,it,expect} from 'vitest';
import {newTravel,reduceTravel,validTravel,migrateTravel,loadTravel,saveTravel,TRAVEL_SAVE_KEY,currentStep,canAct,type TravelState} from '../src/travel/state';
import {countryDefinitions,countryOrder} from '../src/travel/countries';
import {pendingActivity,isPhotoMission,quizDefinitions} from '../src/travel/activities';
import {newMapPresentations} from '../src/travel/newMaps/progress';
import {rwandaActivityIds,russiaActivityIds} from '../src/travel/newMaps/content';
import {travelWeather} from '../src/travel/weather';

function unitRun(country:'rw'|'ru',until=30,field=false,rest?:'meal'|'water'){
 let state:TravelState={...newTravel(),activeCountry:country,mode:'country'};let nonce=0;
 if(field)state[country].questRevision=2;
 const states:TravelState[]=[];
 for(let guard=0;guard<200&&state[country].completed.length<until;guard++){
  const step=currentStep(state),position=[step.at[0],0,step.at[1]],r=state[country];
  if(step.id==='rw_shelter_view'||step.id==='ru_shelter_view')for(let i=0;i<64;i++)state=reduceTravel(state,{type:'tick',seconds:.25,position});
  if(step.presentationPolicy==='actionThenGuide'&&!newMapPresentations(state)[step.id]){
   state=reduceTravel(state,{type:'newMapActionStarted',countryId:country,runId:r.runId,id:step.id,place:step.place,nonce:++nonce,position});
   for(let i=0;i<64;i++)state=reduceTravel(state,{type:'tick',seconds:.25,position,stormScene:true});
   state=reduceTravel(state,{type:'scenePresented',countryId:country,runId:r.runId,id:step.id,place:step.place,nonce,position,result:'complete'});
  }
  const activity=pendingActivity(state);
  if(activity){
   if(isPhotoMission(activity))state=reduceTravel(state,{type:'observe',id:activity,position});
   else{state=reduceTravel(state,{type:'quizAnswer',id:activity,answer:quizDefinitions[activity].options[0]});state=reduceTravel(state,{type:'quizReview',id:activity});}
  }
  if(step.guide)state=reduceTravel(state,{type:'guide',id:step.guide});
  if(field&&country==='ru'&&(step.id==='ru_meal_eat'&&rest==='water'||step.id==='ru_drink_pick'&&rest==='meal')){
   state=reduceTravel(state,{type:'fieldContinue',runId:r.runId,stepId:step.id,position});
  }
  if(currentStep(state).id===step.id&&state.mode==='country'){
   expect(canAct(state),step.id).toBe(true);
   state=reduceTravel(state,{type:'newMapActionStarted',countryId:country,runId:r.runId,id:step.id,place:step.place,nonce:++nonce,position});
   state=reduceTravel(state,{type:'completed',id:step.id,place:step.place,position,runId:r.runId,nonce});
  }
  expect(validTravel(state),`valid after ${step.id}`).toBe(true);states.push(structuredClone(state));
 }
 expect(state[country].completed.length).toBe(until);
 return {state,states};
}

describe('Rwanda and Russia progression contracts (unit simulated actions, not UI playthrough)',()=>{
 it.each(['rw','ru'] as const)('%s: remembers the library return guide and opens the next destination',id=>{
  const {state}=unitRun(id,30,true);
  const guide=currentStep(state).guide!;
  expect(guide).toBe('welcome');
  expect(reduceTravel(state,{type:'guide',id:'unrelated'})).toBe(state);

  const read=reduceTravel(state,{type:'guide',id:guide});
  expect(read[id]).toEqual({...state[id],guides:[...state[id].guides,guide]});
  expect(read.history).toEqual(state.history);
  expect(reduceTravel(read,{type:'guide',id:guide})).toBe(read);
  const restored=loadTravel({getItem:()=>JSON.stringify(read)});
  expect(restored[id]).toEqual(read[id]);

  const completeHubStep=(s:TravelState)=>{
   const step=currentStep(s);
   return reduceTravel(s,{type:'completed',id:step.id,place:step.place,runId:s[id].runId,position:[step.at[0],0,step.at[1]]});
  };
  const destinations=completeHubStep(restored);
  expect(destinations.hubIndex).toBe(3);
  const next=reduceTravel(destinations,{type:'selectDestination',countryId:'sg',newJourney:false});
  expect(next.activeCountry).toBe('sg');
  expect(next[id]).toEqual(restored[id]);
 });
 for(const id of ['rw','ru'] as const)it(`${id}: completes thirty steps, all five questions, two observed photos and four presentations`,()=>{
  const {state,states}=unitRun(id);
  expect(state[id].complete).toBe(true);expect(state.mode).toBe('hub');expect(state.history).toHaveLength(1);
  for(const record of states)expect(migrateTravel(record)?.[id]).toEqual(record[id]);
  expect(Object.keys(newMapPresentations(state))).toHaveLength(4);
  for(const activity of countryDefinitions[id].activityIds)expect(state[id].activities[activity].status).not.toBe('pending');
 });
 for(const id of ['rw','ru'] as const)it(`${id}: finishes field journey without photos or quiz answers`,()=>{
  const {state,states}=unitRun(id,30,true);
  expect(state.mode).toBe('hub');expect(state[id].complete).toBe(true);
  expect(state[id].fieldObservations).toEqual(id==='rw'?['rw_volcanoes']:['ru_winter_coast','ru_summer_tundra']);
  expect(countryDefinitions[id].activityIds.every(activity=>state[id].activities[activity].status==='pending')).toBe(true);
  for(const checkpoint of states)expect(migrateTravel(checkpoint)?.[id]).toEqual(checkpoint[id]);
 });
 it.each(['meal','water'] as const)('completes Tiksi when the player chooses only %s',rest=>{
  const {state,states}=unitRun('ru',30,true,rest);
  expect(state.ru.complete).toBe(true);
  expect(state.ru.fieldRest).toBe(rest);
  expect(state.ru.russia?.meal.bites).toBe(rest==='meal'?1:0);
  expect(state.ru.russia?.warmCup.sips).toBe(rest==='water'?1:0);
  for(const checkpoint of states)expect(migrateTravel(checkpoint)?.ru).toEqual(checkpoint.ru);
 });
 it('moves the summer visit, clothes and weather together, keeping the winter event completed',()=>{
  const {state}=unitRun('ru',23),weather=travelWeather(state);
  expect(state.ru.russia).toMatchObject({visit:'ru_summer_light',winterKit:{coat:false,gloves:false,storedForSummer:true},drift:{completed:true}});
  expect(weather).toMatchObject({temperatureC:7,sourceKind:'authored',groundSnowDrift:0,dateTime:'2025-07-15T22:00:00+09:00'});
  expect(state.ru.coat).toBe(false);expect(state.ru.gloves).toBe(false);
 });
 it('rejects stale, foreign and repeated action completions',()=>{
  let state:TravelState={...newTravel(),activeCountry:'rw',mode:'country'};
  state=reduceTravel(state,{type:'guide',id:'rw_arrival'});
  const step=currentStep(state),position=[-12,0,46],action={type:'completed' as const,id:step.id,place:step.place,position,runId:state.rw.runId,nonce:1};
  expect(reduceTravel(state,action)).toBe(state);
  state=reduceTravel(state,{type:'newMapActionStarted',countryId:'rw',runId:state.rw.runId,id:step.id,place:step.place,position,nonce:1});
  expect(reduceTravel(state,{...action,runId:'old'})).toBe(state);
  expect(reduceTravel(state,{...action,nonce:2})).toBe(state);
  expect(reduceTravel(state,{...action,position:[999,0,999]})).toBe(state);
  const advanced=reduceTravel(state,action);expect(advanced.rw.index).toBe(1);expect(reduceTravel(advanced,action)).toBe(advanced);
 });
 it('has no Seoul tutorial dependency or pre-equipment cold drain',()=>{
  let state:TravelState={...newTravel(),activeCountry:'ru',mode:'country'};
  const expose={type:'exposure' as const,place:'ru_tiksi_town' as const,seconds:.25,position:[0,0,80],shade:false,stationary:true,running:false,moving:false};
  for(let i=0;i<400;i++)state=reduceTravel(state,expose);
  expect(state.ru.vitals.stamina).toBe(100);
  state=unitRun('ru',5).state;
  expect(state.onboarding.phase).toBe('unseen');
  const initial=state.ru.vitals.stamina;
  for(let i=0;i<40;i++)state=reduceTravel(state,expose);
  expect(initial-state.ru.vitals.stamina).toBeGreaterThan(0);expect(initial-state.ru.vitals.stamina).toBeLessThanOrEqual(2.000001);
 });
});
describe('version ten preservation and release gates',()=>{
 it('adds only new pending activities to v9 countries and leaves their records unchanged',()=>{
  const old:any=newTravel();old.version=9;delete old.rw;delete old.ru;
  for(const id of ['kr','sg','eg'])for(const activity of [...rwandaActivityIds,...russiaActivityIds])delete old[id].activities[activity];
  old.kr.photos=[{id:'kept',place:'cityhall',minute:780}];old.kr.poses.cityhall={position:[1,1.45,2],target:[3,1.45,4]};
  const original=structuredClone(old),state=migrateTravel(old)!;
  expect(state.version).toBe(10);expect(old).toEqual(original);
  for(const id of ['kr','sg','eg'] as const){const copy=structuredClone(state[id]);for(const activity of [...rwandaActivityIds,...russiaActivityIds]){expect(copy.activities[activity]).toEqual({status:'pending'});delete (copy.activities as any)[activity];}expect(copy).toEqual(old[id]);}
  expect(migrateTravel(state)).toEqual(state);
 });
 it('opens both released countries from the library and resumes a valid summer save',()=>{
  expect(countryOrder).toEqual(['kr','sg','eg','rw','ru']);
  const state={...newTravel(),hubIndex:3};
  for(const id of ['rw','ru'] as const){
   expect(reduceTravel(state,{type:'country',countryId:id}).activeCountry).toBe(id);
   expect(reduceTravel(state,{type:'selectDestination',countryId:id}).activeCountry).toBe(id);
  }
  const saved=unitRun('ru',23).state;const restored=loadTravel({getItem:()=>JSON.stringify(saved)});
  expect(restored.mode).toBe('country');expect(restored.ru).toEqual(saved.ru);expect(restored.activeCountry).toBe('ru');
 });
 it('never overwrites corrupt or future saves until a new journey is deliberately selected, and retains the original',()=>{
  for(const raw of ['{broken',JSON.stringify({...newTravel(),version:99})]){
   const data=new Map([[TRAVEL_SAVE_KEY,raw]]),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,v:string)=>void data.set(key,v)};
   const state=loadTravel(storage);expect(state.saveRecovery).toBe('invalid');expect(saveTravel(state,storage)).toBe(false);expect(data.get(TRAVEL_SAVE_KEY)).toBe(raw);
   const chosen=reduceTravel({...state,hubIndex:3},{type:'selectDestination',countryId:'kr'});
   expect(saveTravel(chosen,storage)).toBe(true);expect([...data.entries()].filter(([k])=>k.startsWith(TRAVEL_SAVE_KEY+'.recovery.')).map(([,v])=>v)).toContain(raw);
  }
 });
 it('rejects damaged extension, foreign visit, impossible meal ownership and nonfinite clocks without throwing',()=>{
  for(const mutate of [(s:any)=>s.ru.russia.visit='rw_city_dry',(s:any)=>s.rw.rwanda.rain.elapsedActiveSeconds=NaN,(s:any)=>s.rw.rwanda.meal.tray='hands',(s:any)=>s.ru.poses.ru_tiksi_town={position:null,target:[]}]){
   const s=newTravel();mutate(s);expect(validTravel(s)).toBe(false);expect(migrateTravel(s)).toBeUndefined();
  }
 });
});

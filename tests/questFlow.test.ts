import {egyptSteps} from '../src/travel/egypt/story';
import {expect,it} from 'vitest';
import {advanceTo} from './advanceTravel';
import {canAct,newTravel,currentStep,migrateTravel,loadTravel,saveTravel,reduceTravel,validTravel,type TravelState} from '../src/travel/state';
import {waterTask,finishedTrip} from '../src/travel/questFlow';
import {worldSummary} from '../src/travel/worldComparison';
function atStep(s:TravelState) {
 const st=currentStep(s);
 return {id:st.id,place:st.place,position:[st.at[0],0,st.at[1]],runId:s[s.activeCountry].runId};
}
it('resumes unfinished Korean return after visiting library via pause',()=>{
 let s=advanceTo('kr','return_library');
 for(const action of ['pick','drink','return'] as const) s=reduceTravel(s,{type:'hotDrink',action,position:[-51.7,1,-20]});
 expect(validTravel(s)).toBe(true);
 const before=s,st=currentStep(before);
 s=reduceTravel(s,{type:'hub'});
 expect(finishedTrip(before,s,st)).toBe(false);
 const checkpoint=s;
 s=reduceTravel(s,{type:'completed',...atStep(s)});
 s=reduceTravel(s,{type:'selectDestination',countryId:'kr'});
 s=reduceTravel(s,{type:'cinematicFinished',countryId:'kr',runId:s.kr.runId});
 expect(worldSummary(checkpoint).completedCountries).toBe(0);expect(checkpoint.history).toHaveLength(0);
 expect(s.mode).toBe('country');
 expect(currentStep(s).id).toBe('return_library');
});
it.each(['kr','ru','rw'] as const)('signals a committed %s return only once',country=>{
 const last=country==='kr'?'return_library':country+'_return';
 let s=advanceTo(country,last);
 if(country==='kr')for(const action of ['pick','drink','return'] as const)s=reduceTravel(s,{type:'hotDrink',action,position:[-51.7,1,-20]});
 const st=currentStep(s);
 if(st.guide)s=reduceTravel(s,{type:'guide',id:st.guide});
 const a=atStep(s);
 if(country!=='kr')s=reduceTravel(s,{type:'newMapActionStarted',countryId:country,...a,nonce:1000});
 const next=reduceTravel(s,{type:'completed',...a,nonce:1000});
 expect(validTravel(next)).toBe(true);
 expect(next.mode).toBe('hub');expect(finishedTrip(s,next,st)).toBe(true);expect(finishedTrip(next,next,st)).toBe(false);
});
it('keeps cup prompts in sync with the next action',()=>{
 for(const [state,action] of Object.entries({shelf:'pick',empty_hand:'place',tray:'fill',full_hand:'drink',drunk_hand:'return'})){
  const water=state as TravelState['kr']['water'];
  expect(waterTask(water,true)).toEqual({action,objective:'travel.water.'+action});
  expect(waterTask(water,false).objective).toBe('travel.water.dispenser');
 }
});
it('reconciles older field saves that awarded a stamp at the truck',()=>{
 let s=advanceTo('kr','return_library');
 for(const action of ['pick','drink','return'] as const)s=reduceTravel(s,{type:'hotDrink',action,position:[-51.7,0,-20]});
 s.kr.complete=true;
 s.history=[{runId:s.kr.runId,completedAt:new Date().toISOString()}];
 const pending=migrateTravel(s)!;
 expect(pending.kr.complete).toBe(false);
 expect(pending.history).toHaveLength(0);
 expect(currentStep(pending).id).toBe('return_library');
 const archived=migrateTravel({...s,mode:'hub'})!;
 expect(archived.kr.complete).toBe(true);
 expect(archived.kr.completed.at(-1)).toBe('return_library');
 expect(archived.history).toEqual(s.history);
 expect(migrateTravel(archived)).toEqual(archived);
});
it.each([['rw','rw_city_view'],['ru','ru_town_view']] as const)('retries an interrupted %s scene after same-tab and cold load',(country,stepId)=>{
 const s=advanceTo(country,stepId);
 const start={type:'newMapActionStarted' as const,countryId:country,...atStep(s)};
 const pending=reduceTravel(s,{...start,nonce:31});
 expect(pending[country].pendingMapAction?.nonce).toBe(31);
 const entries=new Map<string,string>();
 const storage={getItem:(k:string)=>entries.get(k)??null,setItem:(k:string,v:string)=>{entries.set(k,v)}};
 expect(saveTravel(pending,storage)).toBe(true);
 for(const store of [storage,{...storage}]){
  const resumed=loadTravel(store);
  expect(resumed[country].pendingMapAction).toBeUndefined();
  expect(resumed[country].completed).toEqual(pending[country].completed);
  expect(reduceTravel(resumed,{...start,nonce:32})[country].pendingMapAction?.nonce).toBe(32);
 }
 expect(pending[country].pendingMapAction?.nonce).toBe(31);
});

function newStorage(){
 const data=new Map<string,string>();
 return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)};
}

const interruptedCamelActions=[['eg_mount','mounting','onFoot'],['eg_shelter','dismounting','riding']] as const;

function interruptedCamel([actionId,interrupted,safe]:(typeof interruptedCamelActions)[number]){
  const s={...newTravel(),activeCountry:'eg',mode:'country'} as const;
  const p=s.eg;
  p.questRevision=2;
  p.index=egyptSteps.findIndex(step=>step.id===actionId);
  p.completed=egyptSteps.slice(0,p.index).map(step=>step.id);
  p.egypt!.equipment={outfit:true,hat:false,sunglasses:true};
  p.egypt!.mount.mode=safe;
  const before=reduceTravel(s,{type:'camelPose',pose:p.egypt!.mount.pose,mode:interrupted,safeFoot:[35,0,46]});
  expect(before.eg.egypt?.mount.mode).toBe(interrupted);
  expect(validTravel(before)).toBe(true);
  return before;
}

it.each(interruptedCamelActions)(
 'restores a safe camel mode when an interrupted %s is resumed in the same tab',
 (actionId,interrupted,safe)=>{
  const before=interruptedCamel([actionId,interrupted,safe]);
  const storage=newStorage();
  expect(saveTravel(before,storage)).toBe(true);
  const reload=loadTravel({getItem:storage.getItem});
  const resume=loadTravel(storage);
  expect(reload.eg.egypt?.mount.mode).toBe(safe);
  expect(currentStep(resume).id).toBe(actionId);
  expect(resume.eg.egypt?.mount).toEqual(reload.eg.egypt?.mount);
  expect(resume.eg.poses.eg_giza).toEqual(reload.eg.poses.eg_giza);
  expect(canAct(resume)).toBe(canAct(reload));
 },
);

it.each(interruptedCamelActions)(
 'restores a safe camel mode when an interrupted %s player returns to the library',
 (actionId,interrupted,safe)=>{
  let state=reduceTravel(interruptedCamel([actionId,interrupted,safe]),{type:'hub'});
  expect(state.mode).toBe('hub');
  while(state.hubIndex<2){
   const step=currentStep(state);
   const next=reduceTravel(state,{type:'completed',id:step.id,place:step.place,runId:state.eg.runId,position:[step.at[0],0,step.at[1]]});
   expect(next).not.toBe(state);
   state=next;
  }
  state=reduceTravel(state,{type:'selectDestination',countryId:'eg'});
  state=reduceTravel(state,{type:'cinematicFinished',countryId:'eg',runId:state.eg.runId});
  expect(state.mode).toBe('country');
  expect(currentStep(state).id).toBe(actionId);
  expect(state.eg.egypt?.mount.mode).toBe(safe);
 },
);

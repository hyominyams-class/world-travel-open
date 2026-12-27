import {describe,expect,it} from 'vitest';
import {freshVitality,startRecovery,updateVitality,vitalitySpeed,vitalitySensoryPlan,vitalityRunLocked,staminaNotice} from '../src/travel/comfort';
import {activityIds} from '../src/travel/activities';
import {koreaSteps} from '../src/travel/story';
import {TUTORIAL_START,TUTORIAL_WALK_TARGET,currentPlace,isInHomeBed,loadTravel,migrateTravel,newTravel,reduceTravel,saveTravel,validTravel} from '../src/travel/state';

const environment={summer:false,winter:false,indoors:false,shade:false,fire:false,stationary:false,running:false,coat:false,gloves:false};
const sample=(state:ReturnType<typeof newTravel>,from:number[],to:number[],running:boolean)=>reduceTravel(state,{type:'walkSample',place:'cityhall',from,to,seconds:.1,running});
function follow(state:ReturnType<typeof newTravel>,from:readonly number[],to:readonly number[],running:boolean){
 let next=state;const count=81;
 for(let i=1;i<=count;i++){const point=(n:number)=>[from[0]+(to[0]-from[0])*n/count,0,from[1]+(to[1]-from[1])*n/count];next=sample(next,point(i-1),point(i),running);}
 return next;
}

describe('Seoul first-entry tutorial',()=>{
 it('accepts only the requested gait and route direction for each eight-metre practice',()=>{
  let state={...newTravel(),mode:'country' as const};
  state=reduceTravel(state,{type:'tutorialContinue'});expect(state.onboarding.phase).toBe('walk');
  expect(sample(state,[TUTORIAL_START[0],0,TUTORIAL_START[1]],[TUTORIAL_START[0]-.1,0,TUTORIAL_START[1]],true)).toBe(state);
  expect(sample(state,[TUTORIAL_START[0],0,TUTORIAL_START[1]],[30,0,30],false)).toBe(state);
  const away=sample(state,[TUTORIAL_WALK_TARGET[0],0,TUTORIAL_WALK_TARGET[1]],[TUTORIAL_WALK_TARGET[0]+.1,0,TUTORIAL_WALK_TARGET[1]],false);expect(away).toBe(state);
  state=follow(state,TUTORIAL_START,TUTORIAL_WALK_TARGET,false);expect(state.onboarding.phase).toBe('run_intro');expect(state.onboarding.walkMeters).toBeGreaterThanOrEqual(4);
  state=reduceTravel(state,{type:'tutorialContinue'});expect(sample(state,[TUTORIAL_WALK_TARGET[0],0,TUTORIAL_WALK_TARGET[1]],[TUTORIAL_WALK_TARGET[0]+.1,0,TUTORIAL_WALK_TARGET[1]],false)).toBe(state);
 state=follow(state,TUTORIAL_WALK_TARGET,TUTORIAL_START,true);expect(state.onboarding.phase).toBe('look_intro');expect(state.onboarding.runMeters).toBeGreaterThanOrEqual(4);
 });
 it('uses the displayed 1.5 metre marker radius for walk and run arrival',()=>{
  for(const phase of ['walk','run'] as const){const s={...newTravel(),mode:'country' as const};s.onboarding={...s.onboarding,phase,walkMeters:5,runMeters:5};const target=phase==='walk'?TUTORIAL_WALK_TARGET:TUTORIAL_START,position=[target[0]+1.2,0,target[1]];expect(sample(s,position,position,false).onboarding.phase).toBe(phase==='walk'?'run_intro':'look_intro');}
 });
 it('finishes a practiced run when the final sample arrives after releasing Shift',()=>{
  let state={...newTravel(),mode:'country' as const};
  state={...state,onboarding:{...state.onboarding,phase:'run',runMeters:6.7}};
  const atStart=[TUTORIAL_START[0]-.07,0,TUTORIAL_START[1]+.03];
  state=sample(state,atStart,atStart,false);
  expect(state.onboarding.phase).toBe('look_intro');
  const short={...newTravel(),mode:'country' as const,onboarding:{...newTravel().onboarding,phase:'run' as const,runMeters:3.9}};
  expect(sample(short,atStart,atStart,false).onboarding.phase).toBe('run');
 });
 it('counts weather only while ticking, keeps the plaza lap separate, and never repeats after restart',()=>{
  let state={...newTravel(),mode:'country' as const};state=reduceTravel(state,{type:'tutorialContinue'});state=follow(state,TUTORIAL_START,TUTORIAL_WALK_TARGET,false);state=reduceTravel(state,{type:'tutorialContinue'});state=follow(state,TUTORIAL_WALK_TARGET,TUTORIAL_START,true);state=reduceTravel(state,{type:'tutorialContinue'});state=reduceTravel(state,{type:'tutorialLook',yaw:.25,pitch:0});state=reduceTravel(state,{type:'tutorialLook',yaw:.25,pitch:0});state=reduceTravel(state,{type:'tutorialLook',yaw:0,pitch:.25});state=reduceTravel(state,{type:'tutorialContinue'});
  expect(state.kr.lap.segment).toBe(0);state=reduceTravel(state,{type:'tick',seconds:1});expect(state.onboarding.phase).toBe('weather');state=reduceTravel(state,{type:'tick',seconds:1});expect(state.onboarding.phase).toBe('weather_done');state=reduceTravel(state,{type:'tutorialContinue'});expect(state.onboarding.phase).toBe('complete');
  state=reduceTravel(state,{type:'restart'});expect(state.onboarding.phase).toBe('complete');expect(state.kr.lap.segment).toBe(0);
 });
 it('requires actual look input, resumes partial practice, and accepts legacy saves',()=>{
  let state={...newTravel(),mode:'country' as const};state.onboarding.phase='look_intro';
  expect(reduceTravel(state,{type:'tutorialLook',yaw:.25,pitch:0})).toBe(state);
  state=reduceTravel(state,{type:'tutorialContinue'});expect(state.onboarding.phase).toBe('look');
  expect(reduceTravel(state,{type:'tick',seconds:1}).onboarding.phase).toBe('look');
  expect(reduceTravel(state,{type:'tutorialLook',yaw:NaN,pitch:0})).toBe(state);
  state=reduceTravel(state,{type:'tutorialLook',yaw:.2,pitch:.05});
  const memory=new Map<string,string>(),storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>void memory.set(key,value)};
  expect(saveTravel(state,storage)).toBe(true);state=loadTravel(storage);expect(state.onboarding.lookRadians).toBe(.25);expect(state.onboarding.phase).toBe('look');
  state=reduceTravel(state,{type:'tutorialLook',yaw:-.25,pitch:0});state=reduceTravel(state,{type:'tutorialLook',yaw:0,pitch:-.25});expect(state.onboarding.phase).toBe('weather_intro');expect(state.kr.lap.segment).toBe(0);
  delete state.onboarding.lookRadians;expect(validTravel(state)).toBe(true);
 });
 it('routes a mid-practice skip back to the start without teleporting or completing the lap',()=>{
  let state={...newTravel(),mode:'country' as const};state=reduceTravel(state,{type:'tutorialContinue'});state=reduceTravel(state,{type:'tutorialSkip',position:[-6,0,25]});expect(state.onboarding.phase).toBe('return');expect(state.kr.lap.segment).toBe(0);
  state=sample(state,[-6,0,25],[-5.9,0,25],false);expect(state.onboarding.phase).toBe('return');state=follow(state,[-6,25],TUTORIAL_START,false);expect(state.onboarding.phase).toBe('skipped');expect(state.kr.lap.segment).toBe(0);
 });
});

describe('stamina rates, recovery and thresholds',()=>{
 it('preserves the thermal cause and respects sensory preferences',()=>{
  const empty={...freshVitality(),stamina:0,low:true,runLocked:true,coldExposure:100};
  expect(vitalitySensoryPlan(empty,'full')).toEqual({blur:1,heat:0,cause:'cold',intensity:1,exhausted:true});
  expect(vitalitySensoryPlan(empty,'reduced').blur).toBe(.25);expect(vitalitySensoryPlan(empty,'off').blur).toBe(0);
  expect(vitalitySensoryPlan({...empty,stamina:15,runLocked:false},'full').blur).toBe(.5);
  expect(vitalitySensoryPlan(freshVitality(),'full').blur).toBe(0);
 });
 it('uses heat shimmer with lighter blur and preserves warm fatigue below 10%',()=>{
  const hot={...freshVitality(),stamina:0,low:true,runLocked:true,heatExposure:100};
  expect(vitalitySensoryPlan(hot,'full')).toEqual({blur:.28,heat:1,cause:'heat',intensity:1,exhausted:true});
  expect(vitalitySensoryPlan(hot,'reduced').heat).toBe(.25);expect(vitalitySensoryPlan(hot,'off').heat).toBe(0);
 });
 it('blocks running strictly below 10%, keeps the lock until 15%, and reports sun exposure accurately',()=>{
  const at=(stamina:number,runLocked=false)=>({...freshVitality(),stamina,runLocked,heatExposure:20});
  expect(vitalityRunLocked(at(10))).toBe(false);expect(vitalityRunLocked(at(9.99))).toBe(true);
  expect(vitalityRunLocked(at(14.99,true))).toBe(true);expect(vitalityRunLocked(at(15,true))).toBe(false);
  expect(updateVitality(at(10.5),1,{...environment,running:true}).runLocked).toBe(true);
  expect(staminaNotice(at(80),true)).toBe('heat');expect(staminaNotice(at(80),false)).toBeNull();
  expect(staminaNotice(at(9),true)).toBe('locked');expect(staminaNotice(at(9),false)).toBe('locked');
  expect(staminaNotice(at(14,true),false)).toBe('locked');expect(staminaNotice(at(15,true),false)).toBeNull();
 });
 it('updates a legacy run flag under 10% without changing the saved quest or equipment',()=>{
  const s={...newTravel(),mode:'country' as const};s.onboarding.phase='complete';s.kr.vitals.stamina=9;s.kr.vitals.runLocked=false;
  const restored=migrateTravel(s)!;expect(restored.kr.vitals.runLocked).toBe(true);expect(restored.kr.completed).toEqual(s.kr.completed);expect(restored.kr.umbrella).toEqual(s.kr.umbrella);expect(restored.onboarding).toEqual(s.onboarding);
 });
 it('applies sun, cold, clothing and running rates',()=>{
  expect(updateVitality(freshVitality(),1,{...environment,summer:true}).stamina).toBeCloseTo(99.68);
  expect(updateVitality(freshVitality(),1,{...environment,winter:true}).stamina).toBeCloseTo(99.2);
  expect(updateVitality(freshVitality(),1,{...environment,winter:true,coat:true,gloves:true}).stamina).toBeCloseTo(99.524);
  expect(updateVitality(freshVitality(),1,{...environment,summer:true,running:true}).stamina).toBeCloseTo(98.72);
 });
 it('leaves some stamina after a minute of uninterrupted summer running',()=>{
  let v=freshVitality();for(let i=0;i<60;i++)v=updateVitality(v,1,{...environment,summer:true,running:true});
  expect(v.stamina).toBeCloseTo(23.2);expect(v.runLocked).toBe(false);expect(v.low).toBe(true);
 });
 it('uses only the strongest overlapping rest zone and retains running cost while moving in shade',()=>{
  const base={...freshVitality(),stamina:50};expect(updateVitality(base,1,{...environment,indoors:true,shade:true,fire:true,stationary:true}).stamina).toBeCloseTo(51.25);
  expect(updateVitality(base,1,{...environment,summer:true,shade:true,running:true}).stamina).toBeCloseTo(49.04);
  expect(updateVitality(base,1,{...environment,winter:true,fire:true,stationary:true}).stamina).toBeCloseTo(51);
 });
 it('slowly recovers while walking or resting in shade, without cancelling running cost',()=>{
  const base={...freshVitality(),stamina:50};
  for(const stationary of [true,false]){let v=base;for(let i=0;i<20;i++)v=updateVitality(v,1,{...environment,summer:true,shade:true,stationary});expect(v.stamina).toBeCloseTo(stationary?60:55);}
  expect(updateVitality(base,1,{...environment,summer:true,shade:true,running:true}).stamina).toBeCloseTo(49.04);
 });
 it('restores snacks and hot drinks once and honors 30/35 and 0/15 hysteresis',()=>{
  let snack=startRecovery({...freshVitality(),stamina:30},'snack');for(let i=0;i<8;i++)snack=updateVitality(snack,1,environment);expect(snack.stamina).toBe(55);expect(snack.recoveryKind).toBeNull();
  let drink=startRecovery({...freshVitality(),stamina:20},'hotDrink');for(let i=0;i<6;i++)drink=updateVitality(drink,1,environment);expect(drink.stamina).toBeCloseTo(60);expect(drink.recoveryKind).toBeNull();
  let low=updateVitality({...freshVitality(),stamina:30.5},1,{...environment,running:true});expect(low.low).toBe(true);expect(vitalitySpeed(low)).toBeLessThan(1);low=updateVitality(low,1,{...environment,indoors:true,stationary:true});expect(low.low).toBe(true);for(let i=0;i<4;i++)low=updateVitality(low,1,{...environment,indoors:true,stationary:true});expect(low.stamina).toBeGreaterThanOrEqual(35);expect(low.low).toBe(false);
  let empty=updateVitality({...freshVitality(),stamina:.5},1,{...environment,running:true});expect(empty.runLocked).toBe(true);empty=updateVitality(empty,1,{...environment,indoors:true,stationary:true});expect(empty.runLocked).toBe(true);for(let i=0;i<12;i++)empty=updateVitality(empty,1,{...environment,indoors:true,stationary:true});expect(empty.stamina).toBeGreaterThanOrEqual(15);expect(empty.runLocked).toBe(false);
 });
});

describe('hot drink, home visit and v4 persistence',()=>{
 it('grants the required hot drink recovery only on the first completed sip',()=>{
  let state={...newTravel(),mode:'country' as const};const index=koreaSteps.length-1;state.kr.index=index;state.kr.completed=koreaSteps.slice(0,index).map(step=>step.id);for(const id of activityIds)state.kr.activities[id]={status:'legacy'};state.kr.vitals={...state.kr.vitals,stamina:10};const position=[-51.7,1,-20];
  state=reduceTravel(state,{type:'hotDrink',action:'pick',position});state=reduceTravel(state,{type:'hotDrink',action:'drink',position});const remaining=state.kr.vitals.recoveryRemaining;expect(remaining).toBe(40);expect(reduceTravel(state,{type:'hotDrink',action:'drink',position})).toBe(state);state=reduceTravel(state,{type:'hotDrink',action:'return',position});expect(state.kr.complete).toBe(true);expect(state.kr.hotDrink.placement).toBe('returned');
 });
 it('saves a home rest, freezes exposure, restores stamina, and returns to the original pose',()=>{
  let state={...newTravel(),mode:'country' as const,onboarding:{...newTravel().onboarding,phase:'complete' as const}};const pose={position:[4,1.4,7],target:[5,1.4,7]};state=reduceTravel(state,{type:'homeVisit',pose});expect(currentPlace(state)).toBe('apartment');const before=state.kr.vitals;expect(reduceTravel(state,{type:'exposure',place:'apartment',position:[.1,1,.9],seconds:1,shade:false,stationary:true,running:false,moving:false}).kr.vitals).toEqual(before);
  const memory=new Map<string,string>(),storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>void memory.set(key,value)};expect(saveTravel(state,storage)).toBe(true);state=loadTravel(storage);expect(state.mode).toBe('country');expect(currentPlace(state)).toBe('apartment');state=reduceTravel(state,{type:'homeRest'});expect(state.kr.vitals.stamina).toBe(100);
  expect(isInHomeBed(state)).toBe(true);expect(reduceTravel(state,{type:'homeReturn'})).toBe(state);
  state=reduceTravel(state,{type:'homeStand'});expect(currentPlace(state)).toBe('apartment');expect(isInHomeBed(state)).toBe(false);expect(state.kr.restVisit?.returnPose).toEqual(pose);
  expect(saveTravel(state,storage)).toBe(true);state=loadTravel(storage);expect(isInHomeBed(state)).toBe(false);expect(currentPlace(state)).toBe('apartment');
  state=reduceTravel(state,{type:'homeRest'});expect(isInHomeBed(state)).toBe(true);state=reduceTravel(state,{type:'homeStand'});
  state=reduceTravel(state,{type:'homeReturn'});expect(currentPlace(state)).toBe('cityhall');expect(state.kr.poses.cityhall).toEqual(pose);
 });
 it('keeps legacy rested saves in bed and does not grant recovery when standing early',()=>{
  let state=reduceTravel({...newTravel(),mode:'country' as const},{type:'homeVisit',pose:{position:[0,1.45,0],target:[0,1.45,1]}});
  state.kr.vitals.stamina=20;state=reduceTravel(state,{type:'homeStand'});expect(state.kr.vitals.stamina).toBe(20);expect(state.kr.restVisit?.rested).toBe(false);expect(currentPlace(state)).toBe('apartment');
  state.kr.restVisit={...state.kr.restVisit!,rested:true};delete state.kr.restVisit.inBed;
  expect(validTravel(state)).toBe(true);expect(isInHomeBed(state)).toBe(true);
 });
 it('migrates v3 comfort and legacy completion without replaying required experiences',()=>{
  const old:any=newTravel();old.version=3;delete old.onboarding;old.kr.comfort={heat:42,cold:9,foodRecovery:12};delete old.kr.vitals;delete old.kr.hotDrink;old.kr.complete=false;const migrated=migrateTravel(old)!;expect(migrated.version).toBe(10);expect(migrated.kr.vitals.stamina).toBe(58);expect(migrated.kr.vitals.recoveryKind).toBe('snack');expect(validTravel(migrated)).toBe(true);
 });
});

import {playerSpeed} from '../src/life/playerSpeed';
import {advanceLap,freshLap} from '../src/travel/plazaLap';
it('credits a sustained full-speed run all the way back to the start',()=>{
 let s=newTravel();
 s.mode='country';
 s.onboarding={...s.onboarding,walkMeters:8,phase:'run'};
 const dx=TUTORIAL_START[0]-TUTORIAL_WALK_TARGET[0],dz=TUTORIAL_START[1]-TUTORIAL_WALK_TARGET[1];
 const distance=Math.hypot(dx,dz),step=playerSpeed(false,true)*.1;
 const point=(m:number)=>[TUTORIAL_WALK_TARGET[0]+dx*m/distance,0,TUTORIAL_WALK_TARGET[1]+dz*m/distance];
 expect(sample(s,point(0),point(step+.04),true)).toBe(s);
 expect(sample(s,point(0),[NaN,0,23],true)).toBe(s);
 for(let d=0;d<distance&&s.onboarding.phase==='run';d+=step)s=sample(s,point(d),point(d+step),true);
 expect(s.onboarding.phase).toBe('look_intro');
 expect(s.onboarding.runMeters).toBeGreaterThanOrEqual(4);
 const lap=freshLap();
 expect(advanceLap(lap,[-18,0,28.1],[-18,0,28.1+step],.1).segment).toBe(1);
 expect(advanceLap(lap,[-18,0,28.1],[-18,0,28.1+step+.04],.1)).toBe(lap);
});

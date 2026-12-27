import {describe,it,expect} from 'vitest';
import {newTravel,reduceTravel,currentStep,validTravel,migrateTravel,canAct,type TravelState} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
import {pendingActivity,activityIds} from '../src/travel/activities';
import {photoSubjects,photoFraming} from '../src/travel/photo';

function at(id:string):TravelState {const s=newTravel();s.mode='country';s.kr.index=koreaSteps.findIndex(st=>st.id===id);s.kr.completed=koreaSteps.slice(0,s.kr.index).map(st=>st.id);s.kr.lap={segment:6,progress:0};return s;}
describe('ten minute activity gates',()=>{
 it('requires response and explanation, accepts an incorrect first answer without penalties',()=>{
  let s=at('street');expect(pendingActivity(s)).toBe('humidity');expect(canAct(s)).toBe(false);
  expect(reduceTravel(s,{type:'quizReview',id:'humidity'})).toBe(s);
  s=reduceTravel(s,{type:'quizAnswer',id:'humidity',answer:'sun'});expect(canAct(s)).toBe(false);expect(reduceTravel(s,{type:'quizAnswer',id:'humidity',answer:'sweat'})).toBe(s);
  s=reduceTravel(s,{type:'quizReview',id:'humidity'});expect(s.kr.activities.humidity).toMatchObject({status:'complete',outcome:'explained'});
  // The walk still waits for the rest of Yuna's talk.
  expect(canAct(s)).toBe(false);s=reduceTravel(s,{type:'guide',id:'heat'});expect(canAct(s)).toBe(true);
  expect(reduceTravel(s,{type:'quizReview',id:'humidity'})).toBe(s);expect(s.kr.vitals.heatExposure).toBe(0);
 });
 it('rejects stale photos, wrong places and duplicate keep events',()=>{
  let s=at('coffee_stand');const photo={id:'shot-1',mission:'rain_window' as const,subject:photoSubjects.rain_window.subject,place:'cafe' as const,minute:780,storage:'saved' as const};
  expect(reduceTravel(s,{type:'photoAccepted',id:'rain_window',runId:'stale',photo})).toBe(s);
  expect(reduceTravel(s,{type:'photoAccepted',id:'rain_window',runId:s.kr.runId,photo:{...photo,place:'gangnam'}})).toBe(s);
  const event={type:'photoAccepted' as const,id:'rain_window' as const,runId:s.kr.runId,photo};s=reduceTravel(s,event);expect(s.kr.activities.rain_window.photoId).toBe('shot-1');expect(reduceTravel(s,event)).toBe(s);expect(s.kr.photos).toHaveLength(1);expect(validTravel(s)).toBe(true);
 });
 it('labels observation as observation, not a captured photograph',()=>{
  let s=at('winter_depart');s=reduceTravel(s,{type:'observe',id:'autumn_seoul'});expect(s.kr.activities.autumn_seoul.status).toBe('observed');expect(s.kr.photos).toHaveLength(0);expect(pendingActivity(s)).toBeNull();
 });
 it('migrates only passed gates, preserving v2 comfort, lap, photos and completion',()=>{
  const old=JSON.parse(JSON.stringify(at('umbrella_pick')));old.version=2;old.kr.comfort={heat:43,cold:0,foodRecovery:0};delete old.kr.vitals;delete old.onboarding;delete old.kr.hotDrink;old.kr.photos=[{id:'old-shot',place:'cityhall',minute:780}];delete old.kr.activities;
  const s=migrateTravel(old)!;expect(s.version).toBe(10);expect(s.kr.vitals.heatExposure).toBe(43);expect(s.kr.activities.humidity.status).toBe('legacy');expect(s.kr.activities.rain_window.status).toBe('legacy');expect(s.kr.activities.autumn_seoul.status).toBe('pending');expect(s.kr.photos).toEqual(old.kr.photos);expect(s.kr.completed).toEqual(old.kr.completed);
  const completed=JSON.parse(JSON.stringify(at('return_library')));completed.version=2;completed.kr.comfort={heat:0,cold:0,foodRecovery:0};delete completed.kr.vitals;delete completed.onboarding;delete completed.kr.hotDrink;completed.kr.complete=true;const done=migrateTravel(completed)!;expect(done.kr.complete).toBe(true);expect(done.kr.hotDrink.legacy).toBe(true);expect(activityIds.every(id=>done.kr.activities[id].status==='legacy')).toBe(true);
 });
 it('preserves a new pending gate when the old save is still at that gate',()=>{
  const old={...at('coffee_stand'),version:2};const s=migrateTravel(old)!;expect(pendingActivity(s)).toBe('rain_window');expect(s.kr.activities.humidity.status).toBe('legacy');
 });
 it('starts the pedestrian timer only at the stop line and resets it on departure',()=>{
  let s=at('crossing_wait');for(let n=0;n<10;n++)s=reduceTravel(s,{type:'tick',seconds:1,position:[-16,1,-96]});expect(s.kr.signalSeconds).toBe(0);
  for(let n=0;n<5;n++)s=reduceTravel(s,{type:'tick',seconds:1,position:[1,1,-57]});expect(s.kr.signalSeconds).toBe(5);s=reduceTravel(s,{type:'tick',seconds:1,position:[1,1,-60]});expect(s.kr.signalSeconds).toBe(0);
 });
 it('keeps a paid umbrella owned and stored through a bookmark',()=>{
  let s=at('autumn_depart');s.kr.umbrella={color:'navy',paid:true,placement:'hand',open:true};const st=currentStep(s);s=reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:[st.at[0],0,st.at[1]],runId:s.kr.runId});expect(s.kr.umbrella).toEqual({color:'navy',paid:true,placement:'stored',open:false});
 });
});
describe('beginner photo framing',()=>{
 const base={available:true,inZone:true,visible:true,center:{x:.5,y:.5},rect:{x:.2,y:.2,width:.6,height:.6},front:true};
 it('allows generous framing but never accepts an opaque obstruction or wrong place',()=>{expect(photoFraming(base).ready).toBe(true);expect(photoFraming({...base,visible:false}).reason).toBe('blocked');expect(photoFraming({...base,inZone:false}).reason).toBe('position');expect(photoFraming({...base,center:{x:1.5,y:.5}}).reason).toBe('turnRight');expect(photoFraming({...base,front:false}).ready).toBe(false);});
});

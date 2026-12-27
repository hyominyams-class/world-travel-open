import {expect} from 'vitest';
import {currentStep,newTravel,reduceTravel,validTravel,type TravelState} from '../src/travel/state';
import {isPhotoMission,pendingActivity,quizDefinitions} from '../src/travel/activities';
import {newMapPresentations} from '../src/travel/newMaps/progress';
import {photoSubjects} from '../src/travel/photo';

/** Legal reducer events, including presentation receipts. No UI playback is simulated. */
export function advanceTo(country:'kr'|'rw'|'ru',target:string,field=true):TravelState {
 let state:TravelState={...newTravel(),activeCountry:country,mode:'country'};
 if(field)state[country].questRevision=2;
 state.onboarding.phase='complete';
 let nonce=0;
 for(let n=0;n<70;n++){
  const step=currentStep(state),position=[step.at[0],0,step.at[1]];
  if(step.id===target)return state;
  const before=state;
  if(step.id==='rw_shelter_view'||step.id==='ru_shelter_view'){
   for(let tick=0;tick<64;tick++)state=reduceTravel(state,{type:'tick',seconds:.25,position});
  }
  if(country!=='kr'&&step.presentationPolicy==='actionThenGuide'&&!newMapPresentations(state)[step.id]){
   state=reduceTravel(state,{type:'newMapActionStarted',countryId:country,runId:state[country].runId,id:step.id,place:step.place,position,nonce:++nonce});
   for(let tick=0;tick<64;tick++)state=reduceTravel(state,{type:'tick',seconds:.25,position,stormScene:true});
   state=reduceTravel(state,{type:'scenePresented',countryId:country,runId:state[country].runId,id:step.id,place:step.place,position,nonce,result:'complete'});
  }
  const activity=pendingActivity(state);
  if(activity){
   if(isPhotoMission(activity)){
    const at=photoSubjects[activity].at;
    state=reduceTravel(state,{type:'observe',id:activity,position:[at[0],0,at[1]]});
   }else{
    state=reduceTravel(state,{type:'quizAnswer',id:activity,answer:quizDefinitions[activity].correct});
    state=reduceTravel(state,{type:'quizReview',id:activity});
   }
  }
  if(step.guide)state=reduceTravel(state,{type:'guide',id:step.guide});
  if(currentStep(state).id===step.id){
   if(step.id==='coffee_pick')state.kr.coffee.readySeconds=8;
   if(step.id==='crossing_wait')state.kr.signalSeconds=5;
   if(step.id==='heat_walk'&&!field)state.kr.lap={segment:6,progress:0};
   if(country!=='kr')state=reduceTravel(state,{type:'newMapActionStarted',countryId:country,runId:state[country].runId,id:step.id,place:step.place,position,nonce:++nonce});
   state=reduceTravel(state,{type:'completed',id:step.id,place:step.place,position:step.id==='heat_walk'&&!field?[-2.02,0,23]:position,runId:state[country].runId,nonce});
  }
  expect(currentStep(state).id,`advance ${step.id}`).not.toBe(currentStep(before).id);
  expect(validTravel(state),`valid after ${step.id}`).toBe(true);
 }
 throw Error('Unreachable '+target);
}

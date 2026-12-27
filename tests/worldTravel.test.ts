import {photoSubjects} from '../src/travel/photo';
import { describe,it,expect } from 'vitest';
import { newTravel,reduceTravel,currentStep,saveTravel,loadTravel,validTravel,handItem,canAct } from '../src/travel/state';
import { koreaSteps } from '../src/travel/story';
import {pendingActivity,isPhotoMission,quizDefinitions} from '../src/travel/activities';
const act=(s:ReturnType<typeof newTravel>)=>{const st=currentStep(s);if(st.id==='heat_walk')s={...s,kr:{...s.kr,lap:{segment:6,progress:0}}};return reduceTravel(s,{type:'completed',id:st.id,place:st.place,position:st.id==='heat_walk'&&!s.kr.questRevision?[-2.02,0,23]:[st.at[0],0,st.at[1]],runId:s.kr.runId});};
function start(field=false){let s=act(newTravel());s=reduceTravel(s,{type:'selectDestination',countryId:'kr'});s=reduceTravel(s,{type:'cinematicFinished',countryId:'kr',runId:s.kr.runId});if(!field)delete s.kr.questRevision;return {...s,onboarding:{...s.onboarding,phase:'complete' as const}};}
function review(s:ReturnType<typeof newTravel>){const guide=currentStep(s).guide;if(guide)s=reduceTravel(s,{type:'guide',id:guide});const id=pendingActivity(s);if(!id)return s;if(isPhotoMission(id)){const at=photoSubjects[id].at;return reduceTravel(s,{type:'observe',id,position:[at[0],0,at[1]]});}s=reduceTravel(s,{type:'quizAnswer',id,answer:quizDefinitions[id].correct});return reduceTravel(s,{type:'quizReview',id});}
function advanceTo(id:string){let s=start();for(let n=0;n<60;n++){s=review(s);if(currentStep(s).id===id)return s;if(currentStep(s).id==='coffee_pick')s={...s,kr:{...s.kr,coffee:{...s.kr.coffee,readySeconds:8}}};if(currentStep(s).id==='crossing_wait')s={...s,kr:{...s.kr,signalSeconds:5}};s=act(s);}throw Error('unreachable step '+id);}
describe('world travel: real action ledger',()=>{
 it('requires picking up the book, choosing a country, then cinematic completion',()=>{let s=newTravel();expect(reduceTravel(s,{type:'resume'})).toBe(s);s=act(s);expect(handItem(s)).toBe('none');expect(s.hubIndex).toBe(3);expect(canAct(s)).toBe(false);s=reduceTravel(s,{type:'selectDestination',countryId:'kr'});expect(currentStep(s).id).toBe('cinematic');s=reduceTravel(s,{type:'cinematicFinished',countryId:'kr',runId:s.kr.runId});expect(currentStep(s).id).toBe('heat_walk');});
 it('rejects wrong location, stale request, wrong action and repeated events',()=>{const s=start(),st=currentStep(s);for(const a of [{id:'coffee_pay',position:[...st.at,0]},{id:st.id,position:[0,0,0]}])expect(reduceTravel(s,{type:'completed',...a,place:st.place,runId:s.kr.runId})).toBe(s);const next=act(s);expect(reduceTravel(next,{type:'completed',id:st.id,position:[st.at[0],0,st.at[1]],place:st.place,runId:s.kr.runId})).toBe(next);});
 it('keeps paid coffee on shelf until collected, and never consumes on cancellation',()=>{let s=advanceTo('coffee_pay');s=act(s);expect(s.kr.coffee.paid).toBe(true);expect(s.kr.coffee.placement).toBe('shelf');expect(act(s)).toBe(s);for(let i=0;i<8;i++)s=reduceTravel(s,{type:'tick',seconds:1});s=act(s);expect(handItem(s)).toBe('coffee');for(let guard=0;currentStep(s).id!=='coffee_drink';guard++){if(guard>30)throw new Error('Fixture stalled');s=act(s);}expect(s.kr.seated).toBe(true);expect(s.kr.coffee.remaining).toBe(3);s=act(s);expect(s.kr.coffee.remaining).toBe(2);});
 it('starts rain after the first sip and carries it across the cafe exit',()=>{let s=advanceTo('coffee_drink');expect(s.kr.rainStarted).toBe(false);s=act(s);expect(s.kr.rainStarted).toBe(true);s=advanceTo('cafe_exit');s=act(s);expect(s.kr.rainSeconds).toBeGreaterThanOrEqual(8);expect(currentStep(s).id).toBe('first_rain');});
 it('does not own an umbrella until payment and requires collection',()=>{let s=advanceTo('umbrella_pick');s=act(s);expect(s.kr.umbrella.paid).toBe(false);s=act(s);expect(handItem(s)).toBe('none');s=act(s);expect(s.kr.umbrella.paid).toBe(true);expect(s.kr.umbrella.placement).toBe('table');s=act(s);expect(handItem(s)).toBe('umbrella');});
 it('completes only after the hot drink recovery, stores a single record, and returns to hub',()=>{let s=advanceTo('snack_clean');expect(s.kr.complete).toBe(false);s=act(s);expect(s.kr.complete).toBe(false);const position=[-51.7,1,-20];s=reduceTravel(s,{type:'hotDrink',action:'pick',position});s=reduceTravel(s,{type:'hotDrink',action:'drink',position});s=reduceTravel(s,{type:'hotDrink',action:'return',position});expect(s.kr.complete).toBe(true);expect(s.kr.completed.length).toBe(koreaSteps.length-1);expect(s.history).toHaveLength(1);expect(act(s)).toBe(s);s=reduceTravel(s,{type:'guide',id:'complete'});s=act(s);expect(s.mode).toBe('hub');expect(s.history).toHaveLength(1);expect(validTravel(s)).toBe(true);});
 it('resumes the current country without losing country progress or touching legacy saves',()=>{let s=advanceTo('coffee_drink');const memory=new Map([['seoul.life.v2','legacy']]);const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>void memory.set(k,v)};expect(saveTravel(s,storage)).toBe(true);const resumed=loadTravel(storage);expect(resumed.mode).toBe('country');expect(resumed.kr).toEqual(s.kr);expect(memory.get('seoul.life.v2')).toBe('legacy');expect(saveTravel(s,null)).toBe(false);});
 it('finishes the field route with one onsite observation and every quiz unanswered',()=>{
  let s=start(true);
  for(let n=0;currentStep(s).id!=='return_library';n++){
   if(n>60)throw Error('Field route stalled at '+currentStep(s).id);
   s=review(s);
   if(currentStep(s).id==='coffee_pick')for(let i=0;i<8;i++)s=reduceTravel(s,{type:'tick',seconds:1});
   if(currentStep(s).id==='crossing_wait')s={...s,kr:{...s.kr,signalSeconds:5}};
   s=act(s);
  }
  const position=[-51.7,1,-20];
  for(const action of ['pick','drink','return'] as const)s=reduceTravel(s,{type:'hotDrink',action,position});
  expect(s.kr.fieldObservations).toEqual(['autumn_seoul']);
  expect(s.kr.activities.humidity.status).toBe('pending');
  expect(s.kr.complete).toBe(false);expect(s.history).toHaveLength(0);
  s=act(review(s));expect(s.mode).toBe('hub');expect(s.kr.complete).toBe(true);expect(s.history).toHaveLength(1);expect(validTravel(s)).toBe(true);
 });
 it('validates saves rather than trusting completed flags',()=>{const s=newTravel();expect(validTravel({...s,kr:{...s.kr,index:999}})).toBe(false);expect(validTravel({...s,kr:{...s.kr,complete:true}})).toBe(false);});
});

describe('optional actions do not replace main goals',()=>{
 it('lets the player have water before ordering, with no coffee shortcut',()=>{let s=advanceTo('order');const index=s.kr.index;for(const action of ['pick','place','fill','drink','return'] as const)s=reduceTravel(s,{type:'water',action,position:[-2.05,1.45,3.2]});expect(s.kr.water).toBe('shelf');expect(s.kr.index).toBe(index);expect(s.kr.coffee.ordered).toBe(false);expect(reduceTravel(s,{type:'water',action:'pick',position:[0,0,0]})).toBe(s);});
 it('allows extra seated sips without duplicating completion or negative contents',()=>{let s=advanceTo('coffee_down');const done=[...s.kr.completed];for(let i=0;i<4;i++)s=reduceTravel(s,{type:'extraSip',position:[-2.4,1.45,-1.7]});expect(s.kr.coffee.remaining).toBe(0);expect(s.kr.completed).toEqual(done);});
 it('requires physically returning an unpaid umbrella to the rack before choosing again',()=>{let s=advanceTo('umbrella_counter');expect(reduceTravel(s,{type:'returnUmbrella',position:[2.3,1.45,2.1]})).toBe(s);s=reduceTravel(s,{type:'returnUmbrella',position:[-1.95,1.45,2.72]});expect(currentStep(s).id).toBe('umbrella_pick');expect(s.kr.umbrella.paid).toBe(false);expect(handItem(s)).toBe('none');expect(validTravel(s)).toBe(true);});
});
it('keeps the latest in-tab checkpoint when a denied store or quota failure prevents persistence',()=>{
 const store={getItem:()=>{throw Error('denied');},setItem:()=>{throw Error('denied');}};
 const s=advanceTo('coffee_drink');expect(saveTravel(s,store)).toBe(false);
 const resumed=loadTravel(store);expect(resumed.mode).toBe('country');expect(resumed.kr.index).toBe(s.kr.index);expect(resumed.kr.coffee).toEqual(s.kr.coffee);
});

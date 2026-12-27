import {expect,it} from 'vitest';
import {loadTravel,newTravel,reduceTravel,currentPlace,currentStep,saveTravel,validTravel,type TravelState} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
import {snowSurfaceKind} from '../src/travel/SnowSurface';
it('starts a new profile in the library and resumes the chosen Seoul journey',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 let s=loadTravel(storage);expect(s.mode).toBe('hub');expect(currentPlace(s)).toBe('library');
 for(const id of ['book']){const st=currentStep(s);expect(st.id).toBe(id);s=reduceTravel(s,{type:'completed',id,place:'library',position:[st.at[0],0,st.at[1]],runId:s.kr.runId});}
 expect(s.hubIndex).toBe(3);expect(currentStep(s).id).toBe('depart');
 s=reduceTravel(s,{type:'selectDestination',countryId:'kr'});s=reduceTravel(s,{type:'cinematicFinished',countryId:'kr',runId:s.kr.runId});expect(currentPlace(s)).toBe('cityhall');
 s=reduceTravel(s,{type:'tutorialContinue'});s=reduceTravel(s,{type:'pose',place:'cityhall',pose:{position:[-4,1.59,24],target:[-9,1.59,26]}});saveTravel(s,storage);
 const restored=loadTravel(storage);expect(restored.kr.poses).toEqual(s.kr.poses);expect(restored.onboarding).toEqual(s.onboarding);expect(restored.mode).toBe('country');expect(validTravel(restored)).toBe(true);
});
it('accepts arrival without centimetre aiming and protects practice from exhaustion',()=>{
 const s:TravelState={...newTravel(),mode:'country'};s.onboarding={...s.onboarding,phase:'walk',walkMeters:7.9};
 const next=reduceTravel(s,{type:'walkSample',place:'cityhall',from:[-9.25,0,26.16],to:[-9.30,0,26.19],seconds:.1,running:false});expect(next.onboarding.phase).toBe('run_intro');
 expect(reduceTravel(s,{type:'exposure',place:'cityhall',position:[-9,0,26],seconds:1,shade:false,stationary:false,running:true,moving:true}).kr.vitals).toEqual(s.kr.vitals);
});
it('returns from the actual hot-drink location rather than an injected return position',()=>{
 let s:TravelState={...newTravel(),mode:'country'};s.kr.index=koreaSteps.length-1;s.kr.completed=koreaSteps.slice(0,-1).map(x=>x.id);
 for(const id of Object.keys(s.kr.activities) as (keyof typeof s.kr.activities)[])s.kr.activities[id]={status:'legacy'};
 const position=[-51,1.59,-20];for(const action of ['pick','drink','return'] as const)s=reduceTravel(s,{type:'hotDrink',action,position});
 s=reduceTravel(s,{type:'guide',id:'complete'});s=reduceTravel(s,{type:'completed',id:'return_library',place:'gangnam',position,runId:s.kr.runId});expect(s.mode).toBe('hub');expect(s.history).toHaveLength(1);expect(validTravel(s)).toBe(true);
 for(let i=0;i<2;i++){const step=currentStep(s);s=reduceTravel(s,{type:'completed',id:step.id,place:step.place,position:[step.at[0],0,step.at[1]],runId:s.kr.runId});}
 expect(s.mode).toBe('hub');expect(s.hubIndex).toBe(3);expect(s.history).toHaveLength(1);
});
it('snow covers exterior paving and roofs while excluding people, glass and crossing paint',()=>{
 expect(snowSurfaceKind('NightBaked GN paving')).toBe('surface');expect(snowSurfaceKind('Tower concrete')).toBe('surface');expect(snowSurfaceKind('GN asphalt')).toBe('road');
 for(const n of ['GN skin.001','Tower glass','GN white','SignatureBaked Tower Signature floor'])expect(snowSurfaceKind(n)).toBeNull();
});

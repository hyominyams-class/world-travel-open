import {describe,expect,it} from 'vitest';
import {canAct,currentPlace,currentStep,handItem,loadTravel,migrateTravel,newTravel,reduceTravel,saveTravel,validTravel,type TravelState} from '../src/travel/state';
import {hubSteps,koreaSteps} from '../src/travel/story';
import {singaporeSteps} from '../src/travel/singapore/story';
import {countryOrder} from '../src/travel/countries';

const complete=(s:TravelState,id:string,position:number[])=>reduceTravel(s,{type:'completed',id,position,place:'library',runId:s[s.activeCountry].runId});
const destinations=()=>complete(newTravel(),'book',[0,0,-2.8]);
const select=(s:TravelState,countryId:'kr'|'sg')=>reduceTravel(s,{type:'selectDestination',countryId});
const end=(s:TravelState)=>reduceTravel(s,{type:'cinematicFinished',countryId:s.activeCountry,runId:s[s.activeCountry].runId});
describe('book contact, country cards and arrival cinematic',()=>{
 it.each(countryOrder)('opens country cards on the first valid book input for %s',activeCountry=>{
  const start={...newTravel(),activeCountry};
  expect(end(start)).toBe(start);
  expect(complete(start,'book_table',[1.85,0,1.5])).toBe(start);
  expect(complete(start,'book',[50,0,50])).toBe(start);
  expect(reduceTravel(start,{type:'completed',id:'book',position:[0,0,-2.8],place:'library',runId:'stale'})).toBe(start);
  expect(select(start,'sg')).toBe(start);
  const s=complete(start,'book',[0,0,-2.8]);
  expect(currentPlace(s)).toBe('library');expect(currentStep(s).id).toBe('depart');expect(s.hubIndex).toBe(3);
  expect(handItem(s)).toBe('none');expect(canAct(s)).toBe(false);
  expect(complete(s,'book',[0,0,-2.8])).toBe(s);
  expect(complete(s,'book_table',[1.85,0,1.5])).toBe(s);
 });
 it('resumes a save from the old book-carrying step at country selection',()=>{
  const previous={...newTravel(),hubIndex:1};
  const restored=loadTravel({getItem:()=>JSON.stringify(previous)});
  expect(restored.hubIndex).toBe(3);expect(handItem(restored)).toBe('none');
  for(const country of countryOrder)expect(restored[country]).toEqual(previous[country]);
 });
 it('starts the chosen film and enters a fresh Korean journey once',()=>{
  const s=select(destinations(),'kr');expect(currentStep(s).id).toBe('cinematic');expect(canAct(s)).toBe(false);
  const next=end(s);expect(next.mode).toBe('country');expect(currentStep(next).id).toBe('heat_walk');expect(next.onboarding.phase).toBe('unseen');
  expect(currentPlace(next)).toBe('cityhall');expect(handItem(next)).not.toBe('book');
  expect(next.kr).toBe(s.kr);expect(end(next)).toBe(next);expect(validTravel(next)).toBe(true);
  expect(reduceTravel(s,{type:'cinematicFinished',countryId:'kr',runId:'stale-run'})).toBe(s);
 });
 it('resumes the chosen country after the film without resetting progress or photos',()=>{
  const s=destinations();s.kr.index=4;s.kr.completed=koreaSteps.slice(0,4).map(st=>st.id);s.kr.photos=[{id:'memory',place:'cityhall',minute:780}];
  const next=end(select(s,'kr'));expect(next.mode).toBe('country');expect(next.kr).toBe(s.kr);expect(next.kr.photos).toHaveLength(1);
 });
 it('plays the Singapore film and enters its own first place exactly once',()=>{
  const s=destinations();expect(end(s)).toBe(s);const film=select(s,'sg');expect(film.activeCountry).toBe('sg');expect(film.mode).toBe('hub');expect(currentStep(film).id).toBe('cinematic');expect(canAct(film)).toBe(false);
  const next=end(film);expect(next.mode).toBe('country');expect(currentStep(next).id).toBe('sg_sun_walk');expect(next.sg).toEqual({...s.sg,questRevision:2});expect(next.kr).toBe(s.kr);expect(end(next)).toBe(next);expect(validTravel(next)).toBe(true);
  expect(reduceTravel(film,{type:'cinematicFinished',countryId:'kr',runId:film.sg.runId})).toBe(film);
  expect(reduceTravel(film,{type:'cinematicFinished',countryId:'sg',runId:film.kr.runId})).toBe(film);
 });
 it('preserves Singapore observations, equipment and poses when resuming after the film',()=>{
  const s=destinations();s.sg.index=23;s.sg.completed=singaporeSteps.slice(0,23).map(st=>st.id);s.sg.observations=['wet_sun'];s.sg.poses.sg_kampong={position:[-8,.08,-45],target:[0,1,-48]};s.sg.photos=[{id:'sg-memory',place:'sg_marina',minute:780}];s.sg.umbrella={...s.sg.umbrella,paid:true,placement:'returned'};
  expect(validTravel(s)).toBe(true);
  const next=end(select(s,'sg'));expect(next.mode).toBe('country');expect(next.sg).toBe(s.sg);expect(next.kr).toBe(s.kr);expect(next.sg.observations).toEqual(['wet_sun']);
 });
 it('plays again for Singapore free visits and resets only a chosen new journey',()=>{
  const s=destinations();s.sg.index=singaporeSteps.length-1;s.sg.completed=singaporeSteps.map(st=>st.id);s.sg.complete=true;s.sg.photos=[{id:'sg-memory',place:'sg_marina',minute:780}];const korea=s.kr;
  for(const id of Object.keys(s.sg.activities))s.sg.activities[id as keyof typeof s.sg.activities]={status:'legacy'};
  expect(validTravel(s)).toBe(true);
  const next=end(select(s,'sg'));expect(next.mode).toBe('free');expect(next.freePlace).toBe('sg_marina');expect(next.sg).toBe(s.sg);
  expect(validTravel(next)).toBe(true);
  const fresh=reduceTravel(s,{type:'selectDestination',countryId:'sg',newJourney:true});expect(fresh.mode).toBe('hub');expect(fresh.hubIndex).toBe(2);expect(fresh.sg.runId).not.toBe(s.sg.runId);expect(fresh.sg.photos).toEqual(s.sg.photos);expect(fresh.kr).toBe(korea);expect(end(fresh).mode).toBe('country');
 });
 it('keeps photos and the other country when a new journey is chosen',()=>{
  const s=destinations();s.kr.index=4;s.kr.completed=koreaSteps.slice(0,4).map(st=>st.id);s.kr.photos=[{id:'memory',place:'cityhall',minute:780}];const singapore=s.sg;
  const next=reduceTravel(s,{type:'selectDestination',countryId:'kr',newJourney:true});expect(next.kr.index).toBe(0);expect(next.kr.runId).not.toBe(s.kr.runId);expect(next.kr.photos).toEqual(s.kr.photos);expect(next.sg).toBe(singapore);expect(end(next).mode).toBe('country');
 });
 it('opens a completed country for free exploration after its film',()=>{
  const s=destinations();s.kr.index=koreaSteps.length-1;s.kr.completed=koreaSteps.map(st=>st.id);s.kr.complete=true;s.kr.hotDrink.legacy=true;
  for(const id of Object.keys(s.kr.activities))s.kr.activities[id as keyof typeof s.kr.activities]={status:'legacy'};
  expect(validTravel(s)).toBe(true);const next=end(select(s,'kr'));expect(next.mode).toBe('free');expect(next.freePlace).toBe('cityhall');expect(validTravel(next)).toBe(true);
 });
 it('keeps all four v4 hub slots valid and safely re-enters after interrupted video',()=>{
  for(let i=0;i<4;i++){
   const old={...newTravel(),hubIndex:i};const s=migrateTravel(old)!;
   expect(validTravel(s)).toBe(true);expect(s.hubIndex).toBe(i);expect(s.kr).toEqual(old.kr);
  }
  const values=new Map<string,string>(),storage={setItem:(k:string,v:string)=>{values.set(k,v);},getItem:(k:string)=>values.get(k)??null};
  const s=destinations();s.kr.photos=[{id:'saved',place:'cityhall',minute:780}];saveTravel(s,storage);
  const restored=loadTravel(storage);expect(restored.hubIndex).toBe(3);expect(restored.mode).toBe('hub');expect(restored.kr).toEqual(s.kr);
 });
 it('returns an interrupted Singapore film to the library without changing either country',()=>{
  const values=new Map<string,string>(),storage={setItem:(k:string,v:string)=>void values.set(k,v),getItem:(k:string)=>values.get(k)??null};
  const s=destinations();s.sg.photos=[{id:'memory',place:'sg_marina',minute:780}];s.sg.poses.sg_marina={position:[12,.08,18],target:[20,.3,6]};
  const film=select(s,'sg');expect(saveTravel(film,storage)).toBe(true);
  const restored=loadTravel(storage);expect(restored.mode).toBe('hub');expect(restored.hubIndex).toBe(0);expect(restored.activeCountry).toBe('sg');expect(restored.sg).toEqual(s.sg);expect(restored.kr).toEqual(s.kr);expect(validTravel(restored)).toBe(true);
 });
});

import {bookRestHeight,BOOK_BOTTOM_OFFSET} from '../src/travel/bookPlacement';
describe('closed book surface support',()=>{
 it('rejects the observed edge overhang and uneven bevel instead of trusting the centre',()=>{
  expect(bookRestHeight([undefined,undefined,undefined,.92328,.92328,.92328,.94502,.94502,.94502])).toBeUndefined();
  expect(bookRestHeight([.92328,.92328,.92328,.94502,.94502,.94502,.94502,.94502,.94502])).toBeUndefined();
 });
 it('places the complete book just above the measured flat countertop',()=>{
  const surface=.9450181703280122,root=bookRestHeight(Array(9).fill(surface))!;
  expect(root-BOOK_BOTTOM_OFFSET-surface).toBeCloseTo(.001,6);
  expect(bookRestHeight(Array(9).fill(NaN))).toBeUndefined();
 });
});

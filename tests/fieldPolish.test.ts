import {advanceTo} from './advanceTravel';
import {readFileSync} from 'node:fs';
import type {ReactElement} from 'react';
import type {Locale,MessageKey} from '../src/i18n/catalog';
import type {CountryId} from '../src/travel/countries';
import {isQuiz} from '../src/travel/activities';
import {CountryRecords} from '../src/travel/TravelEntry';
import {TravelDestinations} from '../src/travel/TravelDestinations';
import {destinationCards} from '../src/travel/destinationContent';
import {worldComparisonMessages} from '../src/travel/worldComparisonMessages';
import {countryMilestones,countryComparisonProfiles,countryProgressSummary,passportStampKeys,worldSummary} from '../src/travel/worldComparison';
import {TravelInteractionHud} from '../src/travel/TravelInteractionHud';
import {resolveInteractions,type HudAction} from '../src/travel/hudPresentation';
import {fieldDiscoveries,countryDiscoveries,nearbyFieldDiscovery,validFieldDiscoveryId} from '../src/travel/fieldDiscoveries';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it,vi} from 'vitest';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Ray} from '@babylonjs/core/Culling/ray';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {TravelWorld} from '../src/travel/TravelWorld';
import {perfFlag} from '../src/life/perfFlags';
import {LocaleContext} from '../src/i18n/context';
import {messages,translate} from '../src/i18n/catalog';
import {FieldJourneyRecords} from '../src/travel/FieldJourneyRecords';
import {activityKey,isPhotoMission,offeredFieldQuiz,pendingActivity,quizDefinitions,type QuizId} from '../src/travel/activities';
import {countryDefinitions,countryOrder} from '../src/travel/countries';
import {actionNarration} from '../src/travel/actionNarrations';
import {gaugePages,guideConversation,guideConversations} from '../src/travel/guideContent';
import {guideKey} from '../src/travel/story';
import {DUST_TIMING} from '../src/travel/egypt/weather';
import {newMapPresentations} from '../src/travel/newMaps/progress';
import {photoSubjects} from '../src/travel/photo';
import {canAct,currentPlace,currentStep,hasResumableTravel,migrateTravel,newTravel,reduceTravel,validTravel,type TravelState} from '../src/travel/state';

describe('interaction occlusion ray contract',()=>{
 // Exercise the scene method without constructing props, actors or a renderer.
 const blocked=Reflect.get(TravelWorld.prototype,'interactionBlocked');
 const position=new Vector3(-45.905,.14,-16),anchor=new Vector3(-45.46,.96,-16);
 function fixture(pick:{hit:boolean;distance:number}|null){
  const pickWithRay=vi.fn((_ray:Ray,_predicate:(mesh:AbstractMesh)=>boolean,_fastCheck:boolean)=>pick);
  return {pickWithRay,world:{place:'gangnam',player:{position},scene:{pickWithRay},worldMeshSet:new Set<AbstractMesh>()}};
 }
 it.each([
  {pick:null,expected:false},
  {pick:{hit:false,distance:.05},expected:false},
  {pick:{hit:true,distance:1.358},expected:false},
  {pick:{hit:true,distance:NaN},expected:false},
  {pick:{hit:true,distance:Infinity},expected:false},
  {pick:{hit:true,distance:.05},expected:true},
 ])('accepts only finite hits within the short cleanup ray: $pick',({pick,expected})=>{
  const {world,pickWithRay}=fixture(pick);
  expect(blocked.call(world,anchor)).toBe(expected);
  const [ray,,fastCheck]=pickWithRay.mock.calls[0];
  expect(ray.length).toBeCloseTo(Math.hypot(.445,.38)-.45,6);
  expect(ray.direction.length()).toBeCloseTo(1,6);
  // 3-11 `pickCache`: any hit within the ray length blocks, so the first hit is enough.
  expect(fastCheck).toBe(perfFlag('pickCache'));
 });
 it('includes the endpoint but rejects hits beyond it even without a picked point',()=>{
  const pick={hit:true,distance:0},{world,pickWithRay}=fixture(pick);
  // Each call stands for a fresh pick: drop the result the check keeps while the player stands still.
  const fresh=()=>{Reflect.deleteProperty(world,'blockedAt');return blocked.call(world,anchor);};
  fresh();
  pick.distance=pickWithRay.mock.calls[0][0].length;
  expect(fresh()).toBe(true);
  pick.distance+=.00001;
  expect(fresh()).toBe(false);
 });
 it('reuses the answer while the player and the target stay put, and picks again after moving',()=>{
  const {world,pickWithRay}=fixture({hit:true,distance:.05});
  world.player.position=position.clone();
  expect(blocked.call(world,anchor)).toBe(true);
  expect(blocked.call(world,anchor)).toBe(true);
  expect(pickWithRay).toHaveBeenCalledTimes(perfFlag('pickCache')?1:2);
  world.player.position.x+=.05;
  blocked.call(world,anchor);
  expect(pickWithRay).toHaveBeenCalledTimes(perfFlag('pickCache')?2:3);
 });
 it('excludes far sector shells while retaining visible enabled world geometry',()=>{
  const {world,pickWithRay}=fixture(null);
  const mesh=(name:string,isVisible=true,enabled=true)=>({name,isVisible,isEnabled:()=>enabled}) as AbstractMesh;
  const local=mesh('cleanup wall'),far=mesh('GEN_SignatureFar sector -1 -1 Tower Signature metal');
  const hidden=mesh('hidden',false),disabled=mesh('disabled',true,false),other=mesh('prop outside world set');
  for(const candidate of [local,far,hidden,disabled])world.worldMeshSet.add(candidate);
  blocked.call(world,anchor);
  const predicate=pickWithRay.mock.calls[0][1];
  expect([local,far,hidden,disabled,other].map(predicate)).toEqual([true,false,false,false,false]);
 });
 it.each([0,.005,.01,.45,.455])('skips picking when anchor distance %s leaves no meaningful ray',length=>{
  const {world,pickWithRay}=fixture({hit:true,distance:0});
  world.player.position=Vector3.Zero();
  expect(blocked.call(world,new Vector3(length,1.2,0))).toBe(false);
  expect(pickWithRay).not.toHaveBeenCalled();
 });
});



describe('WP-1 field journey polish',()=>{
 it('registers Egypt photo guides and optional photo-step objectives in ko/en/es',()=>{
  const keys=[activityKey('eg_pyramids','guide'),activityKey('eg_oasis_farm','guide'),
   'travel.fieldJourney.merlion','travel.fieldJourney.pyramids','travel.fieldJourney.kigaliHills','travel.fieldJourney.winterCoastStep'] as const;
  for(const key of keys){
   expect(messages[key]).toHaveLength(3);
   for(const locale of ['ko','en','es'] as const){
    expect(translate(locale,key).trim().length).toBeGreaterThan(1);
    expect(translate(locale,key)).not.toContain('travel.');
   }
  }
 });
 it.each(['ko','en','es'] as const)('renders completed Egypt observations without raw keys in %s',locale=>{
  const state=newTravel();state.activeCountry='eg';
  state.eg={...state.eg,questRevision:2,complete:true,fieldObservations:['eg_oasis_farm']};
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},
   createElement(FieldJourneyRecords,{state,onAnswer:()=>{}})));
  expect(html).toContain(translate(locale,'travel.fieldJourney.observations'));
  expect(html).toContain(translate(locale,'travel.photo.eg_oasis_farm.guide'));
  expect(html).not.toContain('travel.');
 });
 it('drinks water at the current Giza shelter and rejects its old location',()=>{
  const state:TravelState={...newTravel(),activeCountry:'eg',mode:'country'};
  const next=reduceTravel(state,{type:'egyptWater',position:[97,0,106]});
  expect(next.eg.egypt?.food.waterSips).toBe(1);
  expect(reduceTravel(state,{type:'egyptWater',position:[-23,0,-62]})).toBe(state);
 });
 const quizCases=[
  ['kr','crossing_wait','winter_wind',['coat','gloves']],
  ['rw','rw_to_musanze','rw_altitude',['rw_city_view','rw_city_photo']],
  ['rw','rw_to_kinigi','rw_local_meal',['rw_meal_talk','rw_meal_tidy','rw_meal_stand']],
  ['kr','cafe_door','humidity',['street']],
  ['ru','ru_wind_walk','ru_polar_night',['ru_town_view','ru_coat','ru_gloves']],
  ['ru','ru_station_walk','ru_meal_layers',['ru_to_station','ru_station_arrive']],
 ] as const;
 for(const [country,target,quiz,tail] of quizCases)it(`keeps ${quiz} after ${tail.join(' → ')} and clears it after answering`,()=>{
  const state=advanceTo(country,target);
  expect(state[country].completed.slice(-tail.length)).toEqual(tail);
  const original=structuredClone(state);
  expect(offeredFieldQuiz(state)).toBe(quiz);
  expect(state).toEqual(original);
  const next=reduceTravel(state,{type:'fieldQuiz',countryId:country,id:quiz,answer:quizDefinitions[quiz].correct});
  expect(next[country].activities[quiz].status).toBe('complete');
  expect(offeredFieldQuiz(next)).toBeUndefined();
  expect(next[country].completed).toEqual(state[country].completed);
  expect(validTravel(next)).toBe(true);
 });
 it('only offers field quizzes in the country scene, within five steps and the current place boundary',()=>{
  const state=advanceTo('kr','cafe_door');
  expect(currentPlace(state)).toBe('myeongdong');
  expect(offeredFieldQuiz({...state,mode:'hub'})).toBeUndefined();
  expect(offeredFieldQuiz({...state,mode:'free'})).toBeUndefined();
  const legacy=structuredClone(state);delete legacy.kr.questRevision;
  expect(offeredFieldQuiz(legacy)).toBeUndefined();
  const cafe=advanceTo('kr','coffee_pay');
  expect(offeredFieldQuiz(cafe)).toBeUndefined();
  const old=advanceTo('kr','snack_clean');
  expect(old.kr.completed.length-old.kr.completed.indexOf('coat')).toBeGreaterThan(5);
  expect(offeredFieldQuiz(old)).toBeUndefined();
  const recent=advanceTo('rw','rw_to_kinigi');
  recent.rw.activities.rw_local_meal={status:'complete',answer:quizDefinitions.rw_local_meal.correct,outcome:'correct'};
  expect(offeredFieldQuiz(recent)).toBeUndefined(); // Earlier farm question is more than five actions back.
 });
 it('offers the farm question through nearby restaurant actions',()=>{
  const state=advanceTo('rw','rw_meal_pay');
  expect(offeredFieldQuiz(state)).toBe('rw_farm_conditions');
  const quiz=offeredFieldQuiz(state) as QuizId;
  expect(offeredFieldQuiz(reduceTravel(state,{type:'fieldQuiz',countryId:'rw',id:quiz,answer:quizDefinitions[quiz].correct}))).toBeUndefined();
 });
 it('includes the fifth recent step and excludes the sixth',()=>{
  const fifth=advanceTo('rw','rw_meal_sit');
  expect(fifth.rw.completed.at(-5)).toBe('rw_farm_view');
  expect(offeredFieldQuiz(fifth)).toBe('rw_farm_conditions');
  expect(offeredFieldQuiz(advanceTo('rw','rw_meal_eat'))).toBeUndefined();
 });
 it.each([['rw','rw_meal_pay'],['ru','ru_gloves']] as const)('preserves %s progress on cancelling %s and accepts a manual retry', (country,id)=>{
  const state=advanceTo(country,id),step=currentStep(state),position=[step.at[0],0,step.at[1]];
  const action={countryId:country,runId:state[country].runId,id,place:step.place,position};
  const started=reduceTravel(state,{type:'newMapActionStarted',...action,nonce:100});
  const cancelled=reduceTravel(started,{type:'newMapActionCancelled',nonce:100});
  expect(cancelled[country].completed).toEqual(state[country].completed);
  expect(cancelled[country].pendingMapAction).toBeUndefined();
  expect(reduceTravel(cancelled,{type:'completed',...action,nonce:100})).toBe(cancelled);
  const retried=reduceTravel(cancelled,{type:'newMapActionStarted',...action,nonce:101});
  const finished=reduceTravel(retried,{type:'completed',...action,nonce:101});
  expect(finished[country].completed.at(-1)).toBe(id);
  expect(validTravel(finished)).toBe(true);
 });
 it('enables resume for progress, poses or photos in every country at the initial hub',()=>{
  expect(hasResumableTravel(newTravel())).toBe(false);
  for(const country of countryOrder)for(const kind of ['progress','pose','photo']){
   const state=newTravel(),place=countryDefinitions[country].firstPlace;
   if(kind==='progress')state[country].index=1;
   if(kind==='pose')state[country].poses[place]={position:[1,0,2],target:[1,0,3]};
   if(kind==='photo')state[country].photos.push({id:'kept',place,minute:780});
   expect(state.hubIndex).toBe(0);expect(state.activeCountry).toBe('kr');
   expect(hasResumableTravel(state),`${country} ${kind}`).toBe(true);
  }
 });
 it('preserves valid v10 legacy saves and revision 2 progress without changing step IDs or counts',()=>{
  expect(countryOrder.map(id=>countryDefinitions[id].steps.length)).toEqual([43,27,24,30,30]);
  for(const country of ['kr','rw','ru'] as const)for(const field of [false,true]){
   const target=country==='kr'?'crossing_wait':country==='rw'?'rw_to_kinigi':'ru_station_walk';
   const state=advanceTo(country,target,field),original=structuredClone(state);
   expect(state.version).toBe(10);
   expect(state[country].questRevision).toBe(field?2:undefined);
   expect(validTravel(state)).toBe(true);
   expect(migrateTravel(JSON.parse(JSON.stringify(state)))).toEqual(state);
   expect(state).toEqual(original);
  }
 });
});

describe('WP-2 country copy and field journey conversations',()=>{
 const locales=['ko','en','es'] as const;
 const fieldState=(country:TravelState['activeCountry']):TravelState=>{
  const state=newTravel();state.activeCountry=country;state.mode='country';state[country].questRevision=2;return state;
 };
 const pages=(state:TravelState,id:string)=>{
  const conversation=guideConversation(id,guideKey(id),state);
  expect(conversation.question,id).toBeUndefined();
  return [...conversation.intro,...(conversation.outro??[])];
 };
 it('uses consistent Korean stamina and fava-bean terms throughout the catalog',()=>{
  for(const [key,row] of Object.entries(messages))expect(row[0],key).not.toMatch(/스태미너|잠두콩/);
 });
 it('provides three non-empty locales and identical placeholders for every travel message',()=>{
  const parameters=(text:string)=>[...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
  for(const [key,row] of Object.entries(messages).filter(([key])=>key.startsWith('travel.'))){
   expect(row,key).toHaveLength(3);
   for(const text of row){expect(text.trim().length,key).toBeGreaterThan(0);expect(parameters(text),key).toEqual(parameters(row[0]));}
  }
 });
 it.each([
  ['eg','eg_arrival',['travel.lesson.eg_arrival.1','travel.lesson.eg_arrival.2','travel.lesson.eg_arrival.3']],
  ['eg','eg_cairo',['travel.lesson.eg_cairo.1','travel.lesson.eg_cairo.2','travel.lesson.eg_cairo.3']],
  ['sg','sg_arrival',['travel.guide.sg_arrival','travel.guide.sg_gauges','travel.guide.sg_yearRound','travel.guide.sg_findShade']],
  ['sg','sg_squall',['travel.guide.sg_squall','travel.guide.sg_squallName','travel.guide.sg_squallGauge']],
  ['sg','sg_afterRain',['travel.guide.sg_afterRain','travel.guide.sg_afterRainGauge','travel.guide.sg_toForest']],
  ['kr','heat',['travel.fieldGuide.krHeat','travel.lesson.heatGauges','travel.lesson.heatHumid','travel.lesson.heatRest']],
  ['kr','cafe',['travel.lesson.cafe','travel.lesson.studentTea']],
  ['kr','complete',['travel.lesson.complete','travel.lesson.seasonsLife']],
  ['sg','sg_complete',['travel.guide.sg_complete','travel.guide.sg_summary']],
  ['eg','eg_spring',['travel.lesson.eg_spring.1','travel.lesson.eg_spring.2']],
  ['eg','eg_layers',['travel.lesson.eg_layers.craft','travel.lesson.eg_layers.1','travel.lesson.eg_layers.2','travel.fieldGuide.egLayers']],
 ] as const)('keeps the intentionally curated %s / %s pages', (country,id,expected)=>{
  expect(pages(fieldState(country),id)).toEqual(expected);
 });
 it.each([
  ['kr','heat'],['sg','sg_merlion'],['eg','eg_pyramids'],['eg','eg_layers'],['eg','eg_complete'],['rw','rw_complete'],['ru','ru_complete'],
 ] as const)('removes lap and forced-photo instructions from %s / %s', (country,id)=>{
  const state=fieldState(country),before=structuredClone(state);
  for(const key of pages(state,id)){
   expect(messages[key],key).toHaveLength(3);
   for(const locale of locales)expect(translate(locale,key).trim().length,key).toBeGreaterThan(0);
   expect(translate('ko',key),key).not.toMatch(/한 바퀴|사진으로 남겨|두 장의 사진|사진첩/);
  }
  expect(state).toEqual(before);
 });
 it('keeps gauge references in marked pages and preserves both tutorial parameters',()=>{
  for(const country of countryOrder)for(const id of Object.keys(guideConversations))for(const key of pages(fieldState(country),id)){
   if(!gaugePages.has(key))expect(translate('ko',key),key).not.toMatch(/온도계|습도계/);
  }
  for(const key of gaugePages)for(const locale of locales)expect(translate(locale,key),key).toMatch(/\{(temperature|humidity)\}/);
  for(const locale of locales){
   const tutorial=translate(locale,'travel.fieldJourney.tutorialRelation');
   expect(tutorial).toContain('{temperature}');expect(tutorial).toContain('{humidity}');
   expect(tutorial).not.toMatch(/한 바퀴|your lap|una vuelta/);
  }
 });
 it('preserves legacy conversation pages and quiz links outside field journeys',()=>{
  for(const country of countryOrder)for(const revision of [undefined,1]){
   const state=fieldState(country);state[country].questRevision=revision;
   for(const [id,base] of Object.entries(guideConversations))expect(guideConversation(id,guideKey(id),state),id).toEqual(base);
  }
  const hub=fieldState('kr');hub.mode='hub';
  expect(guideConversation('heat',guideKey('heat'),hub)).toEqual(guideConversations.heat);
 });
 it('keeps the stopped-rain, passed-storm and cleared-dust branches',()=>{
  const seoul=fieldState('kr');seoul.kr.rainSeconds=240;
  // Shopping time alone cannot end the authored shower.
  expect(pages(seoul,'summerRain')[0]).toBe('travel.lesson.rainContinuing');
  seoul.kr.completed.push('rain_rest');
  expect(pages(seoul,'summerRain')).toEqual(['travel.lesson.rainPassed','travel.fieldJourney.afterRain']);
  const rwanda=fieldState('rw');
  expect(pages(rwanda,'rw_rain')[0]).toBe('travel.rw.guide.rain.1');
  rwanda.rw.rwanda!.rain.completed=true;
  expect(pages(rwanda,'rw_rain')).toEqual(['travel.rw.rain.passed','travel.rw.guide.rain.1']);
  const russia=fieldState('ru');
  expect(pages(russia,'ru_shelter')[0]).toBe('travel.ru.guide.shelter.1');
  russia.ru.russia!.drift.completed=true;
  expect(pages(russia,'ru_shelter')).toEqual(['travel.ru.wind.passed','travel.ru.guide.shelter.1']);
  const egypt=fieldState('eg');egypt.eg.egypt!.dust.seconds=DUST_TIMING.clear-1;
  expect(pages(egypt,'eg_dust')[0]).toBe('travel.lesson.eg_dust.1');
  egypt.eg.egypt!.dust.seconds=DUST_TIMING.clear;
  expect(pages(egypt,'eg_dust')).toEqual(['travel.lesson.eg_dust.cleared.1','travel.lesson.eg_dust.2','travel.lesson.eg_dust.3','travel.lesson.eg_dust.cleared.4']);
 });
 it('gives every Rwanda and Russia action immersive captions in all locales',()=>{
  for(const country of ['rw','ru'] as const)for(const step of countryDefinitions[country].steps){
   const entry=actionNarration(country,step)!;
   expect(entry,step.id).toBeDefined();
   for(const key of [entry.title,entry.body]){
    expect(key).toMatch(/^travel\.actionStory\./);
    for(const locale of locales){
     const text=translate(locale,key);
     expect(text.trim().length,`${step.id} ${locale}`).toBeGreaterThan(0);
     expect(text).not.toMatch(/촬영 연도|방문 가능 여부|확인되지 않았어요|conflicting dates|visitor access|camera location|fechas contradictorias|acceso actual|punto exacto/i);
    }
   }
  }
  // Archival attribution remains available in the field guide, away from live captions.
  expect(translate('ko','travel.field.ruStation.detail')).toContain('촬영 연도');
  expect(translate('ko','travel.field.ruStation.detail')).toContain('방문 가능 여부');
  expect(translate('ko','travel.field.ruTundra.detail')).toContain('확인되지 않았어요');
  expect(actionNarration('ru',{id:'ru_station_view'})?.photo).toBe('ru-tiksi-station');
  expect(actionNarration('ru',{id:'ru_tundra_view'})?.photo).toBe('ru-tiksi-tundra');
  expect(actionNarration('rw',{id:'rw_meal_eat'})?.food).toBe('rw_potato_beans');
  expect(actionNarration('ru',{id:'ru_meal_eat'})?.food).toBe('ru_fish_soup');
 });
});

describe('WP-3 active field gameplay',()=>{
 const locales=['ko','en','es'] as const;
 const durations={
  kr:{first_rain:6,view:7,dusk:8,gangnam_view:7},
  sg:{sg_shade:7,sg_arcade:7,sg_squall:8,sg_roots:7},
  eg:{eg_dust_clear:6,eg_water_source:4,eg_follow_water:5,eg_cairo_street:7,eg_meal_order:5,eg_meal:8},
  rw:{rw_city_view:7,rw_farm_view:7,rw_shelter_view:8,rw_volcano_view:7},
  ru:{ru_town_view:7,ru_shelter_view:8,ru_station_view:7,ru_tundra_view:7},
 };
 it('shortens all curated field views while preserving authored legacy seconds',()=>{
  for(const country of countryOrder)for(const [id,seconds] of Object.entries(durations[country])){
   const state=newTravel();state.activeCountry=country;state.mode='country';
   const base=countryDefinitions[country].steps.find(step=>step.id===id)!;
   state[country].index=countryDefinitions[country].steps.indexOf(base);
   expect(currentStep(state).seconds,id).toBe(base.seconds);
   state[country].questRevision=2;
   expect(currentStep(state).seconds,id).toBe(seconds);
   expect(base.seconds,id).toBeGreaterThan(seconds);
  }
 });
 it.each([false,true])('requires %s field irrigation time, keeping legacy at 20s',field=>{
  let state=newTravel();state.activeCountry='eg';state.mode='country';
  state.eg.index=countryDefinitions.eg.steps.findIndex(step=>step.id==='eg_follow_water');
  if(field)state.eg.questRevision=2;
  state.eg.egypt!.irrigation.opened=true;
  state.eg.egypt!.irrigation.seconds=9.75;expect(canAct(state)).toBe(false);
  state.eg.egypt!.irrigation.seconds=10;expect(canAct(state)).toBe(field);
  state.eg.egypt!.irrigation.seconds=19.75;expect(canAct(state)).toBe(field);
  state.eg.egypt!.irrigation.seconds=20;expect(canAct(state)).toBe(true);
 });
 it.each(['rw','ru'] as const)('doubles the sheltered %s wait only before presentation readiness',country=>{
  const id=country==='rw'?'rw_shelter_view':'ru_shelter_view';
  const state=advanceTo(country,id),step=currentStep(state),position=[step.at[0],0,step.at[1]];
  const event=country==='rw'?state.rw.rwanda!.rain:state.ru.russia!.drift;
  event.elapsedActiveSeconds=0;event.completed=false;event.seenPeak=false;
  const legacy=structuredClone(state);delete legacy[country].questRevision;
  const tick=(s:TravelState)=>reduceTravel(s,{type:'tick',seconds:.25,position});
  const elapsed=(s:TravelState)=>country==='rw'?s.rw.rwanda!.rain.elapsedActiveSeconds:s.ru.russia!.drift.elapsedActiveSeconds;
  const next=tick(state);expect(elapsed(next)).toBe(.5);expect(elapsed(tick(legacy))).toBe(.25);expect(validTravel(next)).toBe(true);
  event.elapsedActiveSeconds=country==='rw'?16:14;
  expect(elapsed(tick(state))-elapsed(state)).toBe(.25);
  const outside=reduceTravel({...state,[country]:{...state[country],[country==='rw'?'rwanda':'russia']:{...(country==='rw'?state.rw.rwanda:state.ru.russia),[country==='rw'?'rain':'drift']:{...event,elapsedActiveSeconds:0}}}},{type:'tick',seconds:.25,position:[0,0,120]});
  expect(elapsed(outside)).toBe(.25);
 });
 it.each(['complete','skipped'] as const)('records the volcano and tundra when the scenic view is %s',result=>{
  for(const [country,id,observation] of [['rw','rw_volcano_view','rw_volcanoes'],['ru','ru_tundra_view','ru_summer_tundra']] as const){
   let state=advanceTo(country,id),step=currentStep(state),position=[step.at[0],0,step.at[1]];
   const event={countryId:country,runId:state[country].runId,id,place:step.place,position,nonce:999};
   state=reduceTravel(state,{type:'newMapActionStarted',...event});
   state=reduceTravel(state,{type:'scenePresented',...event,result});
   expect(state[country].fieldObservations?.filter(value=>value===observation)).toHaveLength(1);
   expect(reduceTravel(state,{type:'scenePresented',...event,result})).toBe(state);
   expect(validTravel(state)).toBe(true);
  }
 });
 it('records Seoul’s autumn view on completion and preserves manual observation for older field saves',()=>{
  let state=advanceTo('kr','dusk'),step=currentStep(state);
  state=reduceTravel(state,{type:'completed',id:step.id,place:step.place,position:[step.at[0],0,step.at[1]],runId:state.kr.runId,viewMinute:1140});
  expect(state.kr.fieldObservations).toContain('autumn_seoul');expect(validTravel(state)).toBe(true);
  const old=structuredClone(state);old.kr.fieldObservations=[];
  const at=photoSubjects.autumn_seoul.at;
  const observed=reduceTravel(old,{type:'observe',id:'autumn_seoul',position:[at[0],0,at[1]]});
  expect(observed.kr.fieldObservations).toEqual(['autumn_seoul']);
  expect(reduceTravel(observed,{type:'observe',id:'autumn_seoul',position:[at[0],0,at[1]]})).toBe(observed);
 });
 it('acknowledges warm-water-only rest without a fish-soup line',()=>{
  const state=advanceTo('ru','ru_meal_eat'),step=currentStep(state);
  const water=reduceTravel(state,{type:'fieldContinue',runId:state.ru.runId,stepId:step.id,position:[step.at[0],0,step.at[1]]});
  const conversation=guideConversation('ru_meal',guideKey('ru_meal'),water);
  expect(conversation).toEqual({intro:['travel.fieldGuide.ruWaterRest']});
  for(const locale of locales)expect(translate(locale,conversation.intro[0])).not.toMatch(/생선|수프|fish|soup|pescado|sopa/i);
  const legacy=structuredClone(water);delete legacy.ru.questRevision;
  expect(guideConversation('ru_meal',guideKey('ru_meal'),legacy)).toEqual(guideConversations.ru_meal);
 });
 it('captures all 15 discoveries in country and free modes without changing quest progress',()=>{
  expect(fieldDiscoveries).toHaveLength(15);
  for(const country of countryOrder)expect(countryDiscoveries(country)).toHaveLength(3);
  for(const clue of fieldDiscoveries)for(const field of [false,true])for(const mode of ['country','free'] as const){
   let state=newTravel();state.activeCountry=clue.country;state.mode=mode;state.freePlace=clue.place;
   state[clue.country].index=countryDefinitions[clue.country].steps.findIndex(step=>step.place===clue.place);
   state[clue.country].completed=countryDefinitions[clue.country].steps.slice(0,state[clue.country].index).map(step=>step.id);
   if(field)state[clue.country].questRevision=2;
   // A free visit needs no synthetic quest progress; start from the valid fresh save.
   if(mode==='free'){state[clue.country].index=0;state[clue.country].completed=[];}
   const position=[clue.at[0]+clue.radius,1.45,clue.at[1]],action={type:'discover' as const,id:clue.id,position};
   expect(nearbyFieldDiscovery(clue.country,clue.place,position,[])?.id).toBe(clue.id);
   expect(validFieldDiscoveryId(clue.country,clue.id)).toBe(true);
   const next=reduceTravel(state,action);
   expect(next[clue.country].fieldDiscoveries).toEqual([clue.id]);
   expect(next[clue.country].completed).toEqual(state[clue.country].completed);
   expect(reduceTravel(next,action)).toBe(next);
   expect(nearbyFieldDiscovery(clue.country,clue.place,position,[clue.id])).toBeUndefined();
   if(mode==='free'){expect(validTravel(next)).toBe(true);expect(migrateTravel(JSON.parse(JSON.stringify(next)))).toEqual(next);}
   expect(reduceTravel(state,{...action,position:[position[0]+.01,0,position[2]]})).toBe(state);
   expect(reduceTravel(state,{...action,position:[NaN,0,0]})).toBe(state);
   expect(reduceTravel(state,{...action,position:[0,0]})).toBe(state);
   expect(reduceTravel({...state,mode:'hub'},action).mode).toBe('hub');
   const wrongPlace={...state,mode:'free' as const,freePlace:'library' as const};
   expect(reduceTravel(wrongPlace,action)).toBe(wrongPlace);
   const wrongCountry={...state,activeCountry:clue.country==='kr'?'sg' as const:'kr' as const};
   expect(reduceTravel(wrongCountry,action)).toBe(wrongCountry);
  }
 });
 it('keeps a journey with only a discovery available to resume',()=>{
  const state=newTravel();state.kr.fieldDiscoveries=['kr_cityhall_contrast'];
  expect(hasResumableTravel(state)).toBe(true);expect(migrateTravel(state)?.kr.fieldDiscoveries).toEqual(state.kr.fieldDiscoveries);
 });
 it('rejects malformed, duplicate and foreign-country saved discovery IDs',()=>{
  for(const value of [['unknown'],['sg_merlion_waterfront'],['kr_cityhall_contrast','kr_cityhall_contrast'],'kr_cityhall_contrast',[null]]){
   const state=newTravel();state.kr.fieldDiscoveries=value as string[];
   expect(validTravel(state)).toBe(false);expect(migrateTravel(state)).toBeUndefined();
  }
 });
 it('provides all discovery titles, notes and labels in ko/en/es with matching parameters',()=>{
  const keys=[...fieldDiscoveries.flatMap(clue=>[clue.title,clue.note]),'travel.discovery.inspect','travel.discovery.found','travel.discovery.heading','travel.discovery.count','travel.quiz.completedBadge'] as const;
  for(const key of keys){
   const row=messages[key];expect(row,key).toHaveLength(3);
   for(const locale of locales){const text=translate(locale,key);expect(text.trim().length).toBeGreaterThan(0);expect(text).not.toContain('travel.');expect([...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort()).toEqual([...row[0].matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort());}
  }
 });
 it.each(locales)('renders quick choices visibly beside the primary action in %s without opening other actions',locale=>{
  const primary:HudAction={id:'quest',label:'travel.acting',enabled:true};
  const discover:HudAction={id:'discover',label:'travel.discovery.inspect',enabled:true};
  const choice:HudAction={id:'fieldContinue',label:'travel.fieldJourney.waterOnly',enabled:true};
  const interactions=resolveInteractions({quest:primary,quickChoices:[primary,discover,discover,choice],secondary:[discover,choice,{id:'water',label:'travel.water.pick',enabled:true}]});
  expect(interactions.quickChoices.map(action=>action.id)).toEqual(['discover','fieldContinue']);expect(interactions.secondary.map(action=>action.id)).toEqual(['water']);
  for(const secondary of [interactions.secondary,[]]){
   const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},createElement(TravelInteractionHud,{...interactions,secondary,keyboard:false,onAction:()=>{},progress:0,onCancel:()=>{}})));
   expect(html).toContain('data-hud-action="discover"');expect(html).toContain(translate(locale,discover.label));expect(html).toContain(translate(locale,choice.label));
   expect(html).not.toContain('travel-secondary-actions');expect(html).not.toContain(translate(locale,'travel.water.pick'));
  }
 });
 it.each(locales)('assigns desktop shortcuts in visible, deduplicated quick-choice order in %s',locale=>{
  const primary:HudAction={id:'quest',label:'travel.acting',enabled:true};
  const discover:HudAction={id:'discover',label:'travel.discovery.inspect',enabled:true};
  const water:HudAction={id:'egyptWater',label:'travel.eg.action.drinkWater',enabled:true};
  const choice:HudAction={id:'fieldContinue',label:'travel.fieldJourney.waterOnly',enabled:true};
  const quickChoices=[primary,{id:'umbrella',label:'travel.acting',enabled:false} as HudAction,discover,discover,water,choice];
  for(const keyboard of [true,false]){
   const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},createElement(TravelInteractionHud,{primary,quickChoices,secondary:[],keyboard,onAction:()=>{},progress:0,onCancel:()=>{}})));
   const buttons=html.match(/<button\b[^>]*\bclass="travel-quick-choice"[^>]*>.*?<\/button>/g)??[];
   expect(buttons).toHaveLength(3);
   for(const [index,id] of ['discover','egyptWater','fieldContinue'].entries()){
    expect(buttons[index]).toContain(`data-hud-action="${id}"`);
    if(keyboard){
     expect(buttons[index]).toContain(`data-shortcut="${['f','g','h'][index]}"`);
     expect(buttons[index]).toContain(`<kbd aria-hidden="true">${['F','G','H'][index]}</kbd>`);
    }else{
     expect(buttons[index]).not.toContain('data-shortcut');
     expect(buttons[index]).not.toContain('<kbd');
    }
   }
  }
 });
 it.each(locales)('shows discovered notes and completed quizzes with counts in records in %s',locale=>{
  const state=advanceTo('kr','cafe_door');
  state.kr.fieldDiscoveries=['kr_cityhall_contrast'];state.kr.activities.humidity={status:'complete',answer:quizDefinitions.humidity.correct,outcome:'correct'};
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},createElement(FieldJourneyRecords,{state,onAnswer:()=>{}})));
  expect(html).toContain(translate(locale,'travel.discovery.heading',{count:'1'}));expect(html).toContain(translate(locale,'travel.discovery.kr_cityhall_contrast.note'));
  expect(html).toContain('1/5');expect(html).toContain(translate(locale,'travel.quiz.completedBadge'));
 });
});

// WP-4 is derived from existing records; none of these helpers writes save state.
describe('WP-4 world memories, comparison and passport collection',()=>{
 const locales=['ko','en','es'] as const;
 const quizIds=(country:CountryId)=>countryDefinitions[country].activityIds.filter(isQuiz);
 function completeCountry(state:TravelState,country:CountryId,master=false){
  const progress=state[country];
  progress.complete=true;
  progress.index=countryDefinitions[country].steps.length-1;
  progress.completed=countryDefinitions[country].steps.map(step=>step.id);
  if(master){
   progress.fieldDiscoveries=countryDiscoveries(country).map(clue=>clue.id);
   for(const id of quizIds(country))progress.activities[id]={status:'complete',answer:quizDefinitions[id].correct,outcome:'correct'};
  }
 }
 const render=(locale:Locale,child:ReactElement)=>renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},child));
 // Decode only React's HTML escaping when comparing visible translated sentences.
 const visible=(html:string)=>html.replaceAll('&#x27;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>');

 it('registers every memory, comparison and passport string in all three locales',()=>{
  const newMemories=countryOrder.filter(country=>country!=='kr').flatMap(country=>countryMilestones[country].map(id=>`travel.memory.${id}`));
  expect(newMemories).toHaveLength(16);
  const keys=[...newMemories,...Object.keys(worldComparisonMessages).filter(key=>key.startsWith('travel.compare.')||key.startsWith('travel.passport.'))] as MessageKey[];
  expect(keys.filter(key=>key.startsWith('travel.compare.')).length).toBeGreaterThanOrEqual(23);
  expect(keys.filter(key=>key.startsWith('travel.passport.')).length).toBeGreaterThanOrEqual(6);
  for(const country of countryOrder){
   for(const step of countryMilestones[country])expect(countryDefinitions[country].steps.some(value=>value.id===step),step).toBe(true);
   for(const key of Object.values(countryComparisonProfiles[country]))expect(keys).toContain(key);
  }
  for(const key of keys){
   expect(messages[key],key).toEqual(worldComparisonMessages[key as keyof typeof worldComparisonMessages]);
   expect(messages[key],key).toHaveLength(3);
   const parameters=(text:string)=>[...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
   for(const locale of locales){
    const text=translate(locale,key);
    expect(text.trim().length,`${locale} ${key}`).toBeGreaterThan(0);
    expect(text).not.toContain('travel.');
    expect(parameters(text),`${locale} ${key}`).toEqual(parameters(messages[key][0]));
   }
  }
 });
 it.each(countryOrder)('distinguishes all four stamp statuses in %s with unique valid clues and completed quizzes',country=>{
  const state=newTravel(),progress=state[country],clues=countryDiscoveries(country),quizzes=quizIds(country);
  expect(quizzes).toHaveLength(5);
  expect(countryProgressSummary(state,country)).toEqual({visited:false,complete:false,discoveries:0,discoveryTotal:3,quizzes:0,quizTotal:5,photos:0,stamp:'unvisited'});
  progress.index=1;expect(countryProgressSummary(state,country).stamp).toBe('in_progress');progress.index=0;
  progress.fieldDiscoveries=[clues[0].id];expect(countryProgressSummary(state,country).visited).toBe(true);
  delete progress.fieldDiscoveries;
  progress.photos=[{id:'saved-photo',place:countryDefinitions[country].initialPlace,minute:600}];
  expect(countryProgressSummary(state,country)).toMatchObject({visited:true,photos:1,stamp:'in_progress'});
  // Completed steps alone are not an extra visit or quiz signal.
  progress.photos=[];progress.completed=[countryMilestones[country][0]];
  expect(countryProgressSummary(state,country).stamp).toBe('unvisited');
  completeCountry(state,country);
  expect(countryProgressSummary(state,country)).toMatchObject({visited:true,complete:true,stamp:'complete'});
  progress.fieldDiscoveries=[clues[0].id,clues[0].id,'unknown',...countryDiscoveries(country==='kr'?'sg':'kr').map(clue=>clue.id)];
  for(const id of quizzes)progress.activities[id]={status:'observed'};
  progress.activities.sg_humidity={status:'complete'};
  expect(countryProgressSummary(state,country)).toMatchObject({discoveries:1,quizzes:0,stamp:'complete'});
  completeCountry(state,country,true);
  progress.activities[quizzes[4]]={status:'legacy'};
  expect(countryProgressSummary(state,country)).toMatchObject({discoveries:3,quizzes:4,stamp:'complete'});
  progress.activities[quizzes[4]]={status:'complete',outcome:'explained'};
  expect(countryProgressSummary(state,country)).toMatchObject({discoveries:3,quizzes:5,stamp:'master'});
  progress.fieldDiscoveries=clues.slice(0,2).map(clue=>clue.id);
  expect(countryProgressSummary(state,country).stamp).toBe('complete');
  completeCountry(state,country,true);progress.complete=false;
  expect(countryProgressSummary(state,country).stamp).toBe('in_progress');
 });
 it('aggregates empty, mixed and full worlds without modifying the save',()=>{
  const state=newTravel();
  expect(worldSummary(state)).toEqual({completedCountries:0,masterCountries:0,totalDiscoveries:0,discoveryTotal:15,totalQuizzes:0,quizTotal:25});
  completeCountry(state,'kr',true);completeCountry(state,'sg');
  state.eg.fieldDiscoveries=countryDiscoveries('eg').slice(0,2).map(clue=>clue.id);
  state.eg.activities.eg_daily_food={status:'complete'};
  const before=structuredClone(state);
  expect(worldSummary(state)).toEqual({completedCountries:2,masterCountries:1,totalDiscoveries:5,discoveryTotal:15,totalQuizzes:6,quizTotal:25});
  expect(state).toEqual(before);
  for(const country of countryOrder)completeCountry(state,country,true);
  expect(worldSummary(state)).toEqual({completedCountries:5,masterCountries:5,totalDiscoveries:15,discoveryTotal:15,totalQuizzes:25,quizTotal:25});
 });
 it.each(locales)('renders earned memories and country completion summaries in %s',locale=>{
  for(const country of countryOrder){
   const state=newTravel();state.activeCountry=country;completeCountry(state,country);
   const html=visible(render(locale,createElement(CountryRecords,{state})));
   for(const milestone of countryMilestones[country])expect(html).toContain(translate(locale,`travel.memory.${milestone}` as MessageKey));
   if(country==='rw'||country==='ru')expect(html).toContain(translate(locale,`travel.${country}.record.summary`));
   state[country].completed=[];state[country].complete=false;
   const empty=visible(render(locale,createElement(CountryRecords,{state})));
   for(const milestone of countryMilestones[country])expect(empty).not.toContain(translate(locale,`travel.memory.${milestone}` as MessageKey));
   if(country==='rw'||country==='ru')expect(empty).not.toContain(translate(locale,`travel.${country}.record.summary`));
   expect(html).not.toMatch(/travel\.|\{\w+\}/);
  }
 });
 it.each(locales)('renders all six tabs, totals, comparison facts and unvisited teasers in %s',locale=>{
  const state=newTravel();completeCountry(state,'kr',true);completeCountry(state,'sg');state.eg.index=1;
  const snapshot=structuredClone(state);
  const html=visible(render(locale,createElement(CountryRecords,{state,initialTab:'compare'})));
  expect(html.match(/role="tab"/g)).toHaveLength(6);
  expect(html).toContain('id="travel-record-tab-compare" role="tab" aria-selected="true"');
  expect(html).toContain('aria-labelledby="travel-record-tab-compare"');
  expect(html).toContain(translate(locale,'travel.compare.tab'));
  expect(html).toContain(translate(locale,'travel.compare.worldSummary',{done:'2',clues:'3',quizzes:'5'}));
  for(const country of ['kr','sg','eg'] as const)for(const key of Object.values(countryComparisonProfiles[country]))expect(html).toContain(translate(locale,key));
  for(const country of ['rw','ru'] as const){
   for(const key of Object.values(countryComparisonProfiles[country]))expect(html).not.toContain(translate(locale,key));
   expect(html).toContain(translate(locale,destinationCards.find(card=>card.id===country)!.summary));
  }
  expect(html.split(translate(locale,'travel.compare.locked')).length-1).toBe(2);
  expect(html).toContain(translate(locale,'travel.compare.bookHint'));
  expect(html).toContain(translate(locale,'travel.passport.progress',{clues:'3',clueTotal:'3',quizzes:'5',quizTotal:'5'}));
  expect(html).toContain(translate(locale,'travel.compare.photos',{count:'0'}));
  for(const status of ['master','complete','in_progress'] as const)expect(html).toContain(translate(locale,passportStampKeys[status]));
  expect(html).not.toMatch(/travel\.|\{\w+\}/);
  expect(state).toEqual(snapshot);
 });
 it.each(locales)('renders completion and mastery stamps with collection and progress counts in destinations in %s',locale=>{
  const state=newTravel();
  completeCountry(state,'kr');completeCountry(state,'sg',true);
  state.kr.fieldDiscoveries=countryDiscoveries('kr').slice(0,2).map(clue=>clue.id);
  for(const id of quizIds('kr').slice(0,3))state.kr.activities[id]={status:'complete'};
  state.eg.index=1;
  const html=visible(render(locale,createElement(TravelDestinations,{state,onSelect:()=>{},onBack:()=>{}})));
  for(const status of ['complete','master'] as const){
   expect(html).toContain(`data-stamp="${status}"`);
   expect(html).toContain(translate(locale,passportStampKeys[status]));
  }
  // Availability is not a badge; only earned stamps and maintenance appear on cards.
  for(const status of ['in_progress','unvisited'] as const)expect(html).not.toContain(`data-stamp="${status}"`);
  expect(html).not.toContain(translate(locale,'travel.destination.maintenance'));
  expect(html).toContain(translate(locale,'travel.passport.progress',{clues:'2',clueTotal:'3',quizzes:'3',quizTotal:'5'}));
  expect(html).toContain(translate(locale,'travel.passport.progress',{clues:'3',clueTotal:'3',quizzes:'5',quizTotal:'5'}));
  expect(html).toContain(translate(locale,'travel.passport.collection',{complete:'2',master:'1'}));
  expect(html.match(/class="travel-destination-progress"/g)).toHaveLength(3);
  expect(html).not.toMatch(/travel\.|\{\w+\}/);
 });
 it('uses no CSS gradient functions in either travel stylesheet',()=>{
  for(const file of ['travel.css','destinations.css'])expect(readFileSync(new URL(`../src/travel/${file}`,import.meta.url),'utf8')).not.toMatch(/(?:[\w-]*gradient)\s*\(/i);
 });
});

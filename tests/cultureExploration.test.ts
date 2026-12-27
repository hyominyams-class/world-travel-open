import {albumWeather} from '../src/travel/albumWeather';
import {countryProgressSummary} from '../src/travel/worldComparison';
import {it,expect} from 'vitest';
import {advanceTo} from './advanceTravel';
import {loadTravel,saveTravel,TRAVEL_SAVE_KEY,activeProgress,currentPlace,handItem,lifeAdapter,migrateTravel,newTravel,reduceTravel,validTravel,type TravelState} from '../src/travel/state';
import {travelWeather} from '../src/travel/weather';
import {explorationScene,nextFieldStop,visitOptions} from '../src/travel/culture/explore';
import {nearestStop,stops,stopIds,type StopId} from '../src/travel/culture/stops';
import {countryOrder,countryDefinitions} from '../src/travel/countries';
import {fieldPairs,pairComplete,earnedStamp,evidence} from '../src/travel/culture/routes';
const hub=():TravelState=>({...newTravel(),mode:'hub',hubIndex:3});
const go=(s:TravelState,id:StopId)=>reduceTravel(s,{type:'explore',id});
const note=(s:TravelState,id:StopId)=>{
 const [x,z]=stops[id].at;
 return reduceTravel(s,{type:'fieldNote',id,position:[x,1,z],runId:activeProgress(s).runId});
};
it.each(stopIds)('independent visit, save and return for %s',id=>{
 const s=hub(),target=stops[id],free=go(s,id),view=explorationScene(free);
 expect(currentPlace(view)).toBe(target.place);
 expect(view.mode).toBe('free');
 expect(validTravel(free)).toBe(true);
 expect(travelWeather(view).temperatureC).toBeTypeOf('number');
 expect(lifeAdapter(view).stage).toBeTruthy();
 expect(visitOptions(target.country)).toContain(target.place);
 const [x,z]=target.at;
 const event={type:'fieldNote' as const,id,position:[x,1,z],runId:activeProgress(free).runId};
 expect(reduceTravel(free,{...event,position:[NaN,1,z]})).toBe(free);
 expect(reduceTravel(free,{...event,runId:'expired'})).toBe(free);
 expect(reduceTravel(free,{...event,position:[x+target.radius+1,1,z]})).toBe(free);
 const pose={position:event.position,target:[x,1,z-1]};
 const at=reduceTravel(free,{type:'pose',place:target.place,pose});
 const visited=note(at,id);
 expect(note(visited,id)).toBe(visited);
 expect(visited.notes?.visited).toEqual([id]);
 // The record finishes the visit: directions end, the visitor stays where they stand.
 expect(visited.exploration).toEqual({pose});
 const restored=migrateTravel(JSON.parse(JSON.stringify(visited)))!;
 expect(restored.exploration).toEqual({pose});
 expect(restoreView(restored)).toEqual(pose);
 const back=reduceTravel(restored,{type:'hub'});
 expect(back.exploration).toBeUndefined();
 expect(back[target.country]).toEqual(s[target.country]);
 expect(validTravel(back)).toBe(true);
});
function restoreView(s:TravelState){return lifeAdapter(explorationScene(s)).poses[s.freePlace];}
it.each(countryOrder)('supports either route order without marking the %s guided trip complete',country=>{
 for(const pair of [fieldPairs[country],[...fieldPairs[country]].reverse()]){
  let s=hub();
  for(const id of pair){
   s=note(go(s,id),id);
   expect(s[country].complete).toBe(false);
   expect(s[country].index).toBe(0);
  }
  expect(pairComplete(country,s.notes!.visited)).toBe(true);
  expect(validTravel(s)).toBe(true);
 }
});
it('does not transport a seated diner or a carried umbrella into the independent trip',()=>{
 for(const [country,step,dest] of [['rw','rw_meal_eat','rw_wild'],['ru','ru_meal_eat','ru_sun'],['kr','umbrella_counter','kr_home']] as const){
  const s=advanceTo(country,step),before=structuredClone(s[country]);
  const trip=go({...s,mode:'hub',hubIndex:3},dest);
  const view=explorationScene(trip);
  expect(handItem(view)).toBe('none');expect(activeProgress(view).seated).toBe(false);
  const saved=reduceTravel(note(trip,dest),{type:'hub'});
  const resumed=reduceTravel(saved,{type:'selectDestination',countryId:country});
  expect(resumed[country]).toEqual(before);
 }
});
it('refuses an out-of-country target or a forged record and preserves older saves',()=>{
 const s=go(hub(),'kr_home');
 expect(validTravel({...s,notes:{visited:['rw_memory']}})).toBe(false);
 expect(validTravel({...s,notes:{visited:['kr_home','kr_home']}})).toBe(false);
 expect(validTravel({...s,exploration:{target:'eg_gate'}})).toBe(false);
 expect(go(s,'rw_drinks')).toBe(s);
 expect(validTravel(newTravel())).toBe(true);
});

it('can revisit a photo from a guided record without keeping a stale destination',()=>{
 const trip=go(hub(),'kr_home');
 trip.sg.complete=true;trip.sg.questRevision=2;
 const revisit=reduceTravel(trip,{type:'fieldRevisit',countryId:'sg',mission:'sg_bay'});
 expect(revisit.freePlace).toBe('sg_marina');
 expect(revisit.exploration).toBeUndefined();
});
it('uses the independent weather and keeps the original weather and crossing unchanged',()=>{
 const s=hub();s.kr.rainStarted=true;s.kr.rainSeconds=65;
 const trip=go(s,'kr_street'),view=explorationScene(trip);
 expect(travelWeather(view).rainIntensity).toBe(0);
 expect(trip.kr.rainSeconds).toBe(65);
 expect(restoreView(go(trip,'kr_truck'))?.position[0]).toBe(-44);
 expect(trip.kr.completed).toEqual([]);
});

it('restores mobility for exploration without granting stamina in the guided trip',()=>{
 const s=hub();s.kr.vitals.stamina=0;s.kr.vitals.runLocked=true;
 const trip=go(s,'kr_fort');
 expect(explorationScene(trip).kr.vitals.stamina).toBe(100);
 expect(explorationScene(trip).kr.vitals.runLocked).toBe(false);
 expect(reduceTravel(trip,{type:'hub'}).kr.vitals.stamina).toBe(0);
});

it.each(countryOrder)('gates the %s stamp on both observations, allows retries and keeps the first response',country=>{
 const [a,b]=fieldPairs[country],right={type:'evidence' as const,country,answer:evidence[country].correct};
 const wrong=evidence[country].choices.find(k=>k!==right.answer)!;
 let state=go(hub(),a);
 expect(reduceTravel(state,right)).toBe(state);
 state=note(state,a);
 expect(reduceTravel(state,right)).toBe(state);
 state=note(go(state,b),b);
 expect(reduceTravel(state,{...right,answer:'invalid' as never})).toBe(state);
 state=reduceTravel(state,{...right,answer:wrong});
 expect(earnedStamp(country,state.notes?.answers)).toBe(false);
 state=reduceTravel(migrateTravel(JSON.parse(JSON.stringify(state)))!,right);
 expect(earnedStamp(country,state.notes?.answers)).toBe(true);
 expect(state.notes?.answers?.[country]?.first).toBe(wrong);
 expect(reduceTravel(state,{...right,answer:wrong})).toBe(state);
 expect(state[country].complete).toBe(false);
 expect(state[country].index).toBe(0);
 expect(countryProgressSummary(state,country).visited).toBe(true);
 expect(countryProgressSummary(state,country).stamp).toBe('in_progress');
 const other=stopIds.find(id=>stops[id].country===country&&id!==a&&id!==b)!;
 const more=note(go(state,other),other);
 expect(more.notes?.answers).toEqual(state.notes?.answers);
 const back=reduceTravel(more,{type:'hub'});
 const restart=reduceTravel(back,{type:'selectDestination',countryId:country,newJourney:true});
 expect(restart.notes).toEqual(more.notes);
 expect(validTravel(restart)).toBe(true);
});
it('does not award or import forged field evidence',()=>{
 const s=hub();
 for(const answers of [{kr:{first:'ridge',last:'ridge'}},{fake:{first:'bad',last:'fake'}},{kr:{first:'land',last:'ridge'}},[]]){
  expect(validTravel({...s,notes:{visited:[],answers}})).toBe(false);
 }
});

it.each(['{broken',JSON.stringify({...newTravel(),version:99})])('protects unreadable saves until a deliberate trip, then resumes the visit (%#)',raw=>{
 const data=new Map([[TRAVEL_SAVE_KEY,raw]]);
 const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,v:string)=>void data.set(key,v)};
 const s=loadTravel(storage);s.hubIndex=3;
 expect(saveTravel(s,storage)).toBe(false);
 expect(data.get(TRAVEL_SAVE_KEY)).toBe(raw);
 const chosen=note(go(s,'kr_home'),'kr_home');
 expect(saveTravel(chosen,storage)).toBe(true);
 expect([...data].find(([key])=>key.startsWith(TRAVEL_SAVE_KEY+'.recovery.'))?.[1]).toBe(raw);
 const resumed=loadTravel({getItem:storage.getItem});
 expect(resumed.notes?.visited).toEqual(['kr_home']);
 expect([resumed.mode,resumed.freePlace]).toEqual(['free','apartment']);
 // The recorded site is finished, so the resumed visit has no destination left.
 expect(resumed.exploration?.target).toBeUndefined();
});

it.each(countryOrder)('retains weather data on a general photo in %s',country=>{
 const s=go(hub(),fieldPairs[country][0]);
 const frame=travelWeather(explorationScene(s));
 const weatherSnapshot={countryId:country,timezone:frame.timezone??countryDefinitions[country].timezone,temperatureC:frame.temperatureC,humidityPct:frame.humidityPct,sourceKind:frame.sourceKind,sourceId:frame.sourceId,dateTime:frame.dateTime};
 const photo={type:'photo' as const,id:'camera',place:currentPlace(s),minute:frame.minute,season:frame.season,weather:frame.phase,weatherSnapshot};
 const after=reduceTravel(s,photo);
 const loaded=migrateTravel(JSON.parse(JSON.stringify(after)))!;
 expect(loaded[country].photos[0]).toMatchObject({countryId:country,weatherSnapshot:JSON.parse(JSON.stringify(weatherSnapshot)),season:frame.season,weather:frame.phase});
 const label=albumWeather(weatherSnapshot,'es')!;
 expect(label.source).toBe(frame.sourceKind==='reanalysis'?'travel.eg.source.reanalysis':'travel.weather.authored');
 expect(albumWeather({...weatherSnapshot,dateTime:'not a date'},'ko')!.text).not.toContain('NaN');
 expect(albumWeather({...weatherSnapshot,dateTime:'2025-01-01T12:00:00Z',timezone:'invalid/zone'},'en')!.text).toContain('°C');
 expect(albumWeather({...weatherSnapshot,humidityPct:NaN},'en')).toBeUndefined();
});

it('ends directions at the planned site only and moves the goal to the other half of the pair',()=>{
 const [first,second]=fieldPairs.kr;
 const trip=go(hub(),first);
 // Another site on the way is recorded without dropping the planned destination.
 const passing=note(trip,'kr_pines');
 expect(passing.notes?.visited).toEqual(['kr_pines']);
 expect(passing.exploration?.target).toBe(first);
 expect(nextFieldStop(passing)).toBeUndefined();
 const done=note(passing,first);
 expect(done.exploration?.target).toBeUndefined();
 expect(nextFieldStop(done)).toBe(second);
 expect(validTravel(done)).toBe(true);
 const both=note(go(done,second),second);
 expect(both.exploration?.target).toBeUndefined();
 expect(nextFieldStop(both)).toBeUndefined();
 expect(pairComplete('kr',both.notes!.visited)).toBe(true);
 expect(nextFieldStop(reduceTravel(both,{type:'hub'}))).toBeUndefined();
});
it('does not offer a recorded site again, even where two sites overlap',()=>{
 const at=[-17.24,0,-10];
 expect(nearestStop('ru_tiksi_town',at)?.id).toBe('ru_shelter');
 expect(nearestStop('ru_tiksi_town',at,['ru_shelter'])?.id).toBe('ru_kitchen');
 for(const id of stopIds){
  const [x,z]=stops[id].at;
  expect(nearestStop(stops[id].place,[x,0,z],[id])?.id,id).not.toBe(id);
 }
});
it('clears a destination that an older save kept after its record',()=>{
 const trip=go(hub(),'kr_fort'),pose={position:[stops.kr_fort.at[0],1,stops.kr_fort.at[1]],target:[0,1,0]};
 const stale:TravelState={...trip,exploration:{target:'kr_fort',pose},notes:{visited:['kr_fort']}};
 expect(validTravel(stale)).toBe(true);
 const restored=migrateTravel(JSON.parse(JSON.stringify(stale)))!;
 expect(restored.exploration).toEqual({pose});
 expect(nextFieldStop(restored)).toBe('kr_south');
 // An unrecorded destination survives the reload.
 expect(migrateTravel(JSON.parse(JSON.stringify(trip)))!.exploration?.target).toBe('kr_fort');
});

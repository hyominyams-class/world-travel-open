import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {airAssets,airCues,airLevels} from '../src/life/fieldAir';
import {HighlandEffort} from '../src/travel/highlandEffort';
import {newTravel,reduceTravel,validTravel,lifeAdapter,migrateTravel} from '../src/travel/state';
import {travelWeather} from '../src/travel/weather';
import {singaporeSteps} from '../src/travel/singapore/story';
import {clinicMessages} from '../src/travel/clinicMessages';
import {weatherFilmFixture} from '../tools/qa/weather_film_fixture';

describe('Singapore squalls',()=>{
 for(const place of ['sg_marina','sg_rainforest'] as const){
  it(place+' builds dry gusts, rain and drainage without advancing the street event',()=>{
    let s=newTravel();s.mode='country';s.activeCountry='sg';
    const r=s.sg;
    r.index=singaporeSteps.findIndex(step=>step.place===place);
    r.completed=singaporeSteps.slice(0,r.index).map(step=>step.id);
    const advance=(n:number)=>{for(let i=0;i<n;i++)s=reduceTravel(s,{type:'tick',seconds:1});return travelWeather(s);};
    expect(advance(7).rainIntensity).toBe(0);
    const gust=advance(10);
    expect(gust.gustStrength).toBe(1);
    expect(gust.rainIntensity).toBe(0);
    const peak=advance(11);
    expect(peak.rainIntensity).toBe(1);
    expect(peak.temperatureC).toBeLessThan(gust.temperatureC);
    expect(peak.humidityPct).toBeGreaterThan(gust.humidityPct);
    expect(lifeAdapter(s).minute).toBe(peak.minute);
    expect(validTravel(s)).toBe(true);
    expect(travelWeather(migrateTravel(JSON.parse(JSON.stringify(s)))!)).toEqual(peak);
    expect(advance(40)).toMatchObject({phase:'after_shower',rainIntensity:0,gustStrength:0,wetness:1});
    expect(s.sg.rainStarted).toBe(false);
    expect(s.sg.rainSeconds).toBe(0);
    expect(validTravel({...s,sg:{...s.sg,localSqualls:{[place]:Infinity}}})).toBe(false);
  });
 }
 it('keeps the journey sheltered-street trigger and pauses the saved visit while free roaming',()=>{
   const s=weatherFilmFixture('sg_kampong',9);
   expect(travelWeather(s)).toMatchObject({phase:'clouding',gustStrength:1,rainIntensity:0});
   for(const freePlace of ['sg_marina','sg_kampong','sg_rainforest'] as const){
     const free={...s,mode:'free' as const,freePlace};
     expect(travelWeather(free,0).rainIntensity).toBe(0);
     expect(travelWeather(free,30).rainIntensity).toBe(1);
     expect(lifeAdapter(free,30).minute).toBe(travelWeather(free,30).minute);
     expect(travelWeather(free,68).rainIntensity).toBe(0);
     expect(free.sg.rainSeconds).toBe(9);
   }
 });
});
describe('highland exertion',()=>{
 const move=(h:HighlandEffort,n:number,run:boolean,walk=true,roof=false)=>{
   for(let i=0;i<4*n;i++)h.advance(.25,walk,run,roof);
   return h.stage;
 };
 it('walking alone cannot cause a faint; resting and shelter allow recovery',()=>{
   const h=new HighlandEffort();
   expect(move(h,60,false)).toBe('breathing');
   expect(move(h,2,false,false)).toBe('rested');
   expect(move(h,6,true)).toBe('slow');
   expect(move(h,4,true,true,true)).toBe('rested');
 });
 it('warns first, triggers at most once and ignores stalled updates',()=>{
   const h=new HighlandEffort();
   h.advance(Infinity,true,true,false);h.advance(30,true,true,false);
   expect(h.stage).toBe('rested');
   expect(move(h,3,true)).toBe('breathing');
   expect(move(h,3,true)).toBe('slow');
   expect(move(h,4,true)).toBe('faint');
   h.recovered();expect(move(h,60,true)).toBe('rested');
 });
 it('uses the same elevation parameter in all guide translations',()=>{
  for(const text of clinicMessages['travel.hill.air'])expect(text).toContain('{height}');
 });
});
describe('field air recordings',()=>{
 const base={muted:false,outdoors:true,raining:false,umbrella:false,gustStrength:1,altitudeEffort:1};
 it('routes cloth only near flags and scales down or suppresses cues',()=>{
  expect(airCues('sg_rainforest')).toEqual(['squallWind']);
  expect(airLevels('sg_kampong',base).awning).toBeGreaterThan(0);
  expect(airLevels('sg_kampong',{...base,sheltered:true}).clothSnap).toBeLessThan(airLevels('sg_kampong',base).clothSnap);
  expect(airLevels('rw_kinigi',{...base,bodyCause:'cold'}).hillBreath).toBe(0);
  expect(airLevels('rw_kinigi',{...base,sensory:'reduced'}).hillBreath).toBeLessThan(airLevels('rw_kinigi',base).hillBreath);
  for(const p of ['sg_marina','sg_kampong','sg_rainforest','rw_kinigi'])for(const v of [{...base,muted:true},{...base,sensory:'off' as const}]){
   expect(Object.values(airLevels(p,v)).every(n=>n===0)).toBe(true);
  }
 });
 it('matches the shipped sound files to the CC0 ledger',()=>{
   const ledger=JSON.parse(readFileSync('data/sources/field-air-v1.json','utf8'));
   for(const path of Object.values(airAssets)){
    const item=ledger.find((row:{runtime:string})=>row.runtime==='public'+path);
    expect(item.license).toBe('CC0-1.0');
    expect(createHash('sha256').update(readFileSync(item.runtime)).digest('hex')).toBe(item.sha256);
   }
 });
});

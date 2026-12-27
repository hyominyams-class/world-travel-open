import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {backgroundLayout,visitorSlots,visitorWardrobe,isVisitor,selectBackgroundResidents,residentRange} from '../src/life/climateWardrobe';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {plazaLooks} from '../src/life/seoulCast';
import type {Place} from '../src/life/state';

describe('World visitors',()=>{
 const areas={
  singapore:['marina','kampong','rainforest'],rwanda:['kigali','musanze','kinigi'],
  russia:['tiksi_town','tiksi_station','tiksi_tundra'],life:['observatory','cafe','library','convenience'],
 };
 for(const [folder,names] of Object.entries(areas))for(const name of names){
  const prefix=folder==='singapore'?'sg_':folder==='rwanda'?'rw_':folder==='russia'?'ru_':'';
  const place=(prefix+name) as Place;
  it(place+' uses reachable paths and a bounded set of models',()=>{
   const meta=JSON.parse(readFileSync('public/assets/'+folder+'/'+name+'.json','utf8'));
   const world=thirdPersonWorld(place,meta),actors=backgroundLayout(place,world),slots=visitorSlots(place,actors);
   expect(slots.length).toBeGreaterThan(0);
   expect(slots.length).toBeLessThanOrEqual(Math.min(6,actors.filter(isVisitor).length));
   if(folder==='life'){
    expect(slots).toHaveLength(1);
    expect(visitorWardrobe(place,'winter',true)).toBe('seoul-autumn');
   }else expect(actors.some(x=>x.route)).toBe(true);
   for(const a of actors){
    expect(validPlayerPoint(world,...a.at)).toBe(true);
    if(place==='sg_rainforest'){
     for(const [x,z] of a.route??[a.at])expect(Math.abs(x-1.5*Math.sin(.085*z))).toBeLessThan(1.65);
    }
    if(a.route)for(const [x,z] of a.route.slice(1)){
     expect(findRoute(world,[a.at[0],0,a.at[1]],[x,0,z]).length).toBeGreaterThan(1);
    }
   }
   if(folder==='singapore'){
    expect(plazaLooks[visitorWardrobe(place,'winter',false)][slots.at(-1)!]).toBe('M01');
    const hero=actors.find(x=>x.behavior==='photo'&&(name!=='marina'||x.at[0]>0))!;
    const [x,z]=name==='marina'?[20,-4]:name==='kampong'?[0,-35]:[-4,-55];
    expect(hero.yaw).toBeCloseTo(Math.atan2(x-hero.at[0],z-hero.at[1]));
    expect(visitorWardrobe(place,'summer',true)).toBe('seoul-rain');
   }
  });
 }
 it('uses the location climate for both tropical and polar visitors',()=>{
  expect(visitorWardrobe('ru_tiksi_town','summer',false)).toBe('seoul-winter');
  expect(visitorWardrobe('ru_tiksi_tundra','winter',false)).toBe('seoul-autumn');
  expect(visitorWardrobe('eg_giza','winter',false)).toBe('egypt-visitor');
  expect(visitorWardrobe('eg_cairo','summer',true)).toBe('seoul-rain');
  expect(visitorWardrobe('rw_kinigi','summer',false)).toBe('seoul-autumn');
 });
 it('culls distant actors while preserving the visibility margin',()=>{
  for(const q of ['standard','high'] as const){
   const start=residentRange(q,false),stop=residentRange(q,true);
   const specs=[{id:'enter',distance:start-1,visible:false},{id:'off',distance:start+1,visible:false},{id:'stay',distance:start+1,visible:true},{id:'gone',distance:stop,visible:true}];
   expect(selectBackgroundResidents(specs,'sg_marina',q).sort()).toEqual(['enter','stay']);
  }
 });
});

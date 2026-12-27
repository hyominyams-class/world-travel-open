import {expect,it} from 'vitest';
import {menu,nearMenu} from '../src/travel/foodJourney/catalog';
import {foods} from '../src/travel/fieldGuide';
import {stops} from '../src/travel/culture/stops';
import {newTravel,reduceTravel,validTravel,saveTravel,loadTravel} from '../src/travel/state';
import {nextFieldStop} from '../src/travel/culture/explore';

it.each(menu)('records only confirmed local servings of $food and preserves exploration',({food,stop})=>{
 const site=stops[stop],country=site.country;
 expect(foods[food].country).toBe(country);
 const original=newTravel();
 const s=reduceTravel({...original,hubIndex:3},{type:'explore',id:stop});
 const position=[site.at[0],1.5,site.at[1]];
 expect(nearMenu(site.place,position)).toBe(stop);
 const taste={type:'taste',food,runId:s[country].runId,position} as const;
 expect(reduceTravel(s,taste)).toBe(s);
 const opened=reduceTravel(s,{...taste,type:'findMenu'});
 expect(opened.foodJournal?.found).toContain(food);
 expect(opened.foodJournal?.tasted).toEqual([]);
 expect(reduceTravel(opened,{...taste,position:[999,0,999]})).toBe(opened);
 expect(reduceTravel(opened,{...taste,runId:'stale'})).toBe(opened);
 const eaten=reduceTravel(opened,taste);
 expect(eaten.foodJournal?.tasted).toEqual(food==='eg_ful'?['eg_ful','eg_baladi']:[food]);
 expect(eaten[country]).toEqual(original[country]);
 expect(eaten.exploration).toEqual(s.exploration);
 expect(reduceTravel(eaten,taste)).toBe(eaten);
 expect(validTravel(eaten)).toBe(true);
 const store=new Map<string,string>();
 expect(saveTravel(eaten,{setItem:(k,v)=>{store.set(k,v);}})).toBe(true);
 expect(loadTravel({getItem:k=>store.get(k)??null}).foodJournal).toEqual(eaten.foodJournal);
});
it('rejects invalid or duplicate food records',()=>{
 const s=newTravel();
 for(const found of [['missing'],['kr_hotteok','kr_hotteok'],[]]){
  expect(validTravel({...s,foodJournal:{found,tasted:['kr_hotteok']}})).toBe(false);
 }
});

it('provides a reachable destination and a local model for each guide item',async()=>{
 const {servingAsset}=await import('../src/travel/foodJourney/assets');
 const fs=await import('node:fs');
 expect(menu.map(x=>x.food).sort()).toEqual(Object.keys(foods).sort());
 for(const item of menu){
  const asset=servingAsset(item);
  expect(fs.existsSync('public'+asset.url),item.food).toBe(true);
  if(asset.bitten)expect(fs.existsSync('public'+asset.bitten)).toBe(true);
  const s=reduceTravel({...newTravel(),hubIndex:3},{type:'explore',id:item.stop,food:item.food});
  expect(validTravel(s)).toBe(true);
  expect(s.exploration?.food).toBe(item.food);
 }
});
it('offers the original field stop again after a food detour',()=>{
 const s=reduceTravel({...newTravel(),hubIndex:3},{type:'explore',id:'kr_fort'});
 const t=reduceTravel(s,{type:'explore',id:'kr_truck',food:'kr_hotteok'});
 expect(t.exploration?.resume).toBe('kr_fort');
 expect(validTravel(t)).toBe(true);
 expect(reduceTravel(s,{type:'explore',id:'kr_truck',food:'curry'})).toBe(s);
 const back=reduceTravel(t,{type:'explore',id:t.exploration!.resume!});
 expect(back.exploration?.target).toBe('kr_fort');
 expect(back.exploration?.food).toBeUndefined();
});

it('ends a food trip at the first taste and offers the interrupted site next',()=>{
 const s=reduceTravel({...newTravel(),hubIndex:3},{type:'explore',id:'kr_south'});
 const t=reduceTravel(s,{type:'explore',id:'kr_truck',food:'kr_hotteok'});
 const site=stops.kr_truck,position=[site.at[0],1.5,site.at[1]];
 const taste={type:'taste',food:'kr_hotteok',runId:t.kr.runId,position} as const;
 const eaten=reduceTravel(reduceTravel(t,{...taste,type:'findMenu'}),taste);
 expect(eaten.foodJournal?.tasted).toEqual(['kr_hotteok']);
 expect(eaten.exploration?.target).toBeUndefined();
 expect(eaten.exploration?.food).toBeUndefined();
 expect(eaten.exploration?.resume).toBe('kr_south');
 expect(validTravel(eaten)).toBe(true);
 expect(nextFieldStop(eaten)).toBe('kr_south');
 expect(reduceTravel(eaten,taste)).toBe(eaten);
 const back=reduceTravel(eaten,{type:'explore',id:'kr_south'});
 expect(back.exploration?.target).toBe('kr_south');
 expect(back.exploration?.resume).toBeUndefined();
 // A recorded site is not offered again after the meal.
 const recorded={...t,notes:{visited:['kr_south' as const]}};
 const after=reduceTravel(reduceTravel(recorded,{...taste,type:'findMenu'}),taste);
 expect(after.exploration).toEqual({});
 expect(validTravel(after)).toBe(true);
});

import {readFileSync} from 'node:fs';
import {placeAssetUrl} from '../src/travel/countries';
import {entryPoses} from '../src/travel/story';
import {resolvePlayerSpawn,thirdPersonWorld} from '../src/life/thirdPersonWorld';
import {findApproachRoute} from '../src/life/navigation';
import {travelColliders,alignStallColliders} from '../src/travel/layout';
import {recordGuidedMeal} from '../src/travel/foodJourney/catalog';
import {advanceTo} from './advanceTravel';

it.each([...new Set(menu.map(m=>m.stop))])('routes on foot from the exploration spawn to %s',id=>{
 const {place,at,title}=stops[id];
 const meta=JSON.parse(readFileSync('public'+placeAssetUrl(place),'utf8'));
 const world=thirdPersonWorld(place,meta);
 world.colliders.push(...travelColliders(place));
 if(place==='sg_kampong')alignStallColliders(world.colliders);
 const initial=place==='gangnam'?[-44,1.59,-41]:/^(rw|ru)_/.test(place)?meta.spawn:entryPoses[place]!.position;
 const from=resolvePlayerSpawn(world,initial,initial);
 const path=findApproachRoute(world,from,{id,position:[at[0],0,at[1]],radius:1.75,key:title});
 expect(path.length).toBeGreaterThan(0);
 expect(nearMenu(place,path.at(-1)!)).toBe(id);
});

it('preserves the first tasting when the guided trip resumes',()=>{
 const a=advanceTo('kr','coffee_down');
 expect(a.foodJournal?.tasted).toContain('tea');
 expect(a.foodJournal?.tasted).not.toContain('bungeoppang');
});
it('does not treat skipped soup as eaten on a water-only visit',()=>{
 const a=advanceTo('ru','ru_meal_eat');
 const b=structuredClone(a);
 b.ru.completed.push('ru_meal_eat');
 b.ru.russia!.warmCup.sips=1;
 const after=recordGuidedMeal(a,b);
 expect(after.foodJournal?.tasted).toEqual(['ru_warm_water']);
});

it.each([
 ['gangnam',-52,-20],['convenience',2.4,3.18],['cafe',-3.6,-1.05],
 ['sg_kampong',-11,12],['eg_cairo',-10.2,12],['rw_musanze',-17,-17],['ru_tiksi_town',-18,-11],
] as const)('will not open the menu behind the counter in %s',(place,x,z)=>{
 expect(nearMenu(place,[x,1.5,z])).toBeUndefined();
});

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LocaleContext} from '../src/i18n/context';
import {FoodComparison} from '../src/travel/foodJourney/FoodComparison';
import {countryOrder} from '../src/travel/countries';
import {translate} from '../src/i18n/catalog';
it.each(countryOrder)('keeps the %s comparison locked until both local dishes were tasted',country=>{
 const ids=menu.filter(m=>foods[m.food].country===country).map(m=>m.food);
 for(const locale of ['ko','en','es'] as const){
  const render=(tasted:typeof ids)=>renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,setLocale(){}}},
   createElement(FoodComparison,{country,journal:{found:ids,tasted},complete:tasted.length===ids.length})));
  expect(render([])).toBe('');
  expect(render(ids.slice(0,1))).toBe('');
  expect(render(ids)).toContain(translate(locale,'food.complete'));
  const pair=ids.filter(id=>!render(ids.filter(food=>food!==id)));
  expect(pair).toHaveLength(2);
  expect(render(pair)).toContain(translate(locale,'food.compare'));
 }
});

import {ingredients} from '../src/travel/foodJourney/inspection';
import {WinterTables} from '../src/travel/foodJourney/FoodComparison';
it('localizes both distinct observation points on each of six dishes',()=>{
 const all=Object.values(ingredients);
 expect(all).toHaveLength(6);
 for(const points of all){
  expect(points).toHaveLength(2);
  const [a,b]=points!;
  expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeGreaterThan(.005);
  for(const locale of ['ko','en','es'] as const){
   expect(translate(locale,a.name)).not.toEqual(translate(locale,b.name));
   for(const item of points!)expect(translate(locale,item.name)).not.toBe(item.name);
  }
 }
});
it('only compares winter meals after tasting food in both places',()=>{
 const render=(tasted:typeof menu[number]['food'][])=>renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale:'ko',setLocale(){}}},
  createElement(WinterTables,{journal:{found:tasted,tasted}})));
 expect(render(['broth'])).toBe('');
 expect(render(['ru_warm_water','broth'])).toBe('');
 expect(render(['ru_fish_soup','broth'])).toContain(translate('ko','food.contrast'));
});

it('serves a separate glass at the guided Musanze table without completing the meal',()=>{
 const s=advanceTo('rw','rw_meal_eat');
 const drink={type:'taste',food:'rw_water',position:[-8,1,-30],runId:s.rw.runId} as const;
 const shown=reduceTravel(s,{...drink,type:'findMenu'});
 expect(shown.foodJournal?.found).toEqual(['rw_water']);
 expect(reduceTravel(shown,{...drink,food:'rw_isombe'})).toBe(shown);
 expect(reduceTravel(shown,{...drink,position:[-8,1,-20]})).toBe(shown);
 const drank=reduceTravel(shown,drink);
 expect(drank.foodJournal?.tasted).toEqual(['rw_water']);
 expect(drank.rw.rwanda!.meal.waterDrunk).toBe(true);
 expect(drank.rw.rwanda!.meal.bites).toBe(0);
 expect(drank.rw.index).toBe(s.rw.index);
 expect(reduceTravel(drank,drink)).toBe(drank);
 expect(validTravel(drank)).toBe(true);
});

import {foodGuideLines} from '../src/travel/foodJourney/guideLines';
it('gives Yuna a separate spoken line for every dish without claiming the player’s receipt',()=>{
 expect(Object.keys(foodGuideLines).length).toEqual(Object.keys(foods).length);
 for(const {id,detail} of Object.values(foods)){
  for(const locale of ['ko','en','es'] as const){
   const line=translate(locale,`food.guide.${id}`);
   expect(line).not.toBe(translate(locale,detail));
   expect(line).not.toContain(translate(locale,'food.tasted'));
   expect(line).not.toContain('food.guide.');
   expect(line.length).toBeGreaterThan(20);
  }
 }
});

import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import type {Place} from '../src/life/state';
import {countryOrder,countryDefinitions,placeAssetUrl} from '../src/travel/countries';
import {thirdPersonWorld,resolvePlayerSpawn} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {travelColliders,alignStallColliders} from '../src/travel/layout';
import {fieldDiscoveries} from '../src/travel/fieldDiscoveries';
import {entryPoses} from '../src/travel/story';
import {HOME_BED_APPROACH} from '../src/travel/homeBed';
import {foods,placePhotos,type FoodId} from '../src/travel/fieldGuide';
import visuals from '../data/culture/visuals.json';
const rows=(name:string)=>readFileSync('data/culture/'+name+'.tsv','utf8').trim().split('\n').slice(1).map(r=>r.split('\t'));
const stops=rows('stops');
it('assigns each topic once and keeps remembrance separate from collection',()=>{
 const topics=rows('topics');
 const ids=stops.flatMap(([id,,,,,,scene,context])=>(scene+' '+context).split(' ').filter(s=>s!=='-').map(k=>id.slice(0,3)+k));
 expect([...ids,...visuals.reading].sort()).toEqual(topics.map(r=>r[0]).sort());
 expect(Object.keys(visuals.food).sort()).toEqual(topics.filter(t=>t[2]==='food').map(t=>t[0]).sort());
 const foodIds=Object.values(visuals.food);
 expect(new Set(foodIds).size).toBe(25);
 for(const [topic,id] of Object.entries(visuals.food)){
  if(Object.hasOwn(foods,id))expect(foods[id as FoodId].country).toBe(topic.slice(0,2));
 }
 expect(new Set(stops.map(s=>s[0])).size).toBe(stops.length);
 expect(new Set(stops.map(s=>s[1])).size).toBe(20);
 for(const [id,place,,,visual,,scene,context] of stops){
  const keys=(scene+' '+context).split(' ').filter(s=>s!=='-').map(k=>id.slice(0,3)+k);
  expect(keys.length).toBeLessThanOrEqual(5);
  for(const k of keys)expect(topics.find(t=>t[0]===k)?.[1],k).toBe(place);
  if(visual==='food')expect(keys.some(k=>Object.hasOwn(visuals.food,k)),id).toBe(true);
  else if(!visuals.diagrams.includes(visual))expect(placePhotos.find(p=>p.id===visual)?.place,id).toBe(place==='observatory'?'namsan':place);
 }
});
for(const country of countryOrder)it('connects '+country+' stops to the scene entrance',()=>{
 const def=countryDefinitions[country];
 for(const place of [...def.places,...country==='kr'?['apartment' as Place]:[]]){
  const meta=JSON.parse(readFileSync('public'+placeAssetUrl(place),'utf8'));
  const world=thirdPersonWorld(place,meta);
  world.colliders.push(...travelColliders(place));
  if(place==='sg_kampong')alignStallColliders(world.colliders);
  const first=['ru','rw'].includes(country)?meta.spawn:entryPoses[place]!.position;
  const start=resolvePlayerSpawn(world,first,first);
  for(const [id,,anchor,radius] of stops.filter(s=>s[1]===place)){
   const at=anchor==='house_model'?[-16.9,-10]:anchor==='bed'?[HOME_BED_APPROACH.x,HOME_BED_APPROACH.z]:
    def.steps.find(s=>s.place===place&&s.id===anchor)?.at??fieldDiscoveries.find(s=>s.place===place&&s.id===anchor)?.at;
   expect(id.startsWith(country+'_')&&Number(radius)>0).toBe(true);
   expect(at,id).toBeTruthy();
   expect(findRoute(world,start,[at![0],0,at![1]]).length,id).toBeGreaterThan(0);
  }
 }
},30000);

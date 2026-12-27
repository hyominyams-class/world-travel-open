import {serviceReaction} from '../src/travel/serviceEvents';
import {advanceTo} from './advanceTravel';
import {it, expect} from 'vitest';
import {thirdPersonWorld, validPlayerPoint, resolvePlayerSpawn} from '../src/life/thirdPersonWorld';
import {findRoute, findApproachRoute} from '../src/life/navigation';
import {onGuidedTrail, routeProgress} from '../src/life/routeProgress';
import {travelColliders, alignStallColliders} from '../src/travel/layout';
import {countryDefinitions, placeAssetUrl, countryOrder} from '../src/travel/countries';
import {entryPoses, hubSteps} from '../src/travel/story';
import {HOME_BED_APPROACH as bed} from '../src/travel/homeBed';
import {messages, translate, resolveLocale} from '../src/i18n/catalog';
import {quizDefinitions} from '../src/travel/quizDefinitions';
import {cityHallStop, trialFinished, trials, viaCityHall} from '../src/travel/fieldTrials';
import {fieldDiscoveries} from '../src/travel/fieldDiscoveries';
import {camelFindRoute, camelRouteWorld, shelterDirection} from '../src/travel/egypt/camelNavigation';
import {egyptStudies} from '../src/travel/egypt/observations';
import {newTravel, reduceTravel, validTravel, currentStep, migrateTravel} from '../src/travel/state';
import {trialMessages} from '../src/travel/trialMessages';
import {FieldTrialPanel} from '../src/travel/FieldTrialPanel';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LocaleContext} from '../src/i18n/context';
import {CamelController} from '../src/travel/egypt/CamelController';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import fs from 'node:fs';

it('gives each choice feedback in the selected language',()=>{
 for(const [id,quiz] of Object.entries(quizDefinitions)){
  for(let i=0;i<3;i++){
   const replies=quiz.options.map(choice=>messages[`travel.quiz.${id}.reply.${choice}` as keyof typeof messages][i]);
   expect(new Set(replies).size,id+' '+i).toBe(3);
  }
 }
});
it('aims at the first bend and measures the remaining walk',()=>{
 const route=[[0,0,0],[0,0,3],[4,0,3],[4,0,0]],target=route[3];
 expect(routeProgress(route,route[0],target)).toEqual({distance:10,aim:route[1]});
 expect(routeProgress(route,route[1],target)).toEqual({distance:7,aim:route[2]});
 expect(routeProgress([],route[0],target)).toEqual({distance:4,aim:target});
});
for(const [id,limit] of Object.entries({home:2,umbrella_counter:4,shop_exit:2.5,rw_to_kinigi:30,ru_to_station:25})){
 it('routes to '+id+' from the previous action',()=>{
  const all=Object.values(countryDefinitions).flatMap(c=>c.steps),index=all.findIndex(s=>s.id===id);
  const place=id==='home'?'apartment':all[index].place;
  const world=thirdPersonWorld(place,JSON.parse(fs.readFileSync('public'+placeAssetUrl(place),'utf8')));
  world.colliders.push(...travelColliders(place));
  const [x,z]=id==='home'?[bed.x,bed.z]:all[index].at;
  const from=id==='home'?entryPoses.apartment!.position:[all[index-1].at[0],0,all[index-1].at[1]];
  expect(validPlayerPoint(world,x,z)).toBe(true);
  const path=findRoute(world,from,[x,0,z]);
  expect(path.length).toBeGreaterThan(1);
  const {distance}=routeProgress(path,from,[x,0,z]);
  expect(distance).toBeLessThan(limit);
 });
}


it('connects the actual sequence including return visits, alternative paths and camel riding',()=>{
 const steps=[...hubSteps,...Object.values(countryDefinitions).flatMap(c=>c.steps)];
 const places=new Set(steps.map(s=>s.place));
 expect(places.size).toBe(20);
 const room=thirdPersonWorld('apartment',JSON.parse(fs.readFileSync('public/assets/life/apartment.json','utf8')));
 const origin=entryPoses.apartment!.position,approach=[bed.x,0,bed.z];
 const rows=['apartment,bed,'+routeProgress(findRoute(room,origin,approach),origin,approach).distance.toFixed(1)];
 const offRoute=new Set<string>();
 for(const place of places){
  const meta=JSON.parse(fs.readFileSync('public'+placeAssetUrl(place),'utf8'));
  const world=thirdPersonWorld(place,meta);
  world.colliders.push(...travelColliders(place));
  if(place==='sg_kampong')alignStallColliders(world.colliders);
  const initial=/^(rw|ru)_/.test(place)?meta.spawn:entryPoses[place]!.position;
  let from=resolvePlayerSpawn(world,initial,initial);
  const points:number[][]=[];
  const local=steps.filter(s=>s.place===place).flatMap(s=>s.id==='eg_sun_shade'?[...egyptStudies.eg_sun_shade]:[{id:s.id,at:s.at}]);
  for(const step of local){
   if(step.id==='first_rain')from=[2.7,0,12];
   if(step.id==='umbrella_open')from=[2.7,0,-7];
   const to=[step.at[0],0,step.at[1]];
   const ride=['eg_ride_view_a','eg_ride_view_b','eg_dust_approach'].includes(step.id);
   const route=ride?camelFindRoute(camelRouteWorld(world),from,to):findRoute(world,from,to);
   expect(route.length,step.id).toBeGreaterThan(0);
   points.push(...route);
   rows.push([place,step.id,routeProgress(route,from,to).distance.toFixed(1)].join(','));
   if(step.id==='heat_walk'||step.id==='sg_clouds'){
    const via=step.id==='heat_walk'?[cityHallStop[0],0,cityHallStop[1]]:[-8,0,-.8];
    expect(findRoute(world,from,via).length,step.id+' detour').toBeGreaterThan(0);
    expect(findRoute(world,via,step.id==='heat_walk'?to:[-8,0,-4]).length,step.id+' onward').toBeGreaterThan(0);
   }
   from=to;
  }
  for(const clue of fieldDiscoveries.filter(c=>c.place===place)){
   const gap=Math.min(...points.map(p=>Math.hypot(p[0]-clue.at[0],p[2]-clue.at[1])));
   const reach=findRoute(world,points[0],[clue.at[0],0,clue.at[1]]);
   rows.push([place,clue.id,gap.toFixed(1),reach.length].join(','));
   expect(reach.length,clue.id).toBeGreaterThan(0);
   if(gap>clue.radius)offRoute.add(clue.country);
  }
 }
 expect(offRoute).toEqual(new Set(countryOrder));
 if(process.env.LEARNING_ROUTE_REPORT)fs.writeFileSync(process.env.LEARNING_ROUTE_REPORT,rows.join('\n'));
},30000);


it('keeps translated trial parameters aligned and honors saved language',()=>{
 expect(resolveLocale(null,['pl-PL'])).toBe('en');
 expect(resolveLocale('es',['ko-KR'])).toBe('es');
 for(const texts of Object.values(trialMessages)){
  expect(texts.every(t=>t.trim().length>0)).toBe(true);
  expect(new Set(texts.map(t=>(t.match(/\{\w+\}/g)??[]).sort().join())).size).toBe(1);
 }
});
for(const country of countryOrder)for(const choice of trials[country].choices)it('saves, resumes and resolves '+choice,()=>{
 let s=country==='sg'||country==='eg'?newTravel():advanceTo(country,trials[country].start);
 s.activeCountry=country;s.mode='country';s.hubIndex=3;s.onboarding.phase='complete';
 const p=s[country],steps=countryDefinitions[country].steps;
 p.questRevision=2;p.index=steps.findIndex(st=>st.id===trials[country].start);p.completed=steps.slice(0,p.index).map(st=>st.id);
 if(country==='sg'){p.rainStarted=true;p.rainSeconds=24;p.coffee.placement='table';p.coffee.ordered=true;p.coffee.paid=true;p.snack.ordered=true;p.snack.paid=true;p.snack.bites=1;}

 const action={type:'trial' as const,choice,runId:p.runId};
 expect(reduceTravel(s,{...action,runId:'wrong'})).toBe(s);
 s=reduceTravel(s,action);
 expect(s[country].trial?.choice).toBe(choice);
 expect(validTravel(s)).toBe(true);
 const roundtrip=migrateTravel(JSON.parse(JSON.stringify(s)))!;
 expect(roundtrip[country].trial).toEqual(s[country].trial);
 s=roundtrip;
 expect(trialFinished(country,s[country])).toBe(false);
 if(country==='kr'||country==='sg'){
  const position=country==='kr'?[-18,0,52]:[currentStep(s).at[0],0,-1];
  if(country==='kr')expect(viaCityHall(s.kr)).toBe(choice==='cityHall');
  s=reduceTravel(s,{type:'exposure',place:currentStep(s).place,position,seconds:.4,shade:true,stationary:false,running:false,moving:true});
  if(country==='kr'){expect(s.kr.trial?.shade).toBe(.4);expect(viaCityHall(s.kr)).toBe(false);}
  else expect(!!s.sg.trial?.rain).toBe(choice==='street');
 }
 for(let n=0;n<3&&!trialFinished(country,s[country]);n++){
  const step=currentStep(s),position=[step.at[0],0,step.at[1]];
  if(step.guide)s=reduceTravel(s,{type:'guide',id:step.guide});
  if(step.id==='eg_follow_water')for(let i=0;i<22;i++)s=reduceTravel(s,{type:'tick',position,seconds:1});
  const a={runId:p.runId,id:step.id,place:step.place,position,nonce:10+n};
  if(country==='rw'||country==='ru')s=reduceTravel(s,{type:'newMapActionStarted',countryId:country,...a});
  s=reduceTravel(s,{type:'completed',...a});
 }
 expect(trialFinished(country,s[country]),currentStep(s).id).toBe(true);
 expect(validTravel(s)).toBe(true);
 expect(reduceTravel(s,action)).toBe(s);
 const before=JSON.stringify(s);
 for(const locale of ['ko','en','es'] as const){
  const value={locale,languageChosen:true,setLocale:()=>{},t:(key:Parameters<typeof translate>[1],params?:Parameters<typeof translate>[2])=>translate(locale,key,params)};
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value},createElement(FieldTrialPanel,{country,progress:s[country]})));
  expect(html).toContain(translate(locale,'travel.trial.record'));
  expect(html).not.toMatch(/undefined|\{\w+\}|travel\.trial\./);
 }
 expect(JSON.stringify(s)).toBe(before);
});

it('does not send an umbrella buyer to a second pickup counter',()=>{
 expect(serviceReaction('clerk',{id:'umbrella_collect',phase:'start',nonce:4})?.message).toBeUndefined();
 expect(serviceReaction('clerk',{id:'umbrella_counter',phase:'start',nonce:5})?.message).toBeUndefined();
});


it('steers the full Giza return ride around obstacles, with manual takeover and a stop before dismount',()=>{
 const world=thirdPersonWorld('eg_giza',JSON.parse(fs.readFileSync('public/assets/egypt/giza.json','utf8')));
 const wide=camelRouteWorld(world),start=[26,0,-14],goal=[112,0,118];
 let route=camelFindRoute(wide,start,goal);
 expect(shelterDirection(route,start,{x:1,z:0},goal)).toBeUndefined();
 expect(shelterDirection([],start,{x:0,z:0},goal)).toBeUndefined();
 const camel=Object.assign(Object.create(CamelController.prototype),{world,root:{position:Vector3.FromArray(start),rotation:{y:0}},yaw:-.4,speed:0,mode:'riding',animationSeconds:0,swayAmount:0,sample:()=>{},applySway:()=>{}});
 for(let i=0;i<30*65;i++){
  const at=camel.position.asArray();
  if(i%34===0&&!onGuidedTrail(route,at))route=camelFindRoute(wide,at,goal);
  const dir=shelterDirection(route,at,{x:0,z:0},goal);
  if(!dir)break;
  camel.move(dir,1/30,true,true);
 }
 expect(Math.hypot(camel.position.x-goal[0],camel.position.z-goal[2]),camel.position.toString()).toBeLessThan(2);
},30000);

it('routes to a reachable part of a blocked target without crossing the action boundary',()=>{
 const world=thirdPersonWorld('apartment',JSON.parse(fs.readFileSync('public/assets/life/apartment.json','utf8')));
 const from=entryPoses.apartment!.position;
 const dest={id:'home',position:[1.48,0,-.18],radius:bed.radius,key:'travel.home.objective' as const};
 expect(findRoute(world,from,dest.position)).toEqual([]);
 const path=findApproachRoute(world,from,dest),last=path.at(-1)!;
 expect(Math.hypot(last[0]-1.48,last[2]+.18)).toBeLessThanOrEqual(bed.radius);
 expect(findApproachRoute(world,from,{...dest,contains:()=>false})).toEqual([]);
});

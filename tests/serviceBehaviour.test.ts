import {describe,expect,it} from 'vitest';
import {ENGAGE_RANGE,GREET_RANGE,greetRange,lookAngles,lookWeight,SERVICE_STANDS,ServiceIdleSchedule,type ServicePlace} from '../src/travel/serviceBehaviour';
import {countryDefinitions} from '../src/travel/countries';
import {sgFurniture} from '../src/travel/singapore/story';

const all={look:true,work:true,nod:true};
const near={distance:GREET_RANGE-.4,facing:1};
const watching={distance:ENGAGE_RANGE-.3,facing:.9};

function run(schedule:ServiceIdleSchedule,seconds:number,viewer?:{distance:number;facing:number},idle=true){
 const played:string[]=[];
 for(let t=0;t<seconds;t+=.1){const clip=schedule.tick(.1,idle,viewer,all);if(clip)played.push(clip);}
 return played;
}

describe('counter staff between reactions',()=>{
 it('looks around and does the chore in turn while nobody is near',()=>{
  const played=run(new ServiceIdleSchedule('cafe'),60);
  expect(played.length).toBeGreaterThanOrEqual(4);
  expect(played.length).toBeLessThanOrEqual(9);
  expect(new Set(played)).toEqual(new Set(['look','work']));
  expect(played.every((clip,i)=>i===0||clip!==played[i-1])).toBe(true);
 });

 it('nods once when a customer walks up and keeps attending to them',()=>{
  const schedule=new ServiceIdleSchedule('convenience');
  expect(run(schedule,2,{distance:ENGAGE_RANGE+3,facing:1})).toEqual([]);
  expect(run(schedule,30,near)).toEqual(['nod']);
  // Browsing a few metres away: the chore now and then, never looking away around the room.
  const browsing=run(schedule,40,watching);
  expect(browsing.length).toBeGreaterThanOrEqual(1);expect(new Set(browsing)).toEqual(new Set(['work']));
 });

 it('nods again only after the customer has left and come back',()=>{
  const schedule=new ServiceIdleSchedule('gangnam');
  expect(run(schedule,1,near)).toEqual(['nod']);
  run(schedule,.5,{distance:ENGAGE_RANGE+.5,facing:1});
  expect(run(schedule,1,near)).toEqual([]);
  run(schedule,.5,{distance:9,facing:1});
  expect(run(schedule,1,near)).toEqual(['nod']);
 });

 it('ignores someone behind the counter and does not nod after serving them',()=>{
  const behind=new ServiceIdleSchedule('sg_kampong');
  expect(run(behind,1,{distance:1.5,facing:-.9})).toEqual([]);
  const served=new ServiceIdleSchedule('cafe');
  run(served,2,near,false);
  expect(run(served,1,near)).toEqual([]);
  // A chore while the customer browsed further back is not a greeting.
  const browsing=new ServiceIdleSchedule('cafe');
  run(browsing,2,watching,false);
  expect(run(browsing,1,near)).toEqual(['nod']);
 });

 it('waits while a reaction plays',()=>{
  expect(run(new ServiceIdleSchedule('cafe'),40,undefined,false)).toEqual([]);
 });

 it('turns the head toward the customer within the neck limits',()=>{
  const head={x:0,y:1.5,z:0};
  // Facing +Z, a customer to the +X side and level.
  const side=lookAngles(head,0,{x:1,y:1.5,z:1});
  expect(side.yaw).toBeCloseTo(Math.PI/4);expect(side.pitch).toBeCloseTo(0);expect(side.behind).toBe(false);
  // Same customer for someone facing -X: the turn goes the other way.
  expect(lookAngles(head,-Math.PI/2,{x:-1,y:1.5,z:-1}).yaw).toBeCloseTo(-Math.PI/4);
  const far=lookAngles(head,0,{x:3,y:1.6,z:-.2});
  expect(far.yaw).toBe(1.1);expect(far.behind).toBe(false);
  expect(lookAngles(head,0,{x:0,y:1.5,z:-2}).behind).toBe(true);
  expect(lookAngles(head,0,{x:0,y:3,z:.2}).pitch).toBe(.3);
  expect(lookAngles(head,0,{x:0,y:0,z:.5}).pitch).toBe(-.35);
 });

 it('keeps the eyes on the hands during the chore and mostly on the till while scanning',()=>{
  expect(lookWeight('work')).toBe(0);expect(lookWeight('look')).toBe(0);
  expect(lookWeight('scan')).toBeLessThan(.5);expect(lookWeight('idle')).toBe(1);expect(lookWeight('greet')).toBe(1);
 });

 it('attends to a customer standing at any order spot of the counter, the cafe and stall farther back',()=>{
  const ids=['order','coffee_pay','coffee_pick','umbrella_counter','umbrella_pay','umbrella_collect','snack_order','snack_pay','snack_pick','sg_order','sg_pay','sg_drink_pick'];
  const spots:[ServicePlace,string,number,number][]=[];
  for(const def of Object.values(countryDefinitions))for(const step of def.steps as readonly {id:string;place:string;at:readonly number[]}[])
   if(ids.includes(step.id)&&step.place in SERVICE_STANDS)spots.push([step.place as ServicePlace,step.id,step.at[0],step.at[1]]);
  // Where the game lines the customer up instead: the stall's pay and pickup, and the shop's umbrella hand-over.
  spots.push(['sg_kampong','sg_pay',sgFurniture.serviceStandingX,12],['sg_kampong','sg_drink_pick',sgFurniture.serviceStandingX,8],['convenience','umbrella_counter',1.48,2.18]);
  expect(new Set(spots.map(s=>s[0]))).toEqual(new Set(Object.keys(SERVICE_STANDS)));
  for(const [place,id,x,z] of spots){
   const [sx,,sz]=SERVICE_STANDS[place],distance=Math.hypot(x-sx,z-sz),range=greetRange(place);
   expect({place,id,inside:distance+.3<=range}).toEqual({place,id,inside:true});
   expect(range).toBeLessThan(ENGAGE_RANGE-.3);
  }
  expect([greetRange('cafe'),greetRange('sg_kampong'),greetRange('gangnam')]).toEqual([3.6,3.3,GREET_RANGE]);
 });

 it('nods to a customer at the cafe order spot, 3.2 m back, where the default range would not',()=>{
  const spot={distance:3.2,facing:.8};
  expect(run(new ServiceIdleSchedule('cafe',greetRange('cafe')),3,spot)).toEqual(['nod']);
  expect(run(new ServiceIdleSchedule('cafe'),3,spot)).toEqual([]);
 });
});


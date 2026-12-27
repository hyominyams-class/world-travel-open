import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {reflectWalker,advanceTraffic,trafficEntryClear,playerInVehiclePath,streetLengths,streetPose} from '../src/life/streetMotion';
const path=[[0,.14,0],[0,.14,20],[20,.14,20]];
it('removes vehicles at the exit and waits for an available off-screen entrance',()=>{
 expect(advanceTraffic(39,40,true,1,7.2,true)).toEqual({distance:40,active:false});
 expect(advanceTraffic(40,40,false,1,7.2,false)).toEqual({distance:40,active:false});
 expect(advanceTraffic(40,40,false,1,7.2,true)).toEqual({distance:0,active:true});
 expect(trafficEntryClear(path,{x:0,z:0},180,5,[])).toBe(false);
 expect(trafficEntryClear(path,{x:400,z:400},180,5,[{distance:2,length:10,active:true}])).toBe(false);
 expect(trafficEntryClear(path,{x:400,z:400},180,5,[{distance:40,length:10,active:false}])).toBe(true);
});
it('does not respawn or advance paused traffic, or move a yielding car',()=>{
 expect(advanceTraffic(40,40,false,0,7.2,true)).toEqual({distance:40,active:false});
 expect(advanceTraffic(10,40,true,0,7.2,true)).toEqual({distance:10,active:true});
 expect(advanceTraffic(10,40,true,1,0,true)).toEqual({distance:10,active:true});
});
it('samples the mapped path without teleporting past its end',()=>{
 const lengths=streetLengths(path);
 expect(streetPose(path,lengths,25)).toMatchObject({x:5,z:20});
 expect(streetPose(path,lengths,100)).toMatchObject({x:20,z:20});
});
it('yields to a nearby player ahead, without stopping for people on the sidewalk',()=>{
 expect(playerInVehiclePath({x:0,z:0,yaw:0},{x:1,z:8})).toBe(true);
 expect(playerInVehiclePath({x:0,z:0,yaw:0},{x:5,z:8})).toBe(false);
 expect(playerInVehiclePath({x:0,z:0,yaw:0},{x:0,z:-8})).toBe(false);
});
it('uses continuous mapped one-way roads and above-ground footways',()=>{
 const source=JSON.parse(readFileSync('data/processed/geo/gangnam/scene-input.json','utf8'));
 const kit=JSON.parse(readFileSync('public/assets/life/gangnam-street-v4/routes.json','utf8'));
 for(const route of [...kit.traffic,...kit.walk]){
  expect(streetLengths(route.points).at(-1)).toBeGreaterThan(100);
  const roads=route.sourceWays.map((id:string)=>source.roads.find((r:{id:string})=>r.id===id));
  for(let i=0;i<roads.length;i++){
   expect(roads[i].tags.tunnel).not.toBe('yes');expect(Number(roads[i].tags.layer??0)).toBeGreaterThanOrEqual(0);
   if(i)expect(roads[i-1].points.at(-1)).toEqual(roads[i].points[0]);
  }
 }
 for(const route of kit.traffic)for(const id of route.sourceWays)expect(source.roads.find((r:{id:string})=>r.id===id).tags.oneway).toBe('yes');
});

it('turns footway walkers around instead of piling them at visible route ends',()=>{
 expect(reflectWalker(99,100,2,1.2,1).distance).toBeCloseTo(98.6);
 expect(reflectWalker(99,100,2,1.2,1).direction).toBe(-1);
 expect(reflectWalker(1,100,2,1.2,-1).distance).toBeCloseTo(1.4);
 expect(reflectWalker(100,100,0,1.2,1)).toEqual({distance:100,direction:1});
 const people=Array.from({length:14},(_,i)=>({distance:(i+.7)*100/14,direction:(i%2===0?1:-1) as 1|-1}));
 for(let frame=0;frame<3000;frame++)for(let i=0;i<people.length;i++)people[i]=reflectWalker(people[i].distance,100,.1,1.2,people[i].direction);
 expect(people.filter(p=>p.distance>98.5||p.distance<1.5).length).toBeLessThan(3);
 expect(people.every(p=>p.distance>=0&&p.distance<=100)).toBe(true);
});

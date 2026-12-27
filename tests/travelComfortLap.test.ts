import {describe,it,expect} from 'vitest';
import {freshVitality,startRecovery,updateVitality,vitalitySpeed} from '../src/travel/comfort';
import {advanceLap,freshLap,plazaCircuit} from '../src/travel/plazaLap';
import {newTravel,migrateTravel,reduceTravel,validTravel} from '../src/travel/state';
const exposed={summer:true,winter:false,indoors:false,shade:false,fire:false,stationary:false,running:false,coat:false,gloves:false};
describe('stamina and persistent lap',()=>{
 it('bounds stamina and applies one linear speed penalty',()=>{expect(vitalitySpeed({...freshVitality(),stamina:0})).toBe(.72);expect(vitalitySpeed(freshVitality())).toBe(1);const next=updateVitality({...freshVitality(),stamina:.2},1,exposed);expect(next.stamina).toBe(0);expect(next.heatExposure).toBeCloseTo(1.4);});
 it('recovers a snack over exactly eight active seconds and layers clothing protection',()=>{let c=startRecovery({...freshVitality(),stamina:40,coldExposure:70},'snack');for(let i=0;i<8;i++)c=updateVitality(c,1,{...exposed,summer:false});expect(c.recoveryRemaining).toBe(0);expect(c.stamina).toBe(65);const winter={...exposed,summer:false,winter:true};expect(updateVitality(freshVitality(),1,{...winter,coat:true,gloves:true}).stamina).toBeCloseTo(99.524);});
 it('rejects time jumps, teleports and out-of-order checkpoint visits',()=>{const s=freshLap();expect(advanceLap(s,[-2.02,0,23],[-18,0,30],.1)).toBe(s);expect(advanceLap(s,[-18,0,70],[-18,0,70],.1)).toBe(s);expect(advanceLap(s,[-2.02,0,23],[-2,0,23],10)).toBe(s);});
 it('accepts arrival after a detour instead of requiring an invisible projected path',()=>{
  let s=freshLap();const points=[[-2.02,23],[-2.02,33],[-18,30]];
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.1);for(let j=1;j<=n;j++){const at=(t:number)=>[a[0]+(b[0]-a[0])*t,0,a[1]+(b[1]-a[1])*t];s=advanceLap(s,at((j-1)/n),at(j/n),.1);}}
  expect(s.segment).toBe(1);
 });
 it('unblocks a previously stalled save already standing inside its current marker',()=>{expect(advanceLap({segment:1,progress:0},[-18,0,69],[-18,0,69],.1).segment).toBe(2);});
 it('migrates old saves without deleting progress or rerunning a finished lap',()=>{const old=JSON.parse(JSON.stringify(newTravel()));old.version=1;delete old.kr.comfort;delete old.kr.lap;const next=migrateTravel(old)!;expect(validTravel(next)).toBe(true);expect(next.kr.runId).toBe(old.kr.runId);old.kr.index=1;old.kr.completed=['heat_walk'];expect(migrateTravel(old)?.kr.lap.segment).toBe(6);expect(migrateTravel({...old,version:8})).toBeUndefined();});
 it('does not accept a point-arrival as a complete lap',()=>{const s={...newTravel(),mode:'country' as const};expect(reduceTravel(s,{type:'completed',id:'heat_walk',place:'cityhall',position:[-25,0,68],runId:s.kr.runId})).toBe(s);});
 it('does not recheck a stale position after the final lap arrival has been accepted',()=>{const s={...newTravel(),mode:'country' as const};s.onboarding.phase='complete';s.kr.lap={segment:6,progress:0};const next=reduceTravel(s,{type:'completed',id:'heat_walk',place:'cityhall',position:[-2.02,0,25],runId:s.kr.runId});expect(next.kr.index).toBe(1);expect(validTravel(next)).toBe(true);});
});

import fs from 'node:fs';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {stepPlayer,playerSpeed,approachSpeed} from '../src/life/playerMovement';
import {koreaSteps} from '../src/travel/story';
it('collision-aware plaza paths reach every ordered marker',()=>{
 const world=thirdPersonWorld('cityhall',JSON.parse(fs.readFileSync('public/assets/life/cityhall.json','utf8')));let lap=freshLap();
 for(let leg=0;leg<6;leg++){const a=plazaCircuit[leg],b=plazaCircuit[leg+1];expect(validPlayerPoint(world,...b)).toBe(true);const path=findRoute(world,[a[0],0,a[1]],[b[0],0,b[1]]);expect(path.length).toBeGreaterThan(1);
  for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.1);for(let j=1;j<=n;j++){const at=(t:number)=>[a[0]+(b[0]-a[0])*t,0,a[2]+(b[2]-a[2])*t];lap=advanceLap(lap,at((j-1)/n),at(j/n),.1);}}
 }expect(lap.segment).toBe(6);
});
it('uses the same collision movement for manual and short approach motion',()=>{
 const world={floorY:0,walkBounds:{minX:-5,maxX:5,minZ:-5,maxZ:5},colliders:[{x:1,z:0,width:1,depth:4}],collisionPolygons:[]};
 const end=stepPlayer(world,{x:0,z:0},{x:3,z:0},1);expect(end.x).toBeLessThan(.5);expect(playerSpeed(true,false)).toBe(1.5);expect(playerSpeed(false,true)).toBe(4.8);expect(approachSpeed(0,1.9,.15)).toBeCloseTo(1.9);
});
it('gives food recovery once on an accepted bite and preserves it in the hub',()=>{
 let s={...newTravel(),mode:'country' as const};const index=koreaSteps.findIndex(st=>st.id==='snack_eat');s.kr.index=index;s.kr.completed=koreaSteps.slice(0,index).map(st=>st.id);s.kr.snack={ordered:true,paid:true,placement:'hand',bites:0};s.kr.vitals={...s.kr.vitals,stamina:20,coldExposure:80};
 const action={type:'completed' as const,id:'snack_eat',place:'gangnam' as const,position:[-48,0,-16],runId:s.kr.runId};const next=reduceTravel(s,action);expect(next.kr.vitals.recoveryRemaining).toBe(25);expect(next.kr.vitals.recoveryKind).toBe('snack');expect(reduceTravel(next,action)).toBe(next);expect(reduceTravel(next,{type:'hub'}).kr.vitals).toEqual(next.kr.vitals);
});

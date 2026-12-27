import {describe,it,expect} from 'vitest';
import {camelDrive,camelRouteWorld,camelFindRoute} from '../src/travel/egypt/camelNavigation';
import {findRoute,type NavWorld} from '../src/life/navigation';
import {validPlayerPoint} from '../src/life/thirdPersonWorld';
import giza from '../public/assets/egypt/giza.json';
describe('camel walking and a route wide enough to turn',()=>{
 it('moves at 3.2 m/s, stops, and backs away slowly without a forced U-turn',()=>{expect(camelDrive({x:0,z:-1},0).targetSpeed).toBe(3.2);expect(camelDrive({x:0,z:0},0).targetSpeed).toBe(0);const back=camelDrive({x:0,z:1},0);expect(back.backwards).toBe(true);expect(back.targetSpeed).toBe(-.8);expect(Math.abs(back.error)).toBeLessThan(.001);});
 it('increases forward speed only slightly with Shift and keeps stopping and reversing safe',()=>{
  const forward={x:0,z:-1};expect(camelDrive(forward,0,true).targetSpeed).toBeCloseTo(3.52);
  expect(camelDrive(forward,0,false).targetSpeed).toBe(3.2);
  expect(camelDrive({x:0,z:0},0,true).targetSpeed).toBe(0);
  expect(camelDrive({x:0,z:1},0,true).targetSpeed).toBe(-.8);
  const turn={x:1,z:-1};expect(camelDrive(turn,0,true).targetSpeed/camelDrive(turn,0).targetSpeed).toBeCloseTo(1.1);
 });
 it('routes around the shelter with clearance for all walking orientations',()=>{
  // From the pyramid photo spot back to the east shelter, clear of its walls in every heading.
  const world=giza as NavWorld,route=findRoute(camelRouteWorld(world),[26,0,-14],[112,0,118]);expect(route.length).toBeGreaterThan(2);
  for(const p of route)for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const offset of [-1.18,0,1.18])for(let i=0;i<8;i++){
   const x=p[0]-Math.sin(yaw)*offset+Math.cos(i*Math.PI/4)*.48,z=p[2]-Math.cos(yaw)*offset+Math.sin(i*Math.PI/4)*.48;
   expect(validPlayerPoint(world,x,z)).toBe(true);
  }
  expect(giza.colliders).not.toBe(camelRouteWorld(world).colliders);
 });
 it('offers an escape route from a save inside the turning margin beside the shelter wall',()=>{const route=camelFindRoute(camelRouteWorld(giza as NavWorld),[90.6,0,104],[112,0,118]);expect(route.length).toBeGreaterThan(2);expect(route[0][0]).toBe(90.6);expect(Math.hypot(route.at(-1)![0]-112,route.at(-1)![2]-118)).toBeLessThan(.4);});

});

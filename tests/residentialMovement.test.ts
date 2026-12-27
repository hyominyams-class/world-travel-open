import {preparePlayerMovement} from '../tools/qa/PlayerMovementGridCandidate';
import {expect,it} from 'vitest';import {readFileSync} from 'node:fs';
import {moveWithSliding} from '../src/world/cityhallGeometry';import {stepPlayer,turnMovementFactor} from '../src/life/playerMovement';import {thirdPersonWorld} from '../src/life/thirdPersonWorld';
it('slows a sharp turn before the avatar can skate sideways',()=>{
 expect(turnMovementFactor(0)).toBe(1);
 expect(turnMovementFactor(Math.PI/2)).toBeLessThan(.5);
 expect(turnMovementFactor(Math.PI)).toBeGreaterThan(0);
 expect(turnMovementFactor(Math.PI)).toBeLessThan(turnMovementFactor(Math.PI/2));
});
it('broadphase preserves the original sliding result over a dense city including long diagonals',()=>{
 const world=thirdPersonWorld('gangnam',JSON.parse(readFileSync('public/assets/life/gangnam.json','utf8')));
 const prepared=preparePlayerMovement(world);
 let seed=904;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<300;i++){
  const from={x:rand()*340-170,z:rand()*360-180},delta={x:(rand()-.5)*12,z:(rand()-.5)*12},dt=.05;
  let expected=from;for(let j=0;j<3;j++)expected=moveWithSliding(expected,{x:delta.x/3,z:delta.z/3},world.walkBounds,world.colliders,world.collisionPolygons.map(p=>p.ring));
  expect(stepPlayer(world,from,delta,dt)).toEqual(expected);
  expect(prepared(from,delta,dt)).toEqual(expected);
 }
},30000);
it('keeps stage obstacles and bounds live while reusing the fixed index',()=>{
 const world=thirdPersonWorld('gangnam',JSON.parse(readFileSync('public/assets/life/gangnam.json','utf8')));
 const from={x:-16.585,z:-96.581},delta={x:4,z:0},dt=.05;
 const move=preparePlayerMovement(world);
 const baseline=move(from,delta,dt);
 const obstacle={x:from.x+1,z:from.z,width:.2,depth:2};
 world.navObstacles=[obstacle];
 expect(move(from,delta,dt)).toEqual(stepPlayer(world,from,delta,dt));
 expect(move(from,delta,dt).x).toBeLessThan(baseline.x);
 obstacle.z+=6;
 expect(move(from,delta,dt)).toEqual(baseline);
 world.walkBounds.maxX=from.x+1;
 expect(move(from,delta,dt)).toEqual(stepPlayer(world,from,delta,dt));
 expect(move(from,delta,dt).x).toBeLessThan(baseline.x);
});

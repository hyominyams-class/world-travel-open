import {afterEach,describe,expect,it} from 'vitest';
import {perfFlags} from '../src/life/perfFlags';
import {stepPlayer} from '../src/life/playerMovement';
import type {NavWorld} from '../src/life/navigation';
import {loadTravel,newTravel,reduceTravel,saveTravel,TRAVEL_SAVE_KEY,type TravelState} from '../src/travel/state';

// 3-13: each lean path against its former form, by flipping the page's flag object.
const flags=perfFlags(),initial={...flags};
afterEach(()=>{Object.assign(flags,initial);});
function both<T>(flag:'walkLean'|'saveLean',run:()=>T):[T,T]{
 flags[flag]=false;const before=run();flags[flag]=true;const after=run();flags[flag]=initial[flag];return [before,after];
}

describe('walkLean movement',()=>{
 let seed=31;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const ring=(x:number,z:number,r:number,n:number)=>Array.from({length:n},(_,i)=>[x+Math.cos(i/n*Math.PI*2)*r*(.6+rand()*.4),z+Math.sin(i/n*Math.PI*2)*r*(.6+rand()*.4)]);
 const world:NavWorld={walkBounds:{minX:-40,maxX:40,minZ:-40,maxZ:40},floorY:0,
  colliders:Array.from({length:60},()=>({x:rand()*76-38,z:rand()*76-38,width:.3+rand()*3,depth:.3+rand()*3})),
  collisionPolygons:Array.from({length:25},(_,i)=>({id:'p'+i,ring:ring(rand()*70-35,rand()*70-35,.5+rand()*3,3+Math.floor(rand()*7))})),
  navObstacles:[...Array.from({length:10},()=>({x:rand()*70-35,z:rand()*70-35,width:1+rand()*2,depth:1+rand()*2})),...Array.from({length:8},()=>({ring:ring(rand()*70-35,rand()*70-35,1+rand()*2,5)}))]};

 it('slides to the same point as the copying form',()=>{
  for(let i=0;i<1500;i++){
   const from={x:rand()*76-38,z:rand()*76-38},delta={x:(rand()-.5)*3,z:(rand()-.5)*3},dt=rand()*.12;
   const [before,after]=both('walkLean',()=>stepPlayer(world,from,delta,dt));
   expect(after,`${i}`).toEqual(before);
  }
 });

 it('sees colliders and obstacles added after earlier steps',()=>{
  const from={x:0,z:-30},delta={x:0,z:2},dt=.05;
  const open=stepPlayer(world,from,delta,dt);
  world.colliders.push({x:0,z:-29,width:4,depth:.4});
  const walled=stepPlayer(world,from,delta,dt);
  expect(walled.z).toBeLessThan(open.z);
  world.colliders.pop();
  world.navObstacles!.push({ring:[[-2,-29.3],[2,-29.3],[2,-28.7],[-2,-28.7]]});
  const [before,after]=both('walkLean',()=>stepPlayer(world,from,delta,dt));
  expect(after).toEqual(before);expect(after.z).toBeLessThan(open.z);
  world.navObstacles!.pop();
 });
});

describe('saveLean travel saves',()=>{
 const store=()=>{const memory=new Map<string,string>();return {memory,getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>void memory.set(k,v)};};
 const sample=():TravelState=>reduceTravel(newTravel(),{type:'hub'} as never);

 it('writes the same text and resumes the same state within the tab',()=>{
  const s=sample();
  const [before,after]=both('saveLean',()=>{const storage=store();const saved=saveTravel(s,storage);return {saved,text:storage.memory.get(TRAVEL_SAVE_KEY),resumed:loadTravel(storage)};});
  expect(after).toEqual(before);expect(after.saved).toBe(true);
 });

 it('keeps the tab copy apart from later changes to the saved object',()=>{
  flags.saveLean=true;
  const s=sample(),storage=store();saveTravel(s,storage);
  (s as {controlsHelp:string}).controlsHelp='changed-after-save';
  expect(loadTravel(storage).controlsHelp).not.toBe('changed-after-save');
 });

 it('a refused write still resumes in this tab, and a recovery save never overwrites',()=>{
  const s=sample();
  const [refused,refusedLean]=both('saveLean',()=>{const storage={getItem:()=>null,setItem:()=>{throw Error('quota');}};return {saved:saveTravel(s,storage),resumed:loadTravel(storage)};});
  expect(refusedLean).toEqual(refused);expect(refusedLean.saved).toBe(false);
  const invalid={...s,saveRecovery:'invalid' as const};
  const [kept,keptLean]=both('saveLean',()=>{const storage=store();storage.memory.set(TRAVEL_SAVE_KEY,'{"broken"');return {saved:saveTravel(invalid,storage),raw:storage.memory.get(TRAVEL_SAVE_KEY)};});
  expect(keptLean).toEqual(kept);expect(keptLean.raw).toBe('{"broken"');
 });
});

import {travelColliders} from '../src/travel/layout';
import {cafeStanding} from '../src/travel/cafeContact';
import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import {koreaSteps,hubSteps,entryPoses} from '../src/travel/story';
import {thirdPersonWorld,validPlayerPoint,resolvePlayerSpawn} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {atStep,lifeAdapter,newTravel} from '../src/travel/state';
import {photoSubjects} from '../src/travel/photo';
import type {Place} from '../src/life/state';
const cache=new Map();
const world=(place:Place)=>{if(cache.has(place))return cache.get(place);const m=JSON.parse(fs.readFileSync('public/assets/life/'+place+'.json','utf8'));const w=thirdPersonWorld(place,m);w.colliders.push(...travelColliders(place));cache.set(place,w);return w;};
describe('new journey walkable action stations',()=>{
 it('starts a free observatory visit at the window while preserving a saved pose',()=>{
  const free={...newTravel(),mode:'free' as const,freePlace:'observatory' as const};
  expect(lifeAdapter(free).poses.observatory).toBeUndefined();
  const saved={position:[.4,1.45,-10.2],target:[0,1.45,-20]};
  expect(lifeAdapter({...free,kr:{...free.kr,poses:{observatory:saved}}}).poses.observatory).toEqual(saved);
 });
 it('offers the autumn view at the entrance and keeps its subject at the window',()=>{
  const view=koreaSteps.find(step=>step.id==='view')!;
  expect(atStep(view,entryPoses.observatory.position)).toBe(true);
  expect(atStep(view,[.68,0,-10.2])).toBe(true);
  expect(Math.hypot(view.at[0]-photoSubjects.autumn_seoul.at[0],view.at[1]-photoSubjects.autumn_seoul.at[1])).toBeLessThan(photoSubjects.autumn_seoul.radius);
 });
 it('can approach and leave the window cup outside the bar and stool collision volumes',()=>{const w=world('cafe');expect(validPlayerPoint(w,...cafeStanding)).toBe(true);for(const from of [[1.05,0,-1.7],[-2.2657,0,-1.027]])expect(findRoute(w,from,[cafeStanding[0],0,cafeStanding[1]]).length).toBeGreaterThan(0);expect(findRoute(w,[cafeStanding[0],0,cafeStanding[1]],[2.05,0,3.15]).length).toBeGreaterThan(0);});
 for(const st of [...hubSteps,...koreaSteps])it(st.id+' is reachable from the entry',()=>{const w=world(st.place);expect(validPlayerPoint(w,...st.at),st.id+' anchor blocked').toBe(true);const spawn=resolvePlayerSpawn(w,entryPoses[st.place]!.position,entryPoses[st.place]!.position);expect(findRoute(w,spawn,[st.at[0],0,st.at[1]]).length,st.id+' route absent').toBeGreaterThan(0);});
});

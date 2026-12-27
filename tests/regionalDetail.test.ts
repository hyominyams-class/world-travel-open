import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute,groundHeight} from '../src/life/navigation';
import {rwandaPlaces,rwandaSteps} from '../src/travel/rwanda/story';
import {russiaPlaces,russiaSteps} from '../src/travel/russia/story';
import {regionalDetail} from '../src/travel/newMaps/regionalDetail';
import {stops} from '../src/travel/culture/stops';

it.each([...rwandaPlaces,...russiaPlaces])('%s props leave the authored route and visit targets accessible',place=>{
 const country=place.startsWith('rw')?'rwanda':'russia';
 const meta=JSON.parse(readFileSync('public/assets/'+country+'/'+place.slice(3)+'.json','utf8'));
 const world=thirdPersonWorld(place,meta);
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  const targets=Object.values(stops).filter(s=>s.place===place&&validPlayerPoint(world,...s.at));
  const initial=world.colliders.slice();
  const {meshes,release}=regionalDetail(scene,place,world,[],[]);
  expect(meshes.length).toBeGreaterThan(0);
  for(const m of meshes){
   expect(m.getVerticesData('position')!.every(Number.isFinite)).toBe(true);
   expect(m.getVerticesData('uv')!.every(u=>u>=0&&u<=1)).toBe(true);
   expect(m.getTotalVertices()).toBeLessThan(65536);
  }
  for(const s of targets)expect(validPlayerPoint(world,...s.at),s.id).toBe(true);
  let from=meta.spawn;
  for(const step of [...rwandaSteps,...russiaSteps].filter(s=>s.place===place)){
   const [x,z]=step.at,to=[x,groundHeight(world,z,x),z];
   expect(validPlayerPoint(world,x,z),step.id).toBe(true);
   if(Math.hypot(from[0]-x,from[2]-z)>.1)expect(findRoute(world,from,to).length,step.id).toBeGreaterThan(1);
   from=to;
  }
  release();expect(world.colliders).toEqual(initial);
 }finally{scene.dispose();engine.dispose();}
});

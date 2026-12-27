import { readFileSync } from 'node:fs';
import {missing} from './localSources';
import { expect,it } from 'vitest';
import { libraryStairSurfaces } from '../src/life/terrainSurfaces';
import { groundHeight } from '../src/life/navigation';
import { thirdPersonWorld,resolvePlayerSpawn } from '../src/life/thirdPersonWorld';
import { readGlb,connectedComponents } from '../tools/architecture/glb_geometry.mjs';

it.skipIf(missing('public/assets/life/cityhall.glb'))('matches all five deployed stair solids instead of guessing a ramp',async()=>{
  const g=await readGlb(new URL('../public/assets/life/cityhall.glb',import.meta.url));
  const node=g.json.nodes.find((n:{name:string})=>n.name==='GEN_20_LibrarySteps_stoneTrim');
  const p=g.json.meshes[node.mesh].primitives[0];
  const solids=connectedComponents(g.accessor(p.attributes.POSITION),g.accessor(p.indices)).sort((a:{max:number[]},b:{max:number[]})=>a.max[1]-b.max[1]);
  expect(solids).toHaveLength(5);
  for(let i=0;i<5;i++){
    const a=libraryStairSurfaces[i],b=solids[i];
    for(const [actual,expected] of [[a.minX,b.min[0]],[a.maxX,b.max[0]],[a.minZ,b.min[2]],[a.maxZ,b.max[2]],[a.height,b.max[1]]])expect(Math.abs(actual-expected)).toBeLessThan(.0001);
  }
});
it('grounds existing saved coordinates on a tread while leaving nearby pavement flat',()=>{
  const meta=JSON.parse(readFileSync(new URL('../public/assets/life/cityhall.json',import.meta.url),'utf8'));
  const world=thirdPersonWorld('cityhall',meta);
  expect(groundHeight(world,19.1,-2)).toBe(.21);
  expect(groundHeight(world,18.2,-2)).toBe(.45);
  expect(groundHeight(world,17.4,-2)).toBe(.69);
  expect(groundHeight(world,16.6,-2)).toBe(.93);
  expect(groundHeight(world,15.9,-2)).toBe(1.17);
  expect(groundHeight(world,15.9,30)).toBe(.14);
  expect(groundHeight(world,21,-2)).toBe(.14);
  const pose=resolvePlayerSpawn(world,[-2,1.59,15.9],meta.spawn);
  expect(pose).toEqual([-2,1.17,15.9]);
});
